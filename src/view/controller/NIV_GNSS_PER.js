const { ETIQUETA_ORIGEN_SQL } = require('../db/etiqueta_origen.js');
const { formatoNumero } = require('../class/formato.js');
const { calcularPerfilNivelacionMagna5 } = require('../class/nivelacionPerfil.js');
const coord_planas = require('../class/coord_planas.js');
const coord_geocentricas = require('../class/coord_geocentricas.js');
const conexion = require('../db/conexion.js');
const { parseNumeroFlexible, parseAnguloFlexible } = require('./controller/numero_utils.js');
const { resolverOrigenCartesianoMasivo } = require('./controller/origen_cartesiano_masivo.js');
const { cargarSelectOrigenesUsuario } = require('./controller/origen_cartesiano_ui.js');
const {
  planas_cartesianas_a_curvilineas,
  geocentricas_a_curvilineas,
  planas_a_curvilineas,
} = require('../controller/conversion_coordenadas.js');
const { origen_nacional, gauss_kruger, origen_UTM_planas_a_curvilienas } = require('../controller/origen.js');

let csvData = [];
let map;
let userMarker;
const selectedPoints = [];
const SISTEMA_REF = 'MAGNA-SIRGAS';
let ultimaMemoriaPerfil = null;
let niveladosCache = null;

const CONFIG_TIPOS = {
  'elipsoidal': {
    nombre: 'curvilineas_decimales',
    columnas: ['ID', 'Latitud', 'Longitud', 'Altura_Elipsoidal'],
    ejemplo: ['P001', '5.136276', '-73.394380', '313.445'],
  },
  'elipsoidales-grados': {
    nombre: 'curvilineas_sexagesimales',
    columnas: ['ID', 'Latitud', 'Longitud', 'Altura_Elipsoidal'],
    ejemplo: ['P001', '5°08\'10.592"N', '73°23\'39.769"W', '313.445'],
  },
  'utm': {
    nombre: 'utm',
    columnas: ['ID', 'Este', 'Norte', 'Zona', 'Altura_Elipsoidal'],
    ejemplo: ['P001', '677975.706', '567951.338', '18N', '313.445'],
  },
  'geocentrica': {
    nombre: 'geocentrica',
    columnas: ['ID', 'X', 'Y', 'Z'],
    ejemplo: ['P001', '1365662.46494', '-6232500.58678', '90771.60673'],
  },
  'plana-cartesiana': {
    nombre: 'plana_cartesiana',
    columnas: ['ID', 'X', 'Y', 'Altura_Elipsoidal', 'Origen'],
    ejemplo: ['P001', '101047.218', '102482.194', '313.445', 'ID_ORIGEN_O_DETALLE'],
  },
  'origen-usuario': {
    nombre: 'origen_usuario',
    columnas: ['ID', 'X', 'Y', 'Altura_Elipsoidal'],
    ejemplo: ['P001', '101047.218', '102482.194', '313.445'],
  },
  'gauss-kruger': {
    nombre: 'gauss_kruger',
    columnas: ['ID', 'Este', 'Norte', 'Zona', 'Altura_Elipsoidal'],
    ejemplo: ['P001', '1000000.000', '1000000.000', 'Central', '313.445'],
  },
  'origen-nacional': {
    nombre: 'origen_nacional',
    columnas: ['ID', 'Este', 'Norte', 'Altura_Elipsoidal'],
    ejemplo: ['P001', '4927381.802', '2038205.645', '313.445'],
  },
};

const ALIAS_COLUMNAS = {
  ID: ['ID', 'Punto', 'Nombre', 'Nomenclatura'],
  Latitud: ['Latitud', 'Lat', 'Latitude'],
  Longitud: ['Longitud', 'Lon', 'Long', 'Longitude'],
  Altura_Elipsoidal: ['Altura_Elipsoidal', 'Altura Elipsoidal', 'Altura_Elipsoidal_m', 'h', 'h_Elipsoidal', 'Altura'],
  Altura_Geoidal: ['Altura_Geoidal', 'N', 'Ondulacion', 'Ondulación'],
  Altura_Nivelada: ['Altura_Nivelada', 'Altura Nivelada', 'H_Nivelada', 'Altura_Nivelada_m', 'Altura Ortometrica', 'Altura_Ortometrica'],
  Este: ['Este', 'E', 'X_utm', 'X_on'],
  Norte: ['Norte', 'Norte_m', 'N_utm', 'N_on'],
  Zona: ['Zona', 'Huso', 'Zona_UTM', 'Origen_Gauss'],
  Origen: ['Origen', 'ID_Origen', 'Detalle_Origen'],
  X: ['X', 'Coord_X'],
  Y: ['Y', 'Coord_Y'],
  Z: ['Z', 'Coord_Z'],
};

// ── Interpolación geoidal (idéntica al módulo ondulación) ──────────────────
function getSelectedModel() {
  const radios = document.querySelectorAll('input[name="modelo-geoidal-perfil"]');
  for (const r of radios) { if (r.checked) return r.value; }
  return 'GEOCOL2023'; // modelo vigente por defecto
}

function loadGridCabecero() {
  const model  = getSelectedModel();
  const archivo = model === 'GEOCOL2023'
    ? 'grids/Gravimetric_QGeoidCOL2023.txt'
    : 'grids/Geocol2004.txt';
  return fetch(archivo)
    .then(r => r.text())
    .then(texto => {
      const lineas = texto.trim().split(/\r?\n/).filter(l => l.trim() !== '');
      const h = lineas[0].trim().split(/\s+/).map(Number);
      return {
        minLatitud: h[0], maxLatitud: h[1],
        minLongitud: h[2], maxLongitud: h[3],
        incrementoLat: h[4], incrementoLon: h[5],
        grilla: lineas.slice(1).map(l => l.trim().split(/\s+/).map(Number))
      };
    });
}

function interpolarBilineal(datos, lat, lon) {
  if (lat < datos.minLatitud || lat > datos.maxLatitud ||
      lon < datos.minLongitud || lon > datos.maxLongitud) return null;
  const i = Math.floor((datos.maxLatitud - lat) / datos.incrementoLat);
  const j = Math.floor((lon - datos.minLongitud) / datos.incrementoLon);
  if (!datos.grilla[i] || !datos.grilla[i + 1]) return null;
  const latN = datos.maxLatitud - i * datos.incrementoLat;
  const latS = latN - datos.incrementoLat;
  const lonO = datos.minLongitud + j * datos.incrementoLon;
  const lonE = lonO + datos.incrementoLon;
  const t = (latN - lat) / (latN - latS);
  const u = (lon - lonO)  / (lonE - lonO);
  return (1-t)*(1-u)*datos.grilla[i][j]   + (1-t)*u*datos.grilla[i][j+1] +
         t*(1-u)*datos.grilla[i+1][j]      + t*u*datos.grilla[i+1][j+1];
}

// ── Ranking de calidad de puntos base (misma lógica que módulo individual) ──
// Score: 55% distancia al centroide + 45% |ΔN| respecto al N promedio del perfil
// El programa SUGIERE — el usuario decide cuáles usar como bases.
function rankearGrupo(points, N_ref) {
  if (!N_ref || !points || points.length === 0) return new Map();
  const scored = points.map(p => {
    const N_i = p.ondulacion;
    const dN  = Math.abs(N_ref - N_i);
    const d   = p.distance;
    const dMax  = Math.max(...points.map(x => x.distance), 1);
    const dNMax = Math.max(...points.map(x => Math.abs(N_ref - x.ondulacion)), 0.001);
    const raw   = 0.55 * (d / dMax) + 0.45 * (dN / dNMax);
    return { name: p.name, dN, d, raw };
  }).sort((a, b) => a.raw - b.raw);

  const n = scored.length;
  const CATS = [
    { label: 'ÓPTIMO',         color: '#00e676', bg: 'rgba(0,230,118,0.13)',  icon: '●' },
    { label: 'BUENO',          color: '#ffc107', bg: 'rgba(255,193,7,0.13)',  icon: '◆' },
    { label: 'CON RESERVA',    color: '#ff9800', bg: 'rgba(255,152,0,0.13)',  icon: '▲' },
    { label: 'NO RECOMENDADO', color: '#ff5252', bg: 'rgba(255,82,82,0.13)',  icon: '✕' },
  ];
  const result = new Map();
  scored.forEach((item, i) => {
    const pct = i / n;
    const cat = pct < 0.25 ? CATS[0] : pct < 0.50 ? CATS[1] : pct < 0.75 ? CATS[2] : CATS[3];
    result.set(item.name, { ...cat, dN: item.dN, d: item.d });
  });
  return result;
}

let _calidadActual = new Map(); // persiste para renderSelectedList

async function computarOndulacionesPerfil() {
  const datos = await loadGridCabecero();
  csvData.forEach(p => {
    const n = interpolarBilineal(datos, p.latitud, p.longitud);
    p.alturaGeoidal = (n !== null) ? n : p.alturaGeoidal;
  });
}

document.addEventListener("DOMContentLoaded", () => {
  map = L.map("map").setView([4.570868, -74.297333], 6);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(map);
  if (window.agregarShapeColombia) window.agregarShapeColombia(map);

  document.getElementById("file-upload").addEventListener("change", handleFileUpload);
  document.getElementById("clear-btn").addEventListener("click", clearData);
  document.getElementById("process-csv").addEventListener("click", calculateAverageLocation);
  document.getElementById("calculate-leveling").addEventListener("click", calcularNivelacion);
  document.getElementById("tipo-coordenada").addEventListener("change", onTipoCoordenadaChange);
  document.getElementById("modo-origen-plana")?.addEventListener("change", onTipoCoordenadaChange);
  document.getElementById("btn-dl-plantilla").addEventListener("click", descargarPlantilla);
  document.getElementById("buscar-base-btn")?.addEventListener("click", buscarBasePorNomenclatura);
  document.getElementById("buscar-base-input")?.addEventListener("keydown", (ev) => {
    if (ev.key === 'Enter') buscarBasePorNomenclatura();
  });
  const departamento = document.getElementById('departamento');
  const municipio = document.getElementById('municipio');
  const origenes = document.getElementById('origenes-cartesianos');
  if (departamento) departamento.addEventListener('change', cargarMunicipiosCartesianos);
  if (municipio) municipio.addEventListener('change', cargarOrigenesCartesianos);
  if (origenes) origenes.addEventListener('change', completarOrigenVisibleTablaPerfil);
  cargarSelectOrigenesUsuario('origenes-cartesianos-usuario', SISTEMA_REF);
  poblarDepartamentosCartesianos();
  onTipoCoordenadaChange();

  // Recalcular N cuando el usuario cambia el modelo geoidal
  document.querySelectorAll('input[name="modelo-geoidal-perfil"]').forEach(r => {
    r.addEventListener('change', () => {
      if (csvData.length === 0) return;
      setStatus("status-csv", `Recalculando N con ${getSelectedModel()}…`, false);
      computarOndulacionesPerfil().then(() => {
        setStatus("status-csv", `${csvData.length} puntos — N actualizado (${getSelectedModel()})`, true);
      });
    });
  });
});

function getTipoCoordenada() {
  const el = document.getElementById('tipo-coordenada');
  return el && el.value ? el.value : '';
}

function getModoOrigenPlana() {
  return document.getElementById('modo-origen-plana')?.value || 'igac';
}

function getTipoCoordenadaEfectivo() {
  const tipo = getTipoCoordenada();
  return tipo === 'plana-cartesiana' && getModoOrigenPlana() === 'usuario'
    ? 'origen-usuario'
    : tipo;
}

function getConfigTipo() {
  return CONFIG_TIPOS[getTipoCoordenadaEfectivo()] || null;
}

function onTipoCoordenadaChange() {
  const tipo = getTipoCoordenada();
  const cfg = getConfigTipo();
  const gauss = document.getElementById('origen-gauss-tab');
  const cart = document.getElementById('origen-cartesiano-tab');
  const usuario = document.getElementById('origen-usuario-tab');
  const igacPanel = document.getElementById('origen-igac-plana-panel');
  const esPlana = tipo === 'plana-cartesiana';
  const esUsuario = esPlana && getModoOrigenPlana() === 'usuario';
  if (gauss) gauss.hidden = tipo !== 'gauss-kruger';
  if (cart) cart.hidden = !esPlana;
  if (igacPanel) igacPanel.hidden = esUsuario;
  if (usuario) {
    usuario.hidden = !esUsuario;
    if (esUsuario) cargarSelectOrigenesUsuario('origenes-cartesianos-usuario', SISTEMA_REF);
  }
  const btnPlantilla = document.getElementById('btn-dl-plantilla');
  const fileInput = document.getElementById('file-upload');
  const uploadZone = document.getElementById('upload-zone');
  if (btnPlantilla) btnPlantilla.disabled = !cfg;
  if (fileInput) {
    fileInput.disabled = !cfg;
    fileInput.title = cfg ? '' : 'Seleccione primero el tipo de coordenada';
  }
  if (uploadZone) uploadZone.classList.toggle('niv-disabled', !cfg);
  actualizarColumnasRequeridas();
}

function actualizarColumnasRequeridas() {
  const cfg = getConfigTipo();
  const el = document.getElementById('columnas-requeridas');
  if (!el) return;
  if (!cfg) {
    el.innerHTML = 'Seleccione el tipo de coordenada para ver las columnas requeridas.';
    return;
  }
  el.innerHTML = `${cfg.columnas.join(' · ')}<br><span style="color:var(--text-muted);font-size:0.68rem;">(N se calcula del modelo seleccionado)</span>`;
}

async function poblarDepartamentosCartesianos() {
  const select = document.getElementById('departamento');
  if (!select) return;
  const con = new conexion();
  try {
    await con.open();
    const rows = await con.getAll(
      `select DISTINCT d.id, d.nombre
       from departamento d
       inner join municipio m on m.fk_departamento = d.id
       inner join origen_cartografico oc on oc.fk_municipio = m.id
       inner join sistema_referencia sr on sr.id = oc.fk_sistema
       where sr.nombre = ?
       order by d.nombre asc`,
      [SISTEMA_REF]
    );
    select.innerHTML = '<option value="defecto">Seleccione departamento</option>';
    rows.forEach(row => {
      const opt = document.createElement('option');
      opt.value = row.id;
      opt.textContent = row.nombre;
      select.appendChild(opt);
    });
  } catch (err) {
    console.error('No se pudieron cargar departamentos:', err);
  } finally {
    await con.close();
  }
}

async function cargarMunicipiosCartesianos() {
  const idDepartamento = document.getElementById('departamento').value;
  const select = document.getElementById('municipio');
  const origenes = document.getElementById('origenes-cartesianos');
  if (!select || !idDepartamento || idDepartamento === 'defecto') return;
  if (origenes) {
    origenes.innerHTML = '<option value="defecto">Seleccione año, municipio y/o corregimiento</option>';
  }
  const con = new conexion();
  try {
    await con.open();
    const rows = await con.getAll(
      `select DISTINCT m.id, m.nombre
       from departamento d
       inner join municipio m on m.fk_departamento = d.id
       inner join origen_cartografico oc on oc.fk_municipio = m.id
       inner join sistema_referencia sr on sr.id = oc.fk_sistema
       where m.fk_departamento = ? and sr.nombre = ?
       order by m.nombre asc`,
      [String(idDepartamento), SISTEMA_REF]
    );
    select.innerHTML = '<option value="defecto">Seleccione municipio</option>';
    rows.forEach(row => {
      const opt = document.createElement('option');
      opt.value = row.id;
      opt.textContent = row.nombre;
      select.appendChild(opt);
    });
  } catch (err) {
    console.error('No se pudieron cargar municipios:', err);
  } finally {
    await con.close();
  }
}

async function cargarOrigenesCartesianos() {
  const idMunicipio = document.getElementById('municipio').value;
  const select = document.getElementById('origenes-cartesianos');
  if (!select || !idMunicipio || idMunicipio === 'defecto') return;
  const con = new conexion();
  try {
    await con.open();
    const rows = await con.getAll(
      `select o.id, ${ETIQUETA_ORIGEN_SQL} as detalle
       from departamento d
       inner join municipio m on d.id = m.fk_departamento
       inner join origen_cartografico o on m.id = o.fk_municipio
       inner join sistema_referencia s on s.id = o.fk_sistema
       where m.id = ? and s.nombre = ?
       order by o.detalle asc`,
      [String(idMunicipio), SISTEMA_REF]
    );
    select.innerHTML = '<option value="defecto">Seleccione año, municipio y/o corregimiento</option>';
    rows.forEach(row => {
      const opt = document.createElement('option');
      opt.value = row.id;
      opt.textContent = row.detalle;
      select.appendChild(opt);
    });
    completarOrigenVisibleTablaPerfil();
  } catch (err) {
    console.error('No se pudieron cargar orígenes cartesianos:', err);
  } finally {
    await con.close();
  }
}

// ── Helpers de UI ──────────────────────────────────────────────────────────
function setStatus(id, text, ok) {
  const el = document.getElementById(id);
  if (!el) return;
  el.className = "niv-status" + (ok ? " ok" : "");
  el.querySelector("span:last-child").textContent = text;
}

function notificarPerfil(message, type = 'info', statusId = 'status-bases') {
  if (typeof window !== 'undefined' && typeof window.msNotify === 'function') {
    window.msNotify(message, type, type === 'error' ? 7500 : 5600);
  }
  const el = document.getElementById(statusId);
  if (!el) return;
  el.className = "niv-status" + (type === 'success' ? " ok" : "");
  const target = el.querySelector("span:last-child");
  if (target) target.textContent = String(message || '').split('\n')[0];
}

function fmt(valor, decimales = 4) {
  return formatoNumero(valor, decimales);
}

function htmlEscape(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function jsString(valor) {
  return JSON.stringify(String(valor ?? ''));
}

function memStep(num, titulo, contenido, formula = '', subtitulo = '') {
  return `<div class="mem-step">
    <div class="mem-step-h">
      <span class="mem-num">${num}</span>
      <span>${titulo}</span>
      ${subtitulo ? `<span class="mem-sub">${subtitulo}</span>` : ''}
    </div>
    <div class="mem-step-b">
      ${formula ? `<div class="mem-formula">${formula}</div>` : ''}
      ${contenido}
    </div>
  </div>`;
}

function renderMatrix(nombre, matriz, rowLabels = [], colLabels = [], decimales = 6) {
  if (!Array.isArray(matriz) || matriz.length === 0) return '';
  const cols = Array.isArray(matriz[0]) ? matriz[0].length : 1;
  const filas = matriz.map(row => (Array.isArray(row) ? row : [row]));
  return `<div class="mem-matrix">
    <div class="mem-matrix-title">${htmlEscape(nombre)}</div>
    <div class="table-responsive">
      <table class="table table-sm table-bordered mc-tbl mb-0">
        <thead><tr>
          ${rowLabels.length ? '<th></th>' : ''}
          ${Array.from({ length: cols }, (_, i) => `<th class="text-center">${htmlEscape(colLabels[i] ?? `c${i + 1}`)}</th>`).join('')}
        </tr></thead>
        <tbody>
          ${filas.map((row, i) => `<tr>
            ${rowLabels.length ? `<td><strong>${htmlEscape(rowLabels[i] ?? `f${i + 1}`)}</strong></td>` : ''}
            ${row.map(v => `<td class="text-end">${typeof v === 'number' ? fmt(v, decimales) : htmlEscape(v)}</td>`).join('')}
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>`;
}

function renderAjusteMetodologicoPerfil(memoria) {
  const metodo = memoria?.metodologia;
  if (!metodo) return '';

  const tramoLabels = metodo.ids.map((id, i) => `${i + 1}. ${id}`);
  const colLabels = metodo.ids.map((id, i) => `L${i + 1}`);
  const rowCond = ['cierre'];
  const contenido = `
    <div class="mem-note">
      <strong>Lectura geodésica:</strong> ${htmlEscape(metodo.explicacionB)}
      Este bloque documenta la metodología por condición de cierre con pesos identidad.
      El resultado operativo mostrado arriba permanece en modo compatible MAGNA 5.
    </div>
    ${renderMatrix('C = H_cierre - H_origen', metodo.C, rowCond, ['C'], 3)}
    ${renderMatrix('L = vector de observaciones por tramo', metodo.L, tramoLabels, ['L_i'], 3)}
    ${renderMatrix('B = matriz de condición', metodo.B, rowCond, colLabels, 0)}
    ${renderMatrix('P = matriz de pesos', metodo.P, colLabels, colLabels, 0)}
    ${renderMatrix('B · L', metodo.BL, rowCond, ['B·L'], 3)}
    ${renderMatrix('W = C - B·L', metodo.W, rowCond, ['W'], 6)}
    ${renderMatrix('B · P', metodo.BP, rowCond, colLabels, 0)}
    ${renderMatrix('B · P · Bᵀ', metodo.BPBT, rowCond, rowCond, 6)}
    ${renderMatrix('(B · P · Bᵀ)⁻¹', metodo.invBPBT, rowCond, rowCond, 6)}
    ${renderMatrix('V = P · Bᵀ · (B·P·Bᵀ)⁻¹ · W', metodo.V, tramoLabels, ['V_i'], 6)}
    ${renderMatrix('L* = L + V', metodo.LEstrella, tramoLabels, ['L*_i'], 3)}
    ${renderMatrix('Control: B · L*', metodo.cierreAjustado, rowCond, ['B·L*'], 3)}
  `;

  return memStep(
    7,
    'Ajuste metodológico por condición de cierre',
    contenido,
    'Condición: B·(L + V) = C; discrepancia: W = C − B·L; solución correlativa: V = P·Bᵀ·(B·P·Bᵀ)⁻¹·W',
    `${metodo.ids.length} tramos`
  );
}

function renderSelectedList() {
  const el  = document.getElementById("selected-points-list");
  const cnt = document.getElementById("bases-count");
  const st  = document.getElementById("status-bases-txt");
  if (cnt) cnt.textContent = `${selectedPoints.length} / 2 seleccionados`;
  if (st)  st.textContent  = `${selectedPoints.length} / 2 puntos base seleccionados`;
  setStatus("status-bases", `${selectedPoints.length} / 2 puntos base seleccionados`, selectedPoints.length === 2);

  if (!el) return;
  if (selectedPoints.length === 0) {
    el.innerHTML = `<p class="niv2-vacio"><i class="bi bi-cursor"></i><span>Procese el archivo, abra un marcador en el mapa y pulse «Seleccionar». Se necesitan exactamente 2 bases: la primera es el origen y la segunda, el cierre.</span></p>`;
    return;
  }

  el.innerHTML = `
    <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:6px;font-style:italic;">
      <i class="bi bi-info-circle me-1"></i>
      Las calidades son sugerencias del sistema. El criterio final de selección es del usuario.
    </div>
    <div class="table-responsive">
      <table class="table table-sm table-bordered mc-tbl mb-0">
        <thead class="table-dark">
          <tr>
            <th>Papel</th><th>Calidad</th><th>Nomenclatura</th>
            <th>H Nivelada (m)</th><th>h Elipsoidal (m)</th>
            <th>N (m)</th><th>|ΔN| (m)</th><th>Dist (km)</th><th></th>
          </tr>
        </thead>
        <tbody>
          ${selectedPoints.map((p, i) => {
            const cal = _calidadActual.get(p.name);
            const badgeCell = cal
              ? `<td class="text-center"><span style="color:${cal.color};font-weight:700;font-size:0.72rem;white-space:nowrap;">${cal.icon} ${cal.label}</span></td>`
              : '<td class="text-center text-muted">—</td>';
            const dNCell = cal
              ? `<td class="text-end" style="color:${cal.color};font-weight:600;">${formatoNumero(cal.dN, 4)}</td>`
              : '<td class="text-center text-muted">—</td>';
            return `
              <tr>
                <td class="text-center"><strong>${i === 0 ? 'Origen' : 'Cierre'}</strong></td>
                ${badgeCell}
                <td><strong>${p.name}</strong></td>
                <td>${formatoNumero(p.hNivelada, 4)}</td>
                <td>${formatoNumero(p.hElipsoidal, 4)}</td>
                <td>${formatoNumero(p.ondulacion, 4)}</td>
                ${dNCell}
                <td>${p.distance !== undefined ? formatoNumero(p.distance, 3) : '—'}</td>
                <td class="text-center">
                  <button class="btn btn-danger btn-sm" data-remove-base="${htmlEscape(p.name)}">
                    <i class="bi bi-trash"></i>
                  </button>
                </td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;

  el.querySelectorAll('[data-remove-base]').forEach(btn => {
    btn.addEventListener('click', () => window.removeBase(btn.dataset.removeBase));
  });
}

window.removeBase = function(name) {
  const idx = selectedPoints.findIndex(p => p.name === name);
  if (idx !== -1) selectedPoints.splice(idx, 1);
  renderSelectedList();
};
// ──────────────────────────────────────────────────────────────────────────

function handleFileUpload(event) {
  if (!getConfigTipo()) {
    alert('Seleccione primero el tipo de coordenada.');
    event.target.value = '';
    return;
  }
  const file = event.target.files[0];
  if (!file) return;

  const nameEl = document.getElementById("file-name-display");
  if (nameEl) nameEl.textContent = file.name;

  const ext = extensionArchivo(file.name);
  const reader = new FileReader();
  reader.onload = (e) => {
    if (ext === 'xlsx' || ext === 'xls') {
      processExcel(e.target.result);
    } else {
      processTextFile(e.target.result);
    }
  };
  if (ext === 'xlsx' || ext === 'xls') {
    reader.readAsArrayBuffer(file);
  } else {
    reader.readAsText(file, 'UTF-8');
  }
}

function extensionArchivo(nombre) {
  return String(nombre || '').split('.').pop().toLowerCase();
}

function esXLSXValido(lib) {
  return lib
    && typeof lib.read === 'function'
    && lib.utils
    && typeof lib.utils.sheet_to_json === 'function';
}

function obtenerXLSX() {
  if (typeof XLSX !== 'undefined' && esXLSXValido(XLSX)) return XLSX;
  if (typeof window !== 'undefined' && esXLSXValido(window.XLSX)) return window.XLSX;
  if (typeof require === 'function') {
    try {
      const lib = require('xlsx');
      if (esXLSXValido(lib)) return lib;
    } catch (err) {}
  }
  return null;
}

function processExcel(buffer) {
  const XLSXLib = obtenerXLSX();
  if (!XLSXLib) {
    alert('Librería Excel no disponible. Use CSV, TXT, DAT o PRN.');
    return;
  }
  try {
    const wb = XLSXLib.read(buffer, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const filas = XLSXLib.utils.sheet_to_json(ws, { header: 1, defval: '' });
    processRows(filas.map(r => r.map(c => String(c).trim())));
  } catch (err) {
    console.error('Error leyendo Excel:', err);
    alert('No se pudo leer el archivo Excel: ' + (err && err.message ? err.message : err));
  }
}

function processTextFile(content) {
  const lineas = String(content || '').split(/\r?\n/).filter(l => l.trim() !== '');
  if (lineas.length === 0) { alert("El archivo está vacío."); return; }
  const delimitador = detectarSeparador(lineas);
  const rows = lineas.map(row => dividirLinea(row, delimitador));
  processRows(rows);
}

function detectarSeparador(lineas) {
  const muestra = lineas.find(l => l.trim()) || '';
  if (/\t/.test(muestra)) return '\t';
  if (/;/.test(muestra)) return ';';
  if (/,/.test(muestra)) return ',';
  return null;
}

function dividirLinea(linea, sep) {
  if (!sep) return linea.trim().split(/\s+/);
  const celdas = [];
  let actual = '';
  let entreComillas = false;
  const texto = String(linea || '');
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (ch === '"') {
      if (entreComillas && texto[i + 1] === '"') {
        actual += '"';
        i++;
      } else {
        entreComillas = !entreComillas;
      }
      continue;
    }
    if (ch === sep && !entreComillas) {
      celdas.push(actual.trim());
      actual = '';
    } else {
      actual += ch;
    }
  }
  celdas.push(actual.trim());
  return celdas;
}

function parseNumeroCSV(str) {
  return parseNumeroFlexible(str);
}

function parseNumeroOpcional(row, header, nombre) {
  const valor = valorCol(row, header, nombre, false);
  if (valor === '') return NaN;
  return parseNumeroCSV(valor);
}

function parseAnguloCSV(str) {
  return parseAnguloFlexible(str);
}

function pareceDmsPartido(valor, hemiRegex) {
  const texto = String(valor || '').trim();
  return /[°']/.test(texto) && !/[NSEW]/i.test(texto) && hemiRegex.test(texto) === false;
}

function pareceContinuacionDms(valor, hemiRegex) {
  const texto = String(valor || '').trim();
  return /^\d+(?:"|”)?\s*[NSEW]$/i.test(texto) && hemiRegex.test(texto);
}

function repararDmsDecimalComa(header, row) {
  if (!Array.isArray(row) || row.length <= header.length) return row;
  const salida = row.slice();
  const pares = [
    { col: 'Latitud', hemi: /[NS]/i },
    { col: 'Longitud', hemi: /[EW]/i },
  ];

  pares.forEach(({ col, hemi }) => {
    const idx = indiceCol(header, col);
    if (idx < 0 || idx + 1 >= salida.length || salida.length <= header.length) return;
    if (pareceDmsPartido(salida[idx], hemi) && pareceContinuacionDms(salida[idx + 1], hemi)) {
      salida[idx] = `${salida[idx]},${salida[idx + 1]}`;
      salida.splice(idx + 1, 1);
    }
  });

  return salida;
}

async function processRows(rows) {
  if (!rows || rows.length === 0) { alert("El archivo está vacío."); return; }
  const header = rows[0].map(h => String(h || '').trim());
  const cfg = getConfigTipo();
  if (!cfg) {
    alert('Seleccione primero el tipo de coordenada.');
    return;
  }
  const faltantes = cfg.columnas.filter(c => c !== 'Origen' && indiceCol(header, c) < 0);

  if (faltantes.length > 0) {
    alert(
      `La plantilla de ${cfg.nombre.replace(/_/g, ' ')} debe contener las columnas:\n` +
      `${cfg.columnas.join(', ')}\n\nFaltan: ${faltantes.join(', ')}`
    );
    return;
  }

  setStatus("status-csv", `Convirtiendo coordenadas (${cfg.nombre.replace(/_/g, ' ')})…`, false);

  const filas = rows.slice(1)
    .map(r => repararDmsDecimalComa(header, r))
    .filter(r => r.some(c => String(c || '').trim() !== ''));
  const convertidas = [];
  const errores = [];

  for (let i = 0; i < filas.length; i++) {
    try {
      const punto = await convertirFilaPerfil(header, filas[i], i + 2);
      if (!Number.isFinite(punto.latitud) || !Number.isFinite(punto.longitud) || !Number.isFinite(punto.alturaElipsoidal)) {
        throw new Error('coordenadas o altura elipsoidal inválidas');
      }
      punto.ordenArchivo = i;
      convertidas.push(punto);
    } catch (err) {
      errores.push(`Fila ${i + 2}: ${err.message}`);
      console.error(`Fila ${i + 2}:`, err);
    }
  }

  csvData = convertidas;
  renderPreview(csvData);

  if (errores.length > 0) {
    alert(`Se omitieron ${errores.length} fila(s) por error:\n${errores.slice(0, 6).join('\n')}${errores.length > 6 ? '\n...' : ''}`);
  }

  if (csvData.length === 0) {
    setStatus("status-csv", "No se cargaron puntos válidos", false);
    return;
  }

  setStatus("status-csv", `${csvData.length} puntos cargados. Calculando N del modelo…`, false);
  computarOndulacionesPerfil().then(() => {
    renderPreview(csvData);
    setStatus("status-csv", `${csvData.length} puntos cargados — N calculado (${getSelectedModel()})`, true);
  }).catch(() => {
    renderPreview(csvData);
    setStatus("status-csv", `${csvData.length} puntos cargados (error al calcular N)`, false);
  });
}

function valorCol(row, header, nombre, requerido = true) {
  const idx = indiceCol(header, nombre);
  if (idx < 0) {
    if (requerido) throw new Error(`falta columna ${nombre}`);
    return '';
  }
  return String(row[idx] ?? '').trim();
}

function normalizarNombreColumna(valor) {
  return String(valor || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
}

function indiceCol(header, nombre) {
  const buscados = (ALIAS_COLUMNAS[nombre] || [nombre]).map(normalizarNombreColumna);
  return header.findIndex(h => buscados.includes(normalizarNombreColumna(h)));
}

function zonaUtm(valor) {
  const texto = String(valor || '').trim().toUpperCase();
  const match = texto.match(/^(\d{1,2})\s*([NS])?$/);
  if (!match) throw new Error(`zona UTM inválida: ${valor}`);
  return {
    huso: parseInt(match[1], 10),
    hemisferio: match[2] || 'N',
  };
}

async function convertirFilaPerfil(header, row, numeroFila) {
  const tipo = getTipoCoordenadaEfectivo();
  const id = valorCol(row, header, 'ID') || `F${numeroFila}`;
  let latitud = NaN;
  let longitud = NaN;
  let alturaElipsoidal = NaN;
  let sistemaEntrada = tipo;

  switch (tipo) {
    case 'elipsoidal':
      latitud = parseAnguloCSV(valorCol(row, header, 'Latitud'));
      longitud = parseAnguloCSV(valorCol(row, header, 'Longitud'));
      alturaElipsoidal = parseNumeroCSV(valorCol(row, header, 'Altura_Elipsoidal'));
      break;

    case 'elipsoidales-grados':
      latitud = parseAnguloCSV(valorCol(row, header, 'Latitud'));
      longitud = parseAnguloCSV(valorCol(row, header, 'Longitud'));
      alturaElipsoidal = parseNumeroCSV(valorCol(row, header, 'Altura_Elipsoidal'));
      break;

    case 'utm': {
      const este = parseNumeroCSV(valorCol(row, header, 'Este'));
      const norte = parseNumeroCSV(valorCol(row, header, 'Norte'));
      const z = zonaUtm(valorCol(row, header, 'Zona'));
      const origenUtm = await origen_UTM_planas_a_curvilienas(z.huso, z.hemisferio);
      const curv = await planas_a_curvilineas(new coord_planas(norte, este, 0), origenUtm, SISTEMA_REF);
      latitud = curv.phi;
      longitud = curv.lambda;
      alturaElipsoidal = parseNumeroCSV(valorCol(row, header, 'Altura_Elipsoidal'));
      sistemaEntrada = `utm ${z.huso}${z.hemisferio}`;
      break;
    }

    case 'gauss-kruger': {
      const este = parseNumeroCSV(valorCol(row, header, 'Este'));
      const norte = parseNumeroCSV(valorCol(row, header, 'Norte'));
      const zona = valorCol(row, header, 'Zona', false) || (document.getElementById('origen-gauss')?.value || 'Central');
      const origenGk = await gauss_kruger(zona, SISTEMA_REF);
      const curv = await planas_a_curvilineas(new coord_planas(norte, este, 0), origenGk, SISTEMA_REF);
      latitud = curv.phi;
      longitud = curv.lambda;
      alturaElipsoidal = parseNumeroCSV(valorCol(row, header, 'Altura_Elipsoidal'));
      sistemaEntrada = `gauss ${zona}`;
      break;
    }

    case 'origen-nacional': {
      const este = parseNumeroCSV(valorCol(row, header, 'Este'));
      const norte = parseNumeroCSV(valorCol(row, header, 'Norte'));
      const origenOn = await origen_nacional(SISTEMA_REF);
      const curv = await planas_a_curvilineas(new coord_planas(norte, este, 0), origenOn, SISTEMA_REF);
      latitud = curv.phi;
      longitud = curv.lambda;
      alturaElipsoidal = parseNumeroCSV(valorCol(row, header, 'Altura_Elipsoidal'));
      break;
    }

    case 'plana-cartesiana': {
      const x = parseNumeroCSV(valorCol(row, header, 'X'));
      const y = parseNumeroCSV(valorCol(row, header, 'Y'));
      alturaElipsoidal = parseNumeroCSV(valorCol(row, header, 'Altura_Elipsoidal'));
      const idxOrigen = indiceCol(header, 'Origen');
      const origenCart = await resolverOrigenCartesianoMasivo(row, idxOrigen);
      const curv = await planas_cartesianas_a_curvilineas(new coord_planas(y, x, alturaElipsoidal), origenCart);
      latitud = curv.phi;
      longitud = curv.lambda;
      sistemaEntrada = `plana cartesiana ${origenCart}`;
      break;
    }

    case 'origen-usuario': {
      const x = parseNumeroCSV(valorCol(row, header, 'X'));
      const y = parseNumeroCSV(valorCol(row, header, 'Y'));
      alturaElipsoidal = parseNumeroCSV(valorCol(row, header, 'Altura_Elipsoidal'));
      const origenUsuario = document.getElementById('origenes-cartesianos-usuario').value;
      if (!origenUsuario || origenUsuario === 'defecto') {
        throw new Error('Debe seleccionar un origen creado por el usuario.');
      }
      const curv = await planas_cartesianas_a_curvilineas(new coord_planas(y, x, alturaElipsoidal), origenUsuario);
      latitud = curv.phi;
      longitud = curv.lambda;
      sistemaEntrada = `origen usuario ${origenUsuario}`;
      break;
    }

    case 'geocentrica': {
      const x = parseNumeroCSV(valorCol(row, header, 'X'));
      const y = parseNumeroCSV(valorCol(row, header, 'Y'));
      const z = parseNumeroCSV(valorCol(row, header, 'Z'));
      const curv = await geocentricas_a_curvilineas(new coord_geocentricas(x, y, z), SISTEMA_REF);
      latitud = curv.phi;
      longitud = curv.lambda;
      alturaElipsoidal = curv.h;
      break;
    }

    default:
      throw new Error(`tipo de coordenada no soportado: ${tipo}`);
  }

  const alturaNivelada = parseNumeroOpcional(row, header, 'Altura_Nivelada');
  const ondulacionArchivo = parseNumeroOpcional(row, header, 'Altura_Geoidal');

  return {
    id,
    latitud,
    longitud,
    alturaElipsoidal,
    alturaGeoidal: NaN,
    alturaNivelada,
    ondulacionArchivo,
    sistemaEntrada,
  };
}

function textoOrigenSeleccionadoPerfil() {
  const select = document.getElementById('origenes-cartesianos');
  if (!select || !select.value || select.value === 'defecto') return '';
  const option = select.options[select.selectedIndex];
  return option && option.textContent ? option.textContent.trim() : String(select.value).trim();
}

function completarOrigenVisibleTablaPerfil() {
  if (getTipoCoordenadaEfectivo() !== 'plana-cartesiana' || !csvData.length) return;
  const origen = textoOrigenSeleccionadoPerfil();
  if (!origen) return;
  csvData.forEach(p => {
    if (p.sistemaEntrada === 'plana-cartesiana') p.sistemaEntrada = `plana cartesiana ${origen}`;
  });
  renderPreview(csvData);
}

function filasPlantillaPerfil() {
  const cfg = getConfigTipo();
  if (!cfg) return [];
  const rows = [cfg.columnas];
  const base = cfg.ejemplo.slice();
  rows.push(base);
  rows.push(base.map((v, i) => i === 0 ? 'P002' : v));
  rows.push(base.map((v, i) => i === 0 ? 'P003' : v));
  return rows;
}

function descargarPlantilla() {
  const cfg = getConfigTipo();
  if (!cfg) {
    alert('Seleccione primero el tipo de coordenada.');
    return;
  }
  let rows = filasPlantillaPerfil();

  if (getTipoCoordenadaEfectivo() === 'plana-cartesiana') {
    const origen = textoOrigenSeleccionadoPerfil();
    if (origen) {
      rows = rows.map((row, idx) => {
        if (idx === 0) return row;
        const copia = row.slice();
        copia[copia.length - 1] = origen;
        return copia;
      });
    }
  }

  const csv = rows.map(r => r.join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `plantilla_nivelacion_perfil_${cfg.nombre}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function guardarXlsxPerfil(rows, filename, sheetName) {
  if (!Array.isArray(rows) || rows.length === 0) return false;

  if (typeof require === 'function') {
    try {
      const electron = require('electron');
      if (electron.ipcRenderer && electron.ipcRenderer.invoke) {
        const res = await electron.ipcRenderer.invoke('guardar-xlsx', {
          rows,
          filename,
          sheetName: sheetName || 'Resultados',
          autoSave: /^resultados/i.test(filename || ''),
        });
        if (res && res.ok) return true;
        if (res && res.canceled) return 'cancelado';
        if (res && res.error) console.error('No se pudo guardar XLSX:', res.error);
      }
    } catch (err) {
      console.error('Error guardando XLSX por IPC:', err);
    }
  }

  if (typeof window.descargarXlsx === 'function') {
    return await window.descargarXlsx(rows, filename, sheetName || 'Resultados');
  }

  return false;
}

function numeroParaExportar(valor, decimales) {
  const num = Number(valor);
  if (!Number.isFinite(num)) return '';
  if (typeof decimales !== 'number') return num;
  return Number(num.toFixed(decimales));
}

async function descargarResultadosPerfil(filas, modelo) {
  const headers = [
    'ID',
    'Tipo',
    'Latitud (deg)',
    'Longitud (deg)',
    'Altura elipsoidal h (m)',
    `Anomalia/Ondulacion ${modelo} (m)`,
    'Altura GNSS H (m)',
    'Distancia desde base origen (km)',
  ];
  const rows = [
    headers,
    ...filas.map(r => [
      r.id,
      r.tipo,
      numeroParaExportar(r.latitud, 10),
      numeroParaExportar(r.longitud, 10),
      numeroParaExportar(r.alturaElipsoidal, 4),
      numeroParaExportar(r.ondulacionN, 4),
      numeroParaExportar(r.alturaGNSS, 4),
      numeroParaExportar(r.distanciaP1Km, 3),
    ]),
  ];

  const saved = await guardarXlsxPerfil(rows, 'resultados_nivelacion_gnss_perfil.xlsx', 'Resultados');
  if (saved === true || saved === 'cancelado') return saved;

  const csv = '\ufeffsep=;\r\n' + rows.map(row => row.map(c => {
    const value = (typeof c === 'number' ? String(c).replace('.', ',') : String(c ?? '')).replace(/"/g, '""');
    return /[;"\r\n]/.test(value) ? `"${value}"` : value;
  }).join(';')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'resultados_nivelacion_gnss_perfil.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return 'csv';
}

function renderPreview(data) {
  const tbody  = document.getElementById("file-preview-body");
  const table  = document.getElementById("file-preview-table");
  const empty  = document.getElementById("empty-preview");
  const cnt    = document.getElementById("csv-count");

  tbody.innerHTML = data.map(row => `
    <tr>
      <td>${row.id || "—"}</td>
      <td>${isNaN(row.latitud)  ? "—" : formatoNumero(row.latitud, 6)}</td>
      <td>${isNaN(row.longitud) ? "—" : formatoNumero(row.longitud, 6)}</td>
      <td>${isNaN(row.alturaElipsoidal) ? "—" : formatoNumero(row.alturaElipsoidal, 4)}</td>
      <td>${isNaN(row.alturaGeoidal)    ? "—" : formatoNumero(row.alturaGeoidal, 4)}</td>
      <td>${isNaN(row.alturaNivelada)    ? "—" : formatoNumero(row.alturaNivelada, 4)}</td>
    </tr>`).join('');

  table.style.display = data.length > 0 ? "table" : "none";
  if (empty) empty.style.display = data.length > 0 ? "none" : "block";
  if (cnt)   cnt.textContent = `${data.length} filas`;
}

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 +
    Math.cos(lat1*Math.PI/180) * Math.cos(lat2*Math.PI/180) * Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function normalizarIdBase(valor) {
  return String(valor || '').trim().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function ondulacionBaseArchivo(punto) {
  if (Number.isFinite(punto.ondulacionArchivo)) return punto.ondulacionArchivo;
  if (Number.isFinite(punto.alturaElipsoidal) && Number.isFinite(punto.alturaNivelada)) {
    return punto.alturaElipsoidal - punto.alturaNivelada;
  }
  return punto.alturaGeoidal;
}

function obtenerVerticesBaseArchivo(latRef = null, lonRef = null) {
  return (csvData || [])
    .filter(p => Number.isFinite(p.latitud)
      && Number.isFinite(p.longitud)
      && Number.isFinite(p.alturaElipsoidal)
      && Number.isFinite(p.alturaNivelada))
    .map(p => ({
      name: p.id,
      lat: p.latitud,
      lon: p.longitud,
      hNivelada: p.alturaNivelada,
      hElipsoidal: p.alturaElipsoidal,
      ondulacion: ondulacionBaseArchivo(p),
      ondulacionModelo: Number.isFinite(p.alturaGeoidal) ? p.alturaGeoidal : undefined,
      distance: Number.isFinite(latRef) && Number.isFinite(lonRef)
        ? haversine(latRef, lonRef, p.latitud, p.longitud)
        : 0,
      origenArchivo: true,
    }));
}

function esFilaBaseSeleccionada(punto, base) {
  if (!punto || !base) return false;
  if (normalizarIdBase(punto.id) && normalizarIdBase(punto.id) === normalizarIdBase(base.name)) return true;
  return Math.abs(punto.latitud - base.lat) < 1e-6
    && Math.abs(punto.longitud - base.lon) < 1e-6
    && Math.abs(punto.alturaElipsoidal - base.hElipsoidal) < 0.005;
}

async function loadAndFilterPoints(lat, lon, jsonPath) {
  const data = await cargarNivelados(jsonPath);
  return data.features
    .map(f => normalizarPuntoNivelado(f, lat, lon))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 60);
}

async function cargarNivelados(jsonPath) {
  if (niveladosCache) return niveladosCache;
  const response = await fetch(jsonPath);
  niveladosCache = await response.json();
  return niveladosCache;
}

function normalizarPuntoNivelado(f, latRef, lonRef) {
  return {
    name:         f.properties.Nomenclatu,
    lat:          f.geometry.coordinates[1],
    lon:          f.geometry.coordinates[0],
    hNivelada:    f.properties.Altura_m_s,
    hElipsoidal:  f.properties.Alt_Elipso,
    // N exacto derivado de datos certificados
    ondulacion:   f.properties.Alt_Elipso - f.properties.Altura_m_s,
    distance:     Number.isFinite(latRef) && Number.isFinite(lonRef)
      ? haversine(latRef, lonRef, f.geometry.coordinates[1], f.geometry.coordinates[0])
      : 0,
  };
}

const hexIcon = color => L.divIcon({
  className: "custom-icon",
  html: `<svg width="28" height="28" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <polygon points="50,5 90,25 90,75 50,95 10,75 10,25"
      style="fill:${color};stroke:#001830;stroke-width:8;opacity:0.92"/>
  </svg>`,
  iconSize: [28, 28], iconAnchor: [14, 14],
});

function enlazarSeleccionBase(marker, point, origenArchivo) {
  marker.on('popupopen', (ev) => {
    const popupEl = ev.popup.getElement();
    const btn = popupEl ? popupEl.querySelector('[data-select-base]') : null;
    if (!btn || btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      window.selectBase(
        point.name,
        Number(point.lat),
        Number(point.lon),
        Number(point.hNivelada),
        Number(point.hElipsoidal),
        Number(point.ondulacion),
        Number(point.distance),
        origenArchivo
      );
    });
  });
}

async function displayClosestPoints(lat, lon, jsonPath) {
  try {
    const verticesArchivo = obtenerVerticesBaseArchivo(lat, lon);
    const idsArchivo = new Set(verticesArchivo.map(p => normalizarIdBase(p.name)));
    const pts = (await loadAndFilterPoints(lat, lon, jsonPath))
      .filter(p => !idsArchivo.has(normalizarIdBase(p.name)));
    map.eachLayer(layer => {
      if (layer instanceof L.Marker && layer !== userMarker) map.removeLayer(layer);
    });

    // N de referencia = promedio de N de los puntos del perfil ya calculados
    const ptsConN = csvData.filter(p => !isNaN(p.alturaGeoidal));
    const N_ref = ptsConN.length > 0
      ? ptsConN.reduce((s, p) => s + p.alturaGeoidal, 0) / ptsConN.length
      : null;

    _calidadActual = rankearGrupo(pts, N_ref);
    verticesArchivo.forEach(point => {
      _calidadActual.set(point.name, {
        label: 'ARCHIVO',
        color: '#00b4d8',
        bg: 'rgba(0,180,216,0.13)',
        icon: '◆',
        dN: Number.isFinite(N_ref) ? Math.abs(N_ref - point.ondulacion) : 0,
        d: point.distance,
      });
    });

    verticesArchivo.forEach(point => {
      const marker = L.marker([point.lat, point.lon], { icon: hexIcon('#00b4d8') }).addTo(map);
      marker.bindPopup(`
        <div style="font-family:'Segoe UI',sans-serif;font-size:12px;min-width:230px;">
          <div style="background:rgba(0,180,216,0.13);border:1px solid #00b4d8;border-radius:6px;
               padding:4px 8px;margin-bottom:7px;text-align:center;">
            <span style="color:#00b4d8;font-weight:700;font-size:11px;letter-spacing:0.08em;">
              ◆ VÉRTICE DEL ARCHIVO
            </span>
          </div>
          <b>Nomenclatura:</b> ${htmlEscape(point.name)}<br>
          <b>H Nivelada:</b> ${formatoNumero(point.hNivelada, 4)} m<br>
          <b>h Elipsoidal:</b> ${formatoNumero(point.hElipsoidal, 4)} m<br>
          <b>N archivo:</b> ${formatoNumero(point.ondulacion, 4)} m<br>
          <b>Distancia al centro:</b> ${formatoNumero(point.distance, 3)} km<br>
          <button class="btn btn-primary btn-sm mt-2 w-100" type="button" data-select-base>
            Seleccionar vértice del archivo
          </button>
        </div>`, { maxWidth: 270 });
      enlazarSeleccionBase(marker, point, true);
      marker.bindTooltip(point.name, { permanent: true, direction: "top", className: "custom-tooltip" });
    });

    pts.forEach(point => {
      const cal  = _calidadActual.get(point.name);
      const color = cal ? cal.color : '#00b4d8';
      const marker = L.marker([point.lat, point.lon], { icon: hexIcon(color) }).addTo(map);

      const badgeHtml = cal ? `
        <div style="background:${cal.bg};border:1px solid ${cal.color};border-radius:6px;
             padding:4px 8px;margin-bottom:7px;text-align:center;">
          <span style="color:${cal.color};font-weight:700;font-size:11px;letter-spacing:0.08em;">
            ${cal.icon} ${cal.label}
          </span>
          <span style="color:#888;font-size:10px;margin-left:6px;">
            d=${formatoNumero(point.distance,1)} km &nbsp;|&nbsp; |ΔN|=${formatoNumero(cal.dN,3)} m
          </span>
        </div>` : '';

      marker.bindPopup(`
        <div style="font-family:'Segoe UI',sans-serif;font-size:12px;min-width:220px;">
          ${badgeHtml}
          <div style="font-size:10px;color:#888;margin-bottom:6px;font-style:italic;">
            ⓘ Sugerencia del sistema — el criterio final es del usuario.
          </div>
          <b>Nomenclatura:</b> ${point.name}<br>
          <b>H Nivelada:</b> ${formatoNumero(point.hNivelada, 4)} m<br>
          <b>h Elipsoidal:</b> ${formatoNumero(point.hElipsoidal, 4)} m<br>
          <b>N (h−H):</b> ${formatoNumero(point.ondulacion, 4)} m<br>
          <b>Distancia:</b> ${formatoNumero(point.distance, 3)} km<br>
          <button class="btn btn-primary btn-sm mt-2 w-100" type="button" data-select-base>
            Seleccionar como base
          </button>
        </div>`, { maxWidth: 260 });
      enlazarSeleccionBase(marker, point, false);
      marker.bindTooltip(point.name, { permanent: true, direction: "top", className: "custom-tooltip" });
    });
    map.setView([lat, lon], 11);
  } catch (err) {
    console.error("Error en displayClosestPoints:", err);
    alert("No se pudieron cargar los puntos cercanos.");
  }
}

async function buscarBasePorNomenclatura() {
  const input = document.getElementById('buscar-base-input');
  const status = document.getElementById('buscar-base-status');
  const buscado = normalizarIdBase(input?.value || '');
  if (!buscado) {
    if (status) status.textContent = 'Ingrese la nomenclatura del punto base.';
    return;
  }

  try {
    const centro = map?.getCenter ? map.getCenter() : { lat: NaN, lng: NaN };
    const data = await cargarNivelados('grids/nivelados.json');
    const feature = data.features.find(f => normalizarIdBase(f.properties.Nomenclatu) === buscado);
    if (!feature) {
      if (status) status.textContent = `No se encontró ${input.value.trim()} en la base local.`;
      return;
    }

    const point = normalizarPuntoNivelado(feature, centro.lat, centro.lng);
    const marker = L.marker([point.lat, point.lon], { icon: hexIcon('#00b4d8') }).addTo(map);
    _calidadActual.set(point.name, {
      label: 'BUSCADO',
      color: '#00b4d8',
      bg: 'rgba(0,180,216,0.13)',
      icon: '⌕',
      dN: 0,
      d: point.distance,
    });
    marker.bindPopup(`
      <div style="font-family:'Segoe UI',sans-serif;font-size:12px;min-width:230px;">
        <div style="background:rgba(0,180,216,0.13);border:1px solid #00b4d8;border-radius:6px;
             padding:4px 8px;margin-bottom:7px;text-align:center;">
          <span style="color:#00b4d8;font-weight:700;font-size:11px;letter-spacing:0.08em;">
            ⌕ BASE ENCONTRADA
          </span>
        </div>
        <b>Nomenclatura:</b> ${htmlEscape(point.name)}<br>
        <b>H Nivelada:</b> ${formatoNumero(point.hNivelada, 4)} m<br>
        <b>h Elipsoidal:</b> ${formatoNumero(point.hElipsoidal, 4)} m<br>
        <b>N (h−H):</b> ${formatoNumero(point.ondulacion, 4)} m<br>
        <b>Distancia al centro actual:</b> ${formatoNumero(point.distance, 3)} km<br>
        <button class="btn btn-primary btn-sm mt-2 w-100" type="button" data-select-base>
          Seleccionar como base
        </button>
      </div>`, { maxWidth: 270 });
    enlazarSeleccionBase(marker, point, false);
    marker.openPopup();
    marker.bindTooltip(point.name, { permanent: true, direction: 'top', className: 'custom-tooltip' });
    map.setView([point.lat, point.lon], Math.max(map.getZoom(), 11));
    if (status) status.textContent = `${point.name} encontrado a ${formatoNumero(point.distance, 1)} km del centro actual.`;
  } catch (err) {
    console.error('Error buscando base:', err);
    if (status) status.textContent = 'No se pudo consultar la base local.';
  }
}

window.selectBase = function(name, lat, lon, hNivelada, hElipsoidal, ondulacion, distance, origenArchivo = false) {
  if (![lat, lon, hNivelada, hElipsoidal, ondulacion].every(Number.isFinite)) {
    alert("Este punto base tiene datos incompletos o inválidos y no se puede seleccionar.");
    return;
  }
  if (selectedPoints.length >= 2) {
    alert("Ya seleccionó 2 puntos base. Elimine uno para cambiar.");
    return;
  }
  if (selectedPoints.some(p => p.name === name)) {
    alert("Este punto ya fue seleccionado.");
    return;
  }
  selectedPoints.push({ name, lat, lon, hNivelada, hElipsoidal, ondulacion, distance, origenArchivo });
  renderSelectedList();
};

function calculateAverageLocation() {
  if (!csvData || csvData.length === 0) {
    alert("Primero cargue un archivo válido.");
    return;
  }
  const verticesArchivo = obtenerVerticesBaseArchivo();
  const puntosCentro = verticesArchivo.length >= 2
    ? verticesArchivo.map(p => ({ latitud: p.lat, longitud: p.lon }))
    : csvData;
  let sumLat = 0, sumLon = 0, n = 0;
  puntosCentro.forEach(p => {
    if (!isNaN(p.latitud) && !isNaN(p.longitud)) { sumLat += p.latitud; sumLon += p.longitud; n++; }
  });
  if (n === 0) { alert("No se encontraron coordenadas válidas."); return; }

  const avgLat = sumLat / n, avgLon = sumLon / n;
  if (userMarker) map.removeLayer(userMarker);
  userMarker = L.marker([avgLat, avgLon], { icon: hexIcon('#00ff88') })
    .addTo(map)
    .bindPopup(`<b>Centro del perfil</b><br>Lat: ${formatoNumero(avgLat, 5)}<br>Lon: ${formatoNumero(avgLon, 5)}${verticesArchivo.length >= 2 ? '<br><small>Calculado con vértices del archivo</small>' : ''}`)
    .openPopup();
  map.setView([avgLat, avgLon], 11);
  displayClosestPoints(avgLat, avgLon, "grids/nivelados.json");
}

function renderMemoriaPerfil(data) {
  const el = document.getElementById('memoria-calculo-perfil');
  if (!el || !data || !data.memoria) return;

  const { p1, p2, bases, objetivos, filas, memoria, modelo, distTotalKm } = data;
  const fecha = new Date();
  const fueraLinea = objetivos.filter(o => o.fueraDeLinea);
  const alturaFinalCierre = memoria.tramos[memoria.tramos.length - 1]?.alturaAcumulada;

  const tablaBases = `
    <div class="table-responsive">
      <table class="table table-sm table-bordered mc-tbl mb-0">
        <thead><tr>
          <th>Rol</th><th>ID</th><th>Latitud</th><th>Longitud</th>
          <th>h (m)</th><th>N certificado</th><th>N modelo</th><th>N usado</th><th>H conocida</th>
        </tr></thead>
        <tbody>
          ${[
            { rol: 'Origen', p: p1, base: bases[0], nModelo: p1.ondulacionModelo },
            { rol: 'Cierre', p: p2, base: bases[1], nModelo: p2.ondulacionModelo },
          ].map(r => `
            <tr>
              <td><strong>${r.rol}</strong></td>
              <td>${htmlEscape(r.p.name)}</td>
              <td class="text-end">${fmt(r.p.lat, 8)}</td>
              <td class="text-end">${fmt(r.p.lon, 8)}</td>
              <td class="text-end">${fmt(r.p.hElipsoidal, 4)}</td>
              <td class="text-end">${fmt(r.p.ondulacion, 4)}</td>
              <td class="text-end">${fmt(r.nModelo, 4)}</td>
              <td class="text-end"><strong>${fmt(r.base.ondulacionN, 1)}</strong></td>
              <td class="text-end"><strong>${fmt(r.p.hNivelada, 4)}</strong></td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  const tablaNormalizados = `
    <div class="table-responsive">
      <table class="table table-sm table-bordered mc-tbl mb-0">
        <thead><tr>
          <th>ID</th><th>Latitud</th><th>Longitud</th><th>h elipsoidal</th><th>N modelo</th><th>N redondeada</th>
        </tr></thead>
        <tbody>
          ${memoria.tramos.map(t => `
            <tr>
              <td>${htmlEscape(t.id)}${t.tipo.includes('cierre') ? ' <strong>(cierre)</strong>' : ''}</td>
              <td class="text-end">${fmt(t.latitud, 8)}</td>
              <td class="text-end">${fmt(t.longitud, 8)}</td>
              <td class="text-end">${fmt(t.alturaElipsoidal, 4)}</td>
              <td class="text-end">${fmt(t.ondulacionModelo, 4)}</td>
              <td class="text-end"><strong>${fmt(t.ondulacionRedondeada, 1)}</strong></td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  const tablaRelativos = `
    <div class="table-responsive">
      <table class="table table-sm table-bordered mc-tbl mb-0">
        <thead><tr>
          <th>Orden</th><th>Punto</th><th>h<sub>i</sub>−h<sub>base</sub></th>
          <th>N<sub>i</sub>−N<sub>base</sub></th><th>ΔH<sub>GPS relativo</sub></th>
          <th>ΔH<sub>GPS tramo</sub></th>
        </tr></thead>
        <tbody>
          ${memoria.tramos.map((t, i) => {
            const dh = t.alturaElipsoidal - p1.hElipsoidal;
            const dn = t.ondulacionRedondeada - memoria.nP1;
            return `<tr>
              <td class="text-center">${t.orden}</td>
              <td>${htmlEscape(t.id)}</td>
              <td class="text-end">${fmt(dh, 3)}</td>
              <td class="text-end">${fmt(dn, 3)}</td>
              <td class="text-end"><strong>${fmt(t.deltaHRelativo, 3)}</strong></td>
              <td class="text-end"><strong>${fmt(t.incrementoGPS, 3)}</strong>${i === 0 ? '' : ' <span class="text-muted">= relativo actual - anterior</span>'}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;

  const tablaCierre = `
    <div class="table-responsive">
      <table class="table table-sm table-bordered mc-tbl mb-0">
        <tbody>
          <tr><td>Diferencia nivelada conocida entre bases</td><td class="text-end"><strong>${fmt(memoria.diferenciaConocida, 3)} m</strong></td></tr>
          <tr><td>Suma de incrementos GPS por tramo</td><td class="text-end"><strong>${fmt(memoria.sumaIncrementos, 3)} m</strong></td></tr>
          <tr><td>Error de cierre</td><td class="text-end"><strong>${fmt(memoria.errorCierre, 3)} m</strong></td></tr>
          <tr><td>Número de tramos</td><td class="text-end"><strong>${memoria.numeroTramos}</strong></td></tr>
          <tr><td>Corrección uniforme por tramo</td><td class="text-end"><strong>${fmt(memoria.correccionPorTramo, 6)} m</strong></td></tr>
        </tbody>
      </table>
    </div>`;

  const tablaAcumulada = `
    <div class="table-responsive">
      <table class="table table-sm table-bordered mc-tbl mb-0">
        <thead><tr>
          <th>Orden</th><th>Punto</th><th>ΔH tramo</th><th>Corrección</th>
          <th>ΔH corregido</th><th>H acumulada</th><th>Dist. base origen</th><th>Control</th>
        </tr></thead>
        <tbody>
          <tr>
            <td class="text-center">0</td><td><strong>${htmlEscape(p1.name)}</strong> (base origen)</td>
            <td class="text-end">—</td><td class="text-end">—</td><td class="text-end">—</td>
            <td class="text-end"><strong>${fmt(p1.hNivelada, 3)}</strong></td><td class="text-end">${fmt(0, 3)}</td><td>Dato conocido</td>
          </tr>
          ${memoria.tramos.map(t => `
            <tr>
              <td class="text-center">${t.orden}</td>
              <td>${htmlEscape(t.id)}${t.tipo.includes('cierre') ? ' <strong>(base cierre)</strong>' : ''}</td>
              <td class="text-end">${fmt(t.incrementoGPS, 3)}</td>
              <td class="text-end">${fmt(t.correccionTramo, 6)}</td>
              <td class="text-end"><strong>${fmt(t.incrementoCorregido, 3)}</strong></td>
              <td class="text-end"><strong>${fmt(t.alturaAcumulada, 3)}</strong></td>
              <td class="text-end">${fmt(t.distanciaP1Km, 3)} km</td>
              <td>${t.fueraDeLinea ? '<span style="color:#ff9800;font-weight:700;">Fuera de línea</span>' : 'Dentro del perfil'}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  const tablaSalida = `
    <div class="table-responsive">
      <table class="table table-sm table-bordered mc-tbl mb-0">
        <thead><tr>
          <th>ID</th><th>Tipo</th><th>Latitud</th><th>Longitud</th>
          <th>h (m)</th><th>N usada</th><th>H GNSS</th><th>Dist. P1</th>
        </tr></thead>
        <tbody>
          ${filas.map(r => `
            <tr>
              <td><strong>${htmlEscape(r.id)}</strong></td>
              <td>${htmlEscape(r.tipo)}</td>
              <td class="text-end">${fmt(r.latitud, 6)}</td>
              <td class="text-end">${fmt(r.longitud, 6)}</td>
              <td class="text-end">${fmt(r.alturaElipsoidal, 4)}</td>
              <td class="text-end">${fmt(r.ondulacionN, 4)}</td>
              <td class="text-end"><strong>${fmt(r.alturaGNSS, 4)}</strong></td>
              <td class="text-end">${fmt(r.distanciaP1Km, 3)} km</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  let html = `
    <div class="niv-pts-hdr">
      <i class="bi bi-calculator-fill"></i>
      Memoria de Cálculo — Nivelación GNSS por Perfil
    </div>
    <div class="mem-body">
      <div class="mem-toolbar">
        <div>
          <div style="font-weight:700;">MAGNA-SIRGAS / GRS80</div>
          <div style="font-size:0.72rem;color:var(--text-muted);">${fecha.toLocaleDateString()} ${fecha.toLocaleTimeString()}</div>
        </div>
        <div class="mem-badges">
          <span class="mem-badge">Modelo ${htmlEscape(modelo)}</span>
          <span class="mem-badge">${objetivos.length} puntos objetivo</span>
          <span class="mem-badge">2 bases</span>
          <span class="mem-badge">Distancia cierre ${fmt(distTotalKm, 3)} km</span>
        </div>
      </div>
      ${memStep(1, 'Puntos base y ondulación usada', tablaBases,
        'N usado en bases = N del modelo redondeado a 0,1 m para compatibilidad MAGNA5; H de las bases se conserva como dato conocido.')}
      ${memStep(2, 'Puntos del perfil normalizados', tablaNormalizados,
        'Cada plantilla se convierte primero a φ, λ, h; luego se interpola N en el modelo seleccionado.')}
      ${memStep(3, 'Diferencias GPS relativas y por tramo', tablaRelativos,
        'ΔH<sub>GPS relativo,i</sub> = (h<sub>i</sub> − h<sub>base</sub>) − (N<sub>i</sub> − N<sub>base</sub>); ΔH<sub>tramo,i</sub> = relativo<sub>i</sub> − relativo<sub>i−1</sub>.')}
      ${memStep(4, 'Cierre altimétrico', tablaCierre,
        'Error de cierre = (H<sub>cierre</sub> − H<sub>origen</sub>) − ΣΔH<sub>GPS tramo</sub>; corrección por tramo = error / número de tramos.')}
      ${memStep(5, 'Incrementos corregidos y altura acumulada', tablaAcumulada,
        'ΔH corregido = ΔH GPS tramo + corrección por tramo; H acumulada inicia en la base origen.')}
      ${memStep(6, 'Resultado final documentado', tablaSalida,
        'Bases reportadas con altura conocida; objetivos con altura GNSS ajustada por cierre.')}
      ${renderAjusteMetodologicoPerfil(memoria)}
      ${fueraLinea.length ? `<div class="mem-result" style="background:rgba(255,152,0,0.08);border-color:rgba(255,152,0,0.35);">
        <strong>Advertencia:</strong> ${fueraLinea.length} punto(s) quedaron fuera del tramo entre bases:
        ${fueraLinea.map(p => `<strong>${htmlEscape(p.id)}</strong>`).join(', ')}. Se reportan por extrapolación.
      </div>` : ''}
      <div class="mem-result">
        <strong>Control de cierre:</strong> la altura acumulada en la base de cierre es
        <strong>${fmt(alturaFinalCierre, 3)} m</strong> y la altura conocida de cierre es
        <strong>${fmt(p2.hNivelada, 3)} m</strong>.
        Diferencia residual: <strong>${fmt(alturaFinalCierre - p2.hNivelada, 6)} m</strong>.
      </div>
    </div>`;

  el.innerHTML = html;
  el.style.display = 'block';
  ultimaMemoriaPerfil = data;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function calcularNivelacion() {
  try {
    if (selectedPoints.length !== 2)
      throw new Error("Seleccione exactamente 2 puntos base en el mapa.");
    if (csvData.length === 0)
      throw new Error("No hay puntos cargados. Cargue un archivo primero.");

    const p1 = selectedPoints[0]; // origen — ancla del ajuste
    const p2 = selectedPoints[1]; // cierre — recibe la distribución del error
    const datosModelo = await loadGridCabecero();
    const nModeloP1 = interpolarBilineal(datosModelo, p1.lat, p1.lon);
    const nModeloP2 = interpolarBilineal(datosModelo, p2.lat, p2.lon);
    const p1Calc = { ...p1, ondulacionModelo: nModeloP1 !== null ? nModeloP1 : p1.ondulacion };
    const p2Calc = { ...p2, ondulacionModelo: nModeloP2 !== null ? nModeloP2 : p2.ondulacion };
    const objetivosPerfil = csvData
      .filter(p => !selectedPoints.some(base => esFilaBaseSeleccionada(p, base)))
      .sort((a, b) => (a.ordenArchivo ?? 0) - (b.ordenArchivo ?? 0));

    if (objetivosPerfil.length === 0) {
      throw new Error(
        'El archivo solo contiene los vértices base seleccionados. ' +
        'Agregue al archivo al menos un punto objetivo del perfil sin Altura_Nivelada, ' +
        'o seleccione bases externas de la red.'
      );
    }

    const { bases, objetivos, errorCierre, distTotalKm, memoria } =
      calcularPerfilNivelacionMagna5(p1Calc, p2Calc, objetivosPerfil);

    const fueraDeLinea = objetivos.filter(o => o.fueraDeLinea);
    if (fueraDeLinea.length > 0) {
      const nombres = fueraDeLinea.map(o => o.id).join(', ');
      notificarPerfil(
        `Aviso: ${fueraDeLinea.length} punto(s) están más lejos del origen que el ` +
        `propio punto de cierre (${p2.name}), fuera de la línea nivelada cerrada:\n` +
        `${nombres}\n\nSus alturas se obtuvieron por extrapolación, no por ` +
        `interpolación entre las dos bases, y deben revisarse con mayor cautela.`,
        'warning'
      );
    }

    // Filas: bases primero (altura conocida, sin recalcular), luego objetivos.
    const filas = [
      ...bases,
      ...objetivos.map(o => ({ ...o, tipo: o.fueraDeLinea ? 'OBJETIVO (fuera de línea)' : 'OBJETIVO' })),
    ];

    renderMemoriaPerfil({
      p1: p1Calc,
      p2: p2Calc,
      bases,
      objetivos,
      filas,
      memoria,
      modelo: getSelectedModel(),
      distTotalKm,
      errorCierre,
    });

    document.dispatchEvent(new CustomEvent('nivp:resultado', { detail: { errorCierre, distTotalKm, nObjetivos: objetivos.length } }));

    // Descargar resultado profesional en XLSX; si no está disponible, CSV limpio.
    const modelo = getSelectedModel();
    const descarga = await descargarResultadosPerfil(filas, modelo);

    setStatus("status-bases",
      `Cálculo completado — ${objetivos.length} puntos objetivo + 2 bases (error de cierre = ${formatoNumero(errorCierre * 1000, 1)} mm en ${formatoNumero(distTotalKm, 2)} km)`,
      true);
    if (descarga !== 'cancelado') {
      notificarPerfil(
        `Cálculo completado.\n` +
        `${objetivos.length} puntos objetivo procesados + 2 puntos base (con su altura conocida, sin recalcular).\n` +
        `Error de cierre: ${formatoNumero(errorCierre, 4)} m en ${formatoNumero(distTotalKm, 3)} km.\n` +
        `Archivo generado: ${descarga === 'csv' ? 'resultados_nivelacion_gnss_perfil.csv' : 'resultados_nivelacion_gnss_perfil.xlsx'}`,
        'success'
      );
    }

  } catch (err) {
    console.error(err);
    notificarPerfil("Error en el cálculo: " + err.message, 'error');
  }
}

function clearData() {
  csvData.length = 0;
  selectedPoints.length = 0;

  document.getElementById("file-preview-body").innerHTML = "";
  document.getElementById("file-preview-table").style.display = "none";
  document.getElementById("empty-preview").style.display = "block";
  document.getElementById("file-name-display").textContent = "Sin archivo seleccionado";
  document.getElementById("file-upload").value = "";
  onTipoCoordenadaChange();
  const memoria = document.getElementById('memoria-calculo-perfil');
  if (memoria) {
    memoria.innerHTML = '';
    memoria.style.display = 'none';
  }
  ultimaMemoriaPerfil = null;

  const cnt = document.getElementById("csv-count");
  if (cnt) cnt.textContent = "0 filas";

  if (userMarker) { map.removeLayer(userMarker); userMarker = null; }
  map.eachLayer(layer => { if (layer instanceof L.Marker) map.removeLayer(layer); });

  renderSelectedList();
  setStatus("status-csv", "Sin archivo cargado", false);
}
