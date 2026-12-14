const { ETIQUETA_ORIGEN_SQL } = require('../db/etiqueta_origen.js');
/**
 * MAGNA-SIRGAS AWO - Módulo de Velocidades Individual
 */

const coord_planas_cartesianas = require("../class/coord_planas_cartesianas.js");
const coord_planas             = require("../class/coord_planas.js");
const coord_curvilineas        = require("../class/coord_curvilineas.js");
const coord_geocentricas       = require("../class/coord_geocentricas.js");
const conexion                 = require('../db/conexion.js');
const { formatoNumero }        = require('../class/formato.js');
const { parseNumeroFlexible }  = require('./controller/numero_utils.js');
const { cargarSelectOrigenesUsuario } = require('./controller/origen_cartesiano_ui.js');

const {
  planas_cartesianas_a_curvilineas,
  geocentricas_a_curvilineas,
  curvilineas_a_geocentricas,
  planas_a_curvilineas,
  curvilineas_a_planas,
  curvilineas_a_planas_cartesianas
} = require('../controller/conversion_coordenadas.js');

const {
  origen_nacional,
  gauss_kruger,
  origen_UTM,
  origen_UTM_planas_a_curvilienas
} = require('../controller/origen.js');

const origen = require('../class/origen.js');

function getModoOrigenPlana() {
  return document.getElementById('modo-origen-plana')?.value || 'igac';
}

function actualizarModoOrigenPlana() {
  const esUsuario = getModoOrigenPlana() === 'usuario';
  const panelIgac = document.getElementById('origen-igac-plana-panel');
  const panelUsuario = document.getElementById('origen-usuario-plana-panel');
  if (panelIgac) panelIgac.hidden = esUsuario;
  if (panelUsuario) panelUsuario.hidden = !esUsuario;
  if (esUsuario) {
    cargarSelectOrigenesUsuario('origenes-cartesianos-usuario-plana', 'MAGNA-SIRGAS');
  }
}

// ===================================================================
//   EVENTO DOMContentLoaded
// ===================================================================

document.addEventListener('DOMContentLoaded', function () {
  cargarSelectOrigenesUsuario('origenes-cartesianos-usuario', 'MAGNA-SIRGAS');
  cargarSelectOrigenesUsuario('origenes-cartesianos-usuario-plana', 'MAGNA-SIRGAS');
  document.getElementById('modo-origen-plana')?.addEventListener('change', actualizarModoOrigenPlana);
  actualizarModoOrigenPlana();
  document.querySelectorAll('#myTab button[data-bs-toggle="tab"]').forEach(tab => {
    tab.addEventListener('shown.bs.tab', function () {
      if (this.id === 'origen-usuario-tab') {
        cargarSelectOrigenesUsuario('origenes-cartesianos-usuario', 'MAGNA-SIRGAS');
      }
    });
  });

  // Calificador de hemisferio en vivo junto a cada campo decimal, detectado por el signo.
  (function () {
    const latInput = document.getElementById('latitud-decimal');
    const lonInput = document.getElementById('longitud-decimal');
    const latHint = document.getElementById('hem-lat-decimal');
    const lonHint = document.getElementById('hem-lon-decimal');
    if (latInput && latHint) {
      latInput.addEventListener('input', () => {
        const v = parseNumeroFlexible(latInput.value);
        latHint.textContent = isNaN(v) ? '—' : (v >= 0 ? 'AL NORTE DEL ECUADOR' : 'AL SUR DEL ECUADOR');
      });
    }
    if (lonInput && lonHint) {
      lonInput.addEventListener('input', () => {
        const v = parseNumeroFlexible(lonInput.value);
        lonHint.textContent = isNaN(v) ? '—' : (v >= 0 ? 'AL ESTE DE GREENWICH' : 'AL OESTE DE GREENWICH');
      });
    }
  })();
  const calculateButton = document.getElementById('calcular');
  const clearButton     = document.getElementById('limpiar');

  const latitudGrados      = document.getElementById('latitud-grados');
  const latitudMinutos     = document.getElementById('latitud-minutos');
  const latitudSegundos    = document.getElementById('latitud-segundos');
  const latitudHemisferio  = document.getElementById('latitud-hemisferio');
  const longitudGrados     = document.getElementById('longitud-grados');
  const longitudMinutos    = document.getElementById('longitud-minutos');
  const longitudSegundos   = document.getElementById('longitud-segundos');
  const longitudHemisferio = document.getElementById('longitud-hemisferio');

  const latitudDecimal  = document.getElementById('latitud-decimal');
  const longitudDecimal = document.getElementById('longitud-decimal');

  const velocidadNorteSur  = document.getElementById('velocidad-norte-sur');
  const velocidadEsteOeste = document.getElementById('velocidad-este-oeste');
  const velocidadX         = document.getElementById('velocidad-x');
  const velocidadY         = document.getElementById('velocidad-y');
  const velocidadZ         = document.getElementById('velocidad-z');
  const modeloSelect       = document.getElementById('modelo-velocidades');

  // ----------------------------------------------------------------
  //  BOTÓN CALCULAR
  // ----------------------------------------------------------------
  calculateButton.addEventListener('click', async function (event) {
    event.preventDefault();

    const nav_a = document.querySelector("#myTab .nav-link.active")?.id;
    if (!nav_a) {
      alert("Error: No se pudo determinar la pestaña activa.");
      return;
    }

    let lat, lon;

    if (nav_a === 'elipsoidaldecimal-tab') {
      lat = parseNumeroFlexible(latitudDecimal.value);
      lon = parseNumeroFlexible(longitudDecimal.value);

    } else if (nav_a === 'elipsoidal-tab') {
      const latGrados     = parseNumeroFlexible(latitudGrados.value);
      const latMinutos    = parseNumeroFlexible(latitudMinutos.value);
      const latSegundos   = parseNumeroFlexible(latitudSegundos.value);
      const latHemisferio = latitudHemisferio.value;
      const lonGrados     = parseNumeroFlexible(longitudGrados.value);
      const lonMinutos    = parseNumeroFlexible(longitudMinutos.value);
      const lonSegundos   = parseNumeroFlexible(longitudSegundos.value);
      const lonHemisferio = longitudHemisferio.value;

      lat = latGrados + (latMinutos / 60) + (latSegundos / 3600);
      if (latHemisferio === 'S') lat = -lat;
      lon = lonGrados + (lonMinutos / 60) + (lonSegundos / 3600);
      if (lonHemisferio === 'W') lon = -lon;

    } else if (nav_a === 'origen-nacional-tab') {
      const norte = parseNumeroFlexible(document.getElementById('norte').value);
      const este  = parseNumeroFlexible(document.getElementById('este').value);
      const cp_on = new coord_planas(norte, este, 0);
      const on    = await origen_nacional('MAGNA-SIRGAS');
      if (!on) throw new Error('No se pudo cargar el origen nacional MAGNA-SIRGAS.');
      const ccr   = await planas_a_curvilineas(cp_on, on, 'MAGNA-SIRGAS');
      const cc    = new coord_curvilineas(ccr.phi, ccr.lambda, 0);
      lat = cc.phi;
      lon = cc.lambda;

    } else if (nav_a === 'geocentrica-tab') {
      const X = parseNumeroFlexible(document.getElementById('x').value);
      const Y = parseNumeroFlexible(document.getElementById('y').value);
      const Z = parseNumeroFlexible(document.getElementById('z').value);
      const elipsoidal = geocentricToEllipsoidal(X, Y, Z);
      lat = elipsoidal.latitude;
      lon = elipsoidal.longitude;

    } else if (nav_a === 'plana-cartesiana-tab') {
      const npc              = parseNumeroFlexible(document.getElementById('norte-pc').value);
      const epc              = parseNumeroFlexible(document.getElementById('este-pc').value);
      const usaOrigenUsuario = getModoOrigenPlana() === 'usuario';
      const origen_cartesiano = usaOrigenUsuario
        ? document.getElementById('origenes-cartesianos-usuario-plana').value
        : document.getElementById('origenes-cartesianos').value;
      if (!origen_cartesiano || origen_cartesiano === 'defecto') {
        alert(usaOrigenUsuario ? 'Debes escoger un origen creado por el usuario' : 'Debes escoger un origen IGAC');
        return;
      }
      const c_p    = new coord_planas(npc, epc, 0);
      const c_cc_m = await planas_cartesianas_a_curvilineas(c_p, origen_cartesiano);
      const cc     = new coord_curvilineas(c_cc_m.phi, c_cc_m.lambda, c_cc_m.h);
      lat = cc.phi;
      lon = cc.lambda;

    } else if (nav_a === 'origen-usuario-tab') {
      const npc = parseNumeroFlexible(document.getElementById('norte-ou').value);
      const epc = parseNumeroFlexible(document.getElementById('este-ou').value);
      const origen_cartesiano = document.getElementById('origenes-cartesianos-usuario').value;
      if (!origen_cartesiano || origen_cartesiano === 'defecto') {
        alert('Debes escoger un origen creado por el usuario');
        return;
      }
      const c_p = new coord_planas(npc, epc, 0);
      const c_cc_m = await planas_cartesianas_a_curvilineas(c_p, origen_cartesiano);
      const cc = new coord_curvilineas(c_cc_m.phi, c_cc_m.lambda, c_cc_m.h);
      lat = cc.phi;
      lon = cc.lambda;

    } else if (nav_a === 'utm-tab') {
      const nutm   = parseNumeroFlexible(document.getElementById('norte-utm').value);
      const eutm   = parseNumeroFlexible(document.getElementById('este-utm').value);
      const huso   = parseInt(document.getElementById('huso').value);
      const hemisf = document.getElementById('hemisferio').value;
      const c_utm  = new coord_planas(nutm, eutm, 0);
      const o_utm  = await origen_UTM_planas_a_curvilienas(huso, hemisf);
      const cutm   = await planas_a_curvilineas(c_utm, o_utm, 'MAGNA-SIRGAS');
      const cc     = new coord_curvilineas(cutm.phi, cutm.lambda, cutm.h);
      lat = cc.phi;
      lon = cc.lambda;

    } else if (nav_a === 'gauss-kruger-tab') {
      const ngk    = parseNumeroFlexible(document.getElementById('norte-gk').value);
      const egk    = parseNumeroFlexible(document.getElementById('este-gk').value);
      const orig_gk = document.getElementById('origen-gauss').value;
      const c_gk   = new coord_planas(ngk, egk, 0);
      const o      = await gauss_kruger(orig_gk, 'MAGNA-SIRGAS');
      const cgk    = await planas_a_curvilineas(c_gk, o, 'MAGNA-SIRGAS');
      const cc     = new coord_curvilineas(cgk.phi, cgk.lambda, cgk.h);
      lat = cc.phi;
      lon = cc.lambda;
    }

    // El error va junto a los campos de la pestaña activa (window.msMarcarCamposPanel).
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      window.msMarcarCamposPanel();
      return;
    }

    try {
      const modelo = modeloSelect?.value;
      const result = await getVelocitiesFromFile(lat, lon, modelo);

      if (valoresResultadoValidos(result)) {
        const { velocities, cuadrantes, t, u, vSN, vWE, latN, latS, lonW, lonE } = result;
        velocidadNorteSur.value  = formatoNumero(velocities.velocitySN, 6);
        velocidadEsteOeste.value = formatoNumero(velocities.velocityWE, 6);
        velocidadX.value         = formatoNumero(velocities.velocityX, 6);
        velocidadY.value         = formatoNumero(velocities.velocityY, 6);
        velocidadZ.value         = formatoNumero(velocities.velocityZ, 6);
        if (typeof window._viShowResults === 'function') window._viShowResults();
        mostrarDiagrama({ lat, lon, latN, latS, lonW, lonE,
          NO: cuadrantes.NO, NE: cuadrantes.NE, SO: cuadrantes.SO, SE: cuadrantes.SE,
          t, u, vSN, vWE });
      } else {
        window.msNotify('El punto (φ ' + formatoNumero(lat, 6) + '°, λ ' + formatoNumero(lon, 6) + '°) está fuera de la cobertura del modelo ' + (modeloSelect?.selectedOptions?.[0]?.textContent || 'de velocidades') + '. Revise las coordenadas.', 'error', 8000);
      }
    } catch (error) {
      console.error("Error al calcular las velocidades:", error);
      alert("Ocurrió un error al calcular las velocidades.");
    }
  });

  // ----------------------------------------------------------------
  //  BOTÓN LIMPIAR
  // ----------------------------------------------------------------
  clearButton.addEventListener('click', function (event) {
    event.preventDefault();

    document
      .querySelectorAll('#ondulacionForm input')
      .forEach(input => { input.value = ''; });

    const latHint = document.getElementById('hem-lat-decimal');
    const lonHint = document.getElementById('hem-lon-decimal');
    if (latHint) latHint.textContent = '—';
    if (lonHint) lonHint.textContent = '—';

    velocidadNorteSur.value  = '';
    velocidadEsteOeste.value = '';
    velocidadX.value         = '';
    velocidadY.value         = '';
    velocidadZ.value         = '';
    if (typeof window._viHideResults === 'function') window._viHideResults();
  });
});

// ===================================================================
//   CLASES
// ===================================================================

class EllipsoidalCoordinate {
  constructor(latitude, longitude, ellipsoidalHeight = 0) {
    this.latitude          = latitude;
    this.longitude         = longitude;
    this.ellipsoidalHeight = ellipsoidalHeight;
  }
}

class Velocities {
  constructor() {
    this.velocitySN = 0;
    this.velocityWE = 0;
    this.velocityX  = 0;
    this.velocityY  = 0;
    this.velocityZ  = 0;
  }
  setVelocitySN(v) { this.velocitySN = v; }
  setVelocityWE(v) { this.velocityWE = v; }
  setVelocityX(v)  { this.velocityX  = v; }
  setVelocityY(v)  { this.velocityY  = v; }
  setVelocityZ(v)  { this.velocityZ  = v; }
  getVelocitySN()  { return this.velocitySN; }
  getVelocityWE()  { return this.velocityWE; }
}

// ===================================================================
//   FUNCIONES DE CÁLCULO PRINCIPAL
// ===================================================================

const MODELOS_VELOCIDAD = {
  'Velogrid2022.txt': { nombre: 'VEMOS 2022', formato: 'vemos' },
  'Velogrid2017.txt': { nombre: 'VEMOS 2017', formato: 'vemos' },
  'Velogrid2015.txt': { nombre: 'VEMOS 2015', formato: 'vemos' },
  'Velogrid2010.txt': { nombre: 'VEMOS 2009', formato: 'vemos' },
  'Velogrid2003.txt': { nombre: 'VEMOS 2003', formato: 'vemos' },
};

function getFilePathByModel(modeloArchivo) {
  const archivo = modeloArchivo || document.getElementById("modelo-velocidades").value;
  return `grids/${archivo}`;
}

function getModeloVelocidadActual(modeloArchivo) {
  const archivo = modeloArchivo || document.getElementById("modelo-velocidades").value;
  return MODELOS_VELOCIDAD[archivo] || { nombre: archivo, formato: 'vemos' };
}

function parsearLineaVelocidad(line, modelo) {
  const parts = line.trim().split(';');
  if (parts.length < 4) return null;
  const pLat = parseFloat(parts[0]);
  const pLon = parseFloat(parts[1]);
  const vSN  = parseFloat(parts[2]);
  const vWE  = parseFloat(parts[3]);
  if (isNaN(pLat) || isNaN(pLon) || isNaN(vSN) || isNaN(vWE)) return null;
  return [pLat, pLon, vSN, vWE];
}

function valoresResultadoValidos(result) {
  if (!result || !result.velocities) return false;
  const v = result.velocities;
  return [
    v.velocitySN, v.velocityWE, v.velocityX, v.velocityY, v.velocityZ,
    result.latN, result.latS, result.lonW, result.lonE, result.t, result.u,
    result.vSN, result.vWE
  ].every(Number.isFinite);
}

// Grilla VEMOS leída e indexada una sola vez por archivo (antes se releía
// en cada cálculo: ≈ 6,5 ms por punto). La interpolación no cambia.
const grillasVelocidades = new Map();
function grillaVelocidades(filePath, modelo) {
  if (!grillasVelocidades.has(filePath)) {
    const promesa = (async () => {
      const response = await fetch(filePath);
      if (!response.ok) throw new Error("No se pudo cargar el archivo de grilla.");

      const textData = await response.text();
      const lines    = textData.trim().split(/\r?\n/);

      const puntos = [];
      for (const line of lines) {
        const punto = parsearLineaVelocidad(line, modelo);
        if (punto) puntos.push(punto);
      }

      if (puntos.length === 0) return null;

      // Calcular paso de la grilla desde los valores únicos ordenados
      const latsU   = [...new Set(puntos.map(p => p[0]))].sort((a, b) => a - b);
      const lonsU   = [...new Set(puntos.map(p => p[1]))].sort((a, b) => a - b);
      const stepLat = latsU.length > 1 ? Math.round((latsU[1] - latsU[0]) * 1e6) / 1e6 : 1.0;
      const stepLon = lonsU.length > 1 ? Math.round((lonsU[1] - lonsU[0]) * 1e6) / 1e6 : 1.0;

      // Mapa de lookup lat,lon → {vSN, vWE}
      const grilla = new Map();
      for (const [pLat, pLon, vSN, vWE] of puntos) {
        grilla.set(`${pLat.toFixed(6)},${pLon.toFixed(6)}`, { vSN, vWE });
      }
      return { stepLat, stepLon, grilla };
    })();
    promesa.catch(() => grillasVelocidades.delete(filePath));
    grillasVelocidades.set(filePath, promesa);
  }
  return grillasVelocidades.get(filePath);
}

/**
 * Carga la grilla VEMOS, calcula los 4 nodos celda, interpola
 * bilinealmente (igual que ondulación geoidal) y devuelve las
 * velocidades + los 4 puntos cuadrante con coordenadas, valores y pesos.
 */
async function getVelocitiesFromFile(lat, lon, modeloArchivo) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const filePath = getFilePathByModel(modeloArchivo);
  const modelo = getModeloVelocidadActual(modeloArchivo);
  try {
    const g = await grillaVelocidades(filePath, modelo);
    if (!g) return null;
    const { stepLat, stepLon, grilla } = g;

    const k = (v) => v.toFixed(6);

    // Nodos de la celda de grilla que rodea el punto de consulta
    const latS = parseFloat((Math.floor(lat / stepLat) * stepLat).toFixed(6));
    const latN = parseFloat((latS + stepLat).toFixed(6));
    const lonW = parseFloat((Math.floor(lon / stepLon) * stepLon).toFixed(6));
    const lonE = parseFloat((lonW + stepLon).toFixed(6));

    const pNO = grilla.get(`${k(latN)},${k(lonW)}`);  // Nor-Oeste
    const pNE = grilla.get(`${k(latN)},${k(lonE)}`);  // Nor-Este
    const pSO = grilla.get(`${k(latS)},${k(lonW)}`);  // Sur-Oeste
    const pSE = grilla.get(`${k(latS)},${k(lonE)}`);  // Sur-Este

    // Especificación IGAC: calcular con los nodos disponibles (mínimo una esquina)
    if (!pNO && !pNE && !pSO && !pSE) return null;

    // Fracciones para posicionamiento visual en el diagrama (no usadas en IDW)
    const t = (latN - lat) / (latN - latS);
    const u = (lon  - lonW) / (lonE - lonW);

    // Coincidencia exacta con nodo: el valor se toma directo, pero se
    // conservan los limites de celda para evitar coordenadas NaN en el diagrama.
    const exact = grilla.get(`${k(lat)},${k(lon)}`);
    if (exact) {
      const vel = new Velocities();
      vel.setVelocitySN(exact.vSN);
      vel.setVelocityWE(exact.vWE);
      const pExact = { lat, lon, vSN: exact.vSN, vWE: exact.vWE, distance: 0, peso: '100.00' };
      return {
        velocities: calculateXYZ(vel, new EllipsoidalCoordinate(lat, lon)),
        cuadrantes: { NO: pExact, NE: pExact, SO: pExact, SE: pExact },
        t, u, vSN: exact.vSN, vWE: exact.vWE, latN, latS, lonW, lonE
      };
    }

    // Distancias Vincenty solo a los nodos que existen
    const qCoord = new EllipsoidalCoordinate(lat, lon);
    const dNO = pNO ? calculateInverse(qCoord, new EllipsoidalCoordinate(latN, lonW))[0] : null;
    const dNE = pNE ? calculateInverse(qCoord, new EllipsoidalCoordinate(latN, lonE))[0] : null;
    const dSO = pSO ? calculateInverse(qCoord, new EllipsoidalCoordinate(latS, lonW))[0] : null;
    const dSE = pSE ? calculateInverse(qCoord, new EllipsoidalCoordinate(latS, lonE))[0] : null;

    // IDW solo con nodos disponibles — esquinas sin datos se excluyen de numerador y denominador
    let numSN = 0, numWE = 0, denomIDW = 0;
    if (pNO && dNO && !isNaN(dNO)) { numSN += pNO.vSN/dNO; numWE += pNO.vWE/dNO; denomIDW += 1/dNO; }
    if (pNE && dNE && !isNaN(dNE)) { numSN += pNE.vSN/dNE; numWE += pNE.vWE/dNE; denomIDW += 1/dNE; }
    if (pSO && dSO && !isNaN(dSO)) { numSN += pSO.vSN/dSO; numWE += pSO.vWE/dSO; denomIDW += 1/dSO; }
    if (pSE && dSE && !isNaN(dSE)) { numSN += pSE.vSN/dSE; numWE += pSE.vWE/dSE; denomIDW += 1/dSE; }

    if (denomIDW === 0) return null;

    const vSN = numSN / denomIDW;
    const vWE = numWE / denomIDW;

    const vel = new Velocities();
    vel.setVelocitySN(vSN);
    vel.setVelocityWE(vWE);

    // Para nodos faltantes distance=null → el diagrama los marca como no disponibles
    const cuadrantes = {
      NO: pNO && dNO ? { lat: latN, lon: lonW, vSN: pNO.vSN, vWE: pNO.vWE, distance: dNO, peso: (100/(dNO*denomIDW)).toFixed(2) } : null,
      NE: pNE && dNE ? { lat: latN, lon: lonE, vSN: pNE.vSN, vWE: pNE.vWE, distance: dNE, peso: (100/(dNE*denomIDW)).toFixed(2) } : null,
      SO: pSO && dSO ? { lat: latS, lon: lonW, vSN: pSO.vSN, vWE: pSO.vWE, distance: dSO, peso: (100/(dSO*denomIDW)).toFixed(2) } : null,
      SE: pSE && dSE ? { lat: latS, lon: lonE, vSN: pSE.vSN, vWE: pSE.vWE, distance: dSE, peso: (100/(dSE*denomIDW)).toFixed(2) } : null,
    };

    return {
      velocities: calculateXYZ(vel, new EllipsoidalCoordinate(lat, lon)),
      cuadrantes,
      t, u, vSN, vWE, latN, latS, lonW, lonE
    };

  } catch (error) {
    console.error("Error al cargar las velocidades:", error);
    return null;
  }
}

/** Puebla el SVG de nodos y la tabla de desarrollo del cálculo. */
function mostrarDiagrama(params) {
  const diag = document.getElementById('vi-grid-diagram');
  const calc = document.getElementById('vi-calc-detail');
  if (diag) diag.innerHTML = buildVelSVG(params);
  if (calc) calc.innerHTML = buildVelCalcHTML(params);
}

/** Diagrama SVG — misma estructura visual que ondulación geoidal, adaptado a velocidades. */
function buildVelSVG({ latN, latS, lonW, lonE, NO, NE, SO, SE, t, u, vSN, vWE }) {
  const bx = 95, by = 58, bw = 155, bh = 108;
  const qx = bx + u * bw;
  const qy = by + t * bh;
  const q  = (v) => v.toFixed(1);

  const fLat = (d) => {
    const a = Math.abs(d), g = Math.floor(a), m = Math.floor((a - g) * 60);
    return `${g}°${String(m).padStart(2,'0')}'${d >= 0 ? 'N' : 'S'}`;
  };
  const fLon = (d) => {
    const a = Math.abs(d), g = Math.floor(a), m = Math.floor((a - g) * 60);
    return `${g}°${String(m).padStart(2,'0')}'${d >= 0 ? 'E' : 'W'}`;
  };

  const safe = (p) => p || { vSN: 0, vWE: 0 };

  return `<svg viewBox="0 0 330 250" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;">
<defs><style>
.qring{animation:qp 1.7s ease-out infinite;}
@keyframes qp{0%{r:7;opacity:.85}100%{r:22;opacity:0}}
</style></defs>

<rect x="${bx}" y="${by}" width="${bw}" height="${bh}"
      style="fill:var(--result-accent);fill-opacity:.05;stroke:var(--result-value-border);stroke-width:1.5;" rx="3"/>

<line x1="${q(qx)}" y1="${by}" x2="${q(qx)}" y2="${by+bh}"
      style="stroke:var(--result-accent);stroke-opacity:.45;stroke-width:.7;" stroke-dasharray="4,3"/>
<line x1="${bx}" y1="${q(qy)}" x2="${bx+bw}" y2="${q(qy)}"
      style="stroke:var(--result-accent);stroke-opacity:.45;stroke-width:.7;" stroke-dasharray="4,3"/>

<line x1="${bx}" y1="${by+bh+9}" x2="${q(qx)}" y2="${by+bh+9}"
      style="stroke:var(--result-accent);stroke-opacity:.55;stroke-width:.8;"/>
<text x="${q((bx+qx)/2)}" y="${by+bh+21}"
      style="font-size:8px;fill:var(--result-accent);font-family:monospace;" text-anchor="middle">u = ${formatoNumero(u, 4)}</text>

<line x1="${bx-11}" y1="${by}" x2="${bx-11}" y2="${q(qy)}"
      style="stroke:var(--result-accent);stroke-opacity:.55;stroke-width:.8;"/>
<text x="${bx-28}" y="${q((by+qy)/2)}"
      style="font-size:8px;fill:var(--result-accent);font-family:monospace;" text-anchor="middle"
      transform="rotate(-90,${bx-28},${q((by+qy)/2)})">t = ${formatoNumero(t, 4)}</text>

<circle cx="${bx}"    cy="${by}"    r="7" style="fill:var(--result-accent);fill-opacity:.65;stroke:var(--result-value-border);stroke-width:1.5;"/>
<circle cx="${bx+bw}" cy="${by}"    r="7" style="fill:var(--result-accent);fill-opacity:.65;stroke:var(--result-value-border);stroke-width:1.5;"/>
<circle cx="${bx}"    cy="${by+bh}" r="7" style="fill:var(--result-accent);fill-opacity:.65;stroke:var(--result-value-border);stroke-width:1.5;"/>
<circle cx="${bx+bw}" cy="${by+bh}" r="7" style="fill:var(--result-accent);fill-opacity:.65;stroke:var(--result-value-border);stroke-width:1.5;"/>

<text x="${bx-2}"    y="${by-13}" style="font-size:7.5px;font-weight:700;fill:var(--text-muted);" text-anchor="end">N-O</text>
<text x="${bx+bw+2}" y="${by-13}" style="font-size:7.5px;font-weight:700;fill:var(--text-muted);" text-anchor="start">N-E</text>
<text x="${bx-2}"    y="${by+bh+15}" style="font-size:7.5px;font-weight:700;fill:var(--text-muted);" text-anchor="end">S-O</text>
<text x="${bx+bw+2}" y="${by+bh+15}" style="font-size:7.5px;font-weight:700;fill:var(--text-muted);" text-anchor="start">S-E</text>

<text x="${bx+10}"    y="${by+20}"   style="font-size:8.5px;font-family:monospace;font-weight:700;fill:#60a5fa;">${formatoNumero(safe(NO).vSN, 6)}</text>
<text x="${bx+10}"    y="${by+30}"   style="font-size:8px;font-family:monospace;fill:#4ade80;">${formatoNumero(safe(NO).vWE, 6)}</text>
<text x="${bx+bw-10}" y="${by+20}"   style="font-size:8.5px;font-family:monospace;font-weight:700;fill:#60a5fa;" text-anchor="end">${formatoNumero(safe(NE).vSN, 6)}</text>
<text x="${bx+bw-10}" y="${by+30}"   style="font-size:8px;font-family:monospace;fill:#4ade80;" text-anchor="end">${formatoNumero(safe(NE).vWE, 6)}</text>
<text x="${bx+10}"    y="${by+bh-13}" style="font-size:8.5px;font-family:monospace;font-weight:700;fill:#60a5fa;">${formatoNumero(safe(SO).vSN, 6)}</text>
<text x="${bx+10}"    y="${by+bh-3}" style="font-size:8px;font-family:monospace;fill:#4ade80;">${formatoNumero(safe(SO).vWE, 6)}</text>
<text x="${bx+bw-10}" y="${by+bh-13}" style="font-size:8.5px;font-family:monospace;font-weight:700;fill:#60a5fa;" text-anchor="end">${formatoNumero(safe(SE).vSN, 6)}</text>
<text x="${bx+bw-10}" y="${by+bh-3}" style="font-size:8px;font-family:monospace;fill:#4ade80;" text-anchor="end">${formatoNumero(safe(SE).vWE, 6)}</text>

<text x="${bx+bw/2}" y="${by-18}" style="font-size:8px;fill:var(--text-muted);" text-anchor="middle">${fLat(latN)}</text>
<text x="${bx+bw/2}" y="${by+bh+39}" style="font-size:8px;fill:var(--text-muted);" text-anchor="middle">${fLat(latS)}</text>
<text x="${bx-50}"   y="${by+bh/2}" style="font-size:8px;fill:var(--text-muted);" text-anchor="middle"
      transform="rotate(-90,${bx-50},${by+bh/2})">${fLon(lonW)}</text>
<text x="${bx+bw+50}" y="${by+bh/2}" style="font-size:8px;fill:var(--text-muted);" text-anchor="middle"
      transform="rotate(-90,${bx+bw+50},${by+bh/2})">${fLon(lonE)}</text>

<circle cx="8"  cy="237" r="4" style="fill:#60a5fa;fill-opacity:.85;"/>
<text x="15" y="241" style="font-size:7.5px;fill:#60a5fa;font-family:monospace;">V_NS (m/a)</text>
<circle cx="85" cy="237" r="4" style="fill:#4ade80;fill-opacity:.85;"/>
<text x="92" y="241" style="font-size:7.5px;fill:#4ade80;font-family:monospace;">V_EO (m/a)</text>

<circle cx="${q(qx)}" cy="${q(qy)}" r="8" class="qring"
        style="fill:none;stroke:var(--result-accent);stroke-width:1.5;"/>
<circle cx="${q(qx)}" cy="${q(qy)}" r="5"
        style="fill:#fff;stroke:var(--result-accent);stroke-width:2.5;"/>
<text x="${q(qx)}" y="${q(qy-13)}"
      style="font-size:8.5px;font-family:monospace;font-weight:800;fill:#60a5fa;" text-anchor="middle">NS=${formatoNumero(vSN, 6)}</text>
<text x="${q(qx)}" y="${q(qy-4)}"
      style="font-size:8px;font-family:monospace;font-weight:800;fill:#4ade80;" text-anchor="middle">EO=${formatoNumero(vWE, 6)}</text>
</svg>`;
}

/** Tabla de desarrollo del cálculo IDW para las dos componentes. */
function buildVelCalcHTML({ NO, NE, SO, SE, vSN, vWE }) {
  const r   = (v, d) => formatoNumero(v || 0, d);
  const rd  = (d) => (d == null || !isFinite(d)) ? '—' : formatoNumero(d, 3);  // distancia o "—" si falta nodo
  // Nodo faltante → distance=Infinity → 1/Inf=0 → excluido del IDW en el display
  const s   = (p) => p || { vSN: 0, vWE: 0, distance: Infinity };
  const no = s(NO), ne = s(NE), so = s(SO), se = s(SE);
  const d1 = no.distance, d2 = ne.distance, d3 = so.distance, d4 = se.distance;
  if ([d1, d2, d3, d4].some((d) => d === 0)) {
    return `<table class="vi-var-table">
${fila('Nodo exacto','El punto coincide con un nodo de la grilla','Valor tomado directamente')}
${fila('V<sub>NS</sub>','Velocidad Norte-Sur', r(vSN,6)+' m/a','vi-td-ns')}
${fila('V<sub>EO</sub>','Velocidad Este-Oeste', r(vWE,6)+' m/a','vi-td-eo')}
</table>
<div class="vi-formula-block">
<div class="vi-formula-line">No se aplica ponderación IDW porque la distancia al nodo es 0.</div>
</div>`;
  }
  const denom = 1/d1 + 1/d2 + 1/d3 + 1/d4;
  const numSN = no.vSN/d1 + ne.vSN/d2 + so.vSN/d3 + se.vSN/d4;
  const numWE = no.vWE/d1 + ne.vWE/d2 + so.vWE/d3 + se.vWE/d4;
  const fila = (lbl, desc, val, cls) => `<tr><td>${lbl}</td><td>${desc}</td><td${cls ? ` class="${cls}"` : ''}>${val}</td></tr>`;
  return `<table class="vi-var-table">
${fila('D<sub>1</sub>','Dist. geodésica al NW', rd(d1) + (NO ? ' m' : ' (sin datos)'))}
${fila('D<sub>2</sub>','Dist. geodésica al NE', rd(d2) + (NE ? ' m' : ' (sin datos)'))}
${fila('D<sub>3</sub>','Dist. geodésica al SW', rd(d3) + (SO ? ' m' : ' (sin datos)'))}
${fila('D<sub>4</sub>','Dist. geodésica al SE', rd(d4) + (SE ? ' m' : ' (sin datos)'))}
${NO ? fila('V<sub>NS</sub><sup>NW</sup>','V. N-S Nor-Oeste', r(no.vSN,4)+' m/a','vi-td-ns') : ''}
${NE ? fila('V<sub>NS</sub><sup>NE</sup>','V. N-S Nor-Este',  r(ne.vSN,4)+' m/a','vi-td-ns') : ''}
${SO ? fila('V<sub>NS</sub><sup>SW</sup>','V. N-S Sur-Oeste', r(so.vSN,4)+' m/a','vi-td-ns') : ''}
${SE ? fila('V<sub>NS</sub><sup>SE</sup>','V. N-S Sur-Este',  r(se.vSN,4)+' m/a','vi-td-ns') : ''}
${NO ? fila('V<sub>EO</sub><sup>NW</sup>','V. E-O Nor-Oeste', r(no.vWE,4)+' m/a','vi-td-eo') : ''}
${NE ? fila('V<sub>EO</sub><sup>NE</sup>','V. E-O Nor-Este',  r(ne.vWE,4)+' m/a','vi-td-eo') : ''}
${SO ? fila('V<sub>EO</sub><sup>SW</sup>','V. E-O Sur-Oeste', r(so.vWE,4)+' m/a','vi-td-eo') : ''}
${SE ? fila('V<sub>EO</sub><sup>SE</sup>','V. E-O Sur-Este',  r(se.vWE,4)+' m/a','vi-td-eo') : ''}
</table>
<div class="vi-formula-block">
<div class="vi-formula-line">IDW: V = Σ(Vᵢ/Dᵢ) / Σ(1/Dᵢ) — esquinas sin datos excluidas</div>
<div class="vi-formula-subtitle vi-td-ns" style="margin-top:4px;">Norte-Sur:</div>
<div class="vi-formula-line">Num = ${r(numSN,8)}&nbsp;&nbsp;Den = ${r(denom,8)}</div>
<div class="vi-formula-result vi-td-ns">V<sub>NS</sub> = ${r(vSN,6)} m/a</div>
<div class="vi-formula-subtitle vi-td-eo" style="margin-top:6px;">Este-Oeste:</div>
<div class="vi-formula-line">Num = ${r(numWE,8)}&nbsp;&nbsp;Den = ${r(denom,8)}</div>
<div class="vi-formula-result vi-td-eo">V<sub>EO</sub> = ${r(vWE,6)} m/a</div>
</div>`;
}

// ===================================================================
//   FUNCIONES AUXILIARES DE CÁLCULO GEODÉSICO
// ===================================================================

function geocentricToEllipsoidal(x, y, z) {
  const a   = 6378137.0;
  const f   = 1 / 298.257223563;
  const b   = a * (1 - f);
  const e2  = 2 * f - f ** 2;
  const ep2 = (a * a - b * b) / (b * b);
  const p     = Math.sqrt(x * x + y * y);
  const theta = Math.atan2(z * a, p * b);
  const lon   = Math.atan2(y, x);
  const lat   = Math.atan2(
    z + ep2 * b * Math.sin(theta) ** 3,
    p - e2 * a * Math.cos(theta) ** 3
  );
  const N = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
  return {
    latitude:  lat * (180 / Math.PI),
    longitude: lon * (180 / Math.PI),
    height:    p / Math.cos(lat) - N
  };
}

function calculateXYZ(vel, coordinate) {
  const sn = vel.getVelocitySN();
  const we = vel.getVelocityWE();
  const phi = coordinate.latitude * Math.PI / 180;
  const oneSecond = 1 / 3600;
  const d = calculateInverse(
    coordinate,
    new EllipsoidalCoordinate(coordinate.latitude, coordinate.longitude + oneSecond, 0)
  )[0];

  if (!Number.isFinite(d) || d === 0 || Math.abs(Math.cos(phi)) < 1e-15) {
    vel.setVelocityX(NaN);
    vel.setVelocityY(NaN);
    vel.setVelocityZ(NaN);
    return vel;
  }

  const deltaLat = sn / (3600 * d);
  const deltaLon = we / (3600 * d * Math.cos(phi));
  const p = cartesian3DConversion(new EllipsoidalCoordinate(coordinate.latitude, coordinate.longitude, 0));
  const p3 = cartesian3DConversion(new EllipsoidalCoordinate(
    coordinate.latitude + deltaLat,
    coordinate.longitude + deltaLon,
    0
  ));

  vel.setVelocityX(p3.X - p.X);
  vel.setVelocityY(p3.Y - p.Y);
  vel.setVelocityZ(p3.Z - p.Z);
  return vel;
}

function calculateInverse(coordinate1, coordinate2) {
  if (
    isNaN(coordinate1.latitude) || isNaN(coordinate1.longitude) ||
    isNaN(coordinate2.latitude) || isNaN(coordinate2.longitude)
  ) return [NaN, 0, 0];

  const a = 6378137.0;
  const f = 1 / 298.257223563;
  const b = a * (1 - f);

  const lat1 = coordinate1.latitude  * (Math.PI / 180);
  const lon1 = coordinate1.longitude * (Math.PI / 180);
  const lat2 = coordinate2.latitude  * (Math.PI / 180);
  const lon2 = coordinate2.longitude * (Math.PI / 180);

  const U1 = Math.atan((1 - f) * Math.tan(lat1));
  const U2 = Math.atan((1 - f) * Math.tan(lat2));
  const L  = lon2 - lon1;
  let lambda = L;
  let iterLimit = 100;
  let sinSigma, cosSigma, sigma, sinAlpha, cos2SigmaM, cosSqAlpha, lambdaP, cosLambda, sinLambda;

  do {
    sinLambda = Math.sin(lambda);
    cosLambda = Math.cos(lambda);
    sinSigma  = Math.sqrt(
      (Math.cos(U2) * sinLambda) ** 2 +
      (Math.cos(U1) * Math.sin(U2) - Math.sin(U1) * Math.cos(U2) * cosLambda) ** 2
    );
    if (sinSigma === 0) return [0, 0, 0];
    cosSigma   = Math.sin(U1) * Math.sin(U2) + Math.cos(U1) * Math.cos(U2) * cosLambda;
    sigma      = Math.atan2(sinSigma, cosSigma);
    sinAlpha   = Math.cos(U1) * Math.cos(U2) * sinLambda / sinSigma;
    cosSqAlpha = 1 - sinAlpha ** 2;
    cos2SigmaM = cosSigma - 2 * Math.sin(U1) * Math.sin(U2) / cosSqAlpha;
    if (isNaN(cos2SigmaM)) cos2SigmaM = 0;
    const C = f / 16 * cosSqAlpha * (4 + f * (4 - 3 * cosSqAlpha));
    lambdaP  = lambda;
    lambda   = L + (1 - C) * f * sinAlpha *
      (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM ** 2)));
  } while (Math.abs(lambda - lambdaP) > 1e-12 && --iterLimit > 0);

  if (iterLimit === 0) return [NaN, 0, 0];

  const uSq = cosSqAlpha * (a ** 2 - b ** 2) / (b ** 2);
  const Ac  = 1 + uSq / 16384 * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const Bc  = uSq / 1024 * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const deltaSigma = Bc * sinSigma * (
    cos2SigmaM + Bc / 4 * (
      cosSigma * (-1 + 2 * cos2SigmaM ** 2) -
      Bc / 6 * cos2SigmaM * (-3 + 4 * sinSigma ** 2) * (-3 + 4 * cos2SigmaM ** 2)
    )
  );
  return [b * Ac * (sigma - deltaSigma), 0, 0];
}

function cartesian3DConversion(coordinate) {
  const phi    = coordinate.latitude  * (Math.PI / 180);
  const lambda = coordinate.longitude * (Math.PI / 180);
  const h      = coordinate.ellipsoidalHeight || 0.0;
  const a  = 6378137.0;
  const f  = 1 / 298.257223563;
  const e2 = 2 * f - f ** 2;
  const N  = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  return {
    X: (N + h) * Math.cos(phi) * Math.cos(lambda),
    Y: (N + h) * Math.cos(phi) * Math.sin(lambda),
    Z: ((1 - e2) * N + h) * Math.sin(phi)
  };
}

// ===================================================================
//   EVENTO PESTAÑAS — carga dinámica para Plana Cartesiana
// ===================================================================

document.getElementById('myTab').addEventListener("click", async function () {
  const nav_a = document.querySelector("#myTab .nav-link.active").id;
  if (nav_a === 'origen-usuario-tab') {
    cargarSelectOrigenesUsuario('origenes-cartesianos-usuario', 'MAGNA-SIRGAS');
    return;
  }
  if (nav_a !== 'plana-cartesiana-tab') return;
  actualizarModoOrigenPlana();

  const con       = new conexion();
  const sist_refe = 'MAGNA-SIRGAS';

  try {
    await con.open();
    const q_dep   = "select DISTINCT d.id, d.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where sr.nombre = ? order by d.nombre asc";
    const res_dep = await con.getAll(q_dep, [sist_refe]);
    const sel_dep = document.getElementById('departamento');
    sel_dep.innerHTML = '<option value="defecto">Seleccione Departamento</option>';
    res_dep.forEach(i => {
      const opt = document.createElement('option');
      opt.value = i.id; opt.textContent = i.nombre;
      sel_dep.appendChild(opt);
    });

    document.getElementById('departamento').addEventListener("change", async function () {
      try {
        await con.open();
        const id_dep  = document.getElementById('departamento').value;
        const q_mun   = "select DISTINCT m.id, m.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where m.fk_departamento = ? and sr.nombre = ? order by m.nombre asc";
        const res_mun = await con.getAll(q_mun, [id_dep.toString(), sist_refe]);
        const sel_mun = document.getElementById('municipio');
        sel_mun.innerHTML = '<option value="defecto">Seleccione Municipio</option>';
        res_mun.forEach(i => {
          const opt = document.createElement('option');
          opt.value = i.id; opt.textContent = i.nombre;
          sel_mun.appendChild(opt);
        });
      } catch (e) { console.error("Error municipios:", e); }
      finally { await con.close(); }
    });

    document.getElementById('municipio').addEventListener("change", async function () {
      try {
        await con.open();
        const id_mun   = document.getElementById('municipio').value;
        const q_orig   = "select o.id, d.nombre as departamento, m.nombre as municipio, c.nombre as corregimiento, " + ETIQUETA_ORIGEN_SQL + " as detalle, o.descripcion as descripcion, s.nombre as sistema_referencia from departamento d inner join municipio m on d.id = m.fk_departamento inner join origen_cartografico o on m.id = o.fk_municipio LEFT join corregimiento c on c.id = o.fk_corregimiento inner join sistema_referencia s on s.id = o.fk_sistema where m.id = ? and s.nombre = ?";
        const res_orig = await con.getAll(q_orig, [id_mun, sist_refe]);
        const sel_orig = document.getElementById('origenes-cartesianos');
        sel_orig.innerHTML = '<option value="defecto">Seleccione año, municipio y/o corregimiento</option>';
        res_orig.forEach(i => {
          const opt = document.createElement('option');
          opt.value = i.id; opt.textContent = i.detalle;
          sel_orig.appendChild(opt);
        });
      } catch (e) { console.error("Error orígenes:", e); }
      finally { await con.close(); }
    });
  } catch (e) {
    console.error("Error departamentos:", e);
  } finally {
    await con.close();
  }
});
