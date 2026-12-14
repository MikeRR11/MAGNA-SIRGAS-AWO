const { formatoNumero } = require('../class/formato.js');
const { parseNumeroFlexible } = require('./controller/numero_utils.js');

// Modelo de 14 parámetros (Tabla 2 del artículo 7.0.1, src/nucleo/itrf.js): cualquier
// par de las 14 soluciones, vía ITRF2020, a la época de la coordenada.
const SOLUCIONES_ITRF = window.ITRF_TRANSFORMATIONS.SOLUCIONES;
const DESTINOS_POR_PARTIDA = Object.fromEntries(SOLUCIONES_ITRF.map(a => [a, SOLUCIONES_ITRF.filter(b => b !== a)]));
const LABELS_ITRF = Object.fromEntries(SOLUCIONES_ITRF.map(a => [a, a.replace('ITRF', 'ITRF ')]));

// Época de la coordenada (año decimal). Por defecto 2015,0 (fecha 01/01/2015), como la 7.0.1.
function epocaCoordenada() {
    const el = document.getElementById('itrfEpoca');
    const v = el ? parseNumeroFlexible(el.value) : NaN;
    return Number.isFinite(v) ? v : window.ITRF_TRANSFORMATIONS.EPOCA_REFERENCIA;
}

// ── Transformación vía ITRF2020 a la época de la coordenada ────
function applyTransformation(itrfStart, itrfEnd, X, Y, Z, epoca) {
    const P = window.ITRF_TRANSFORMATIONS;
    const m = P.transformar(itrfStart, itrfEnd, X, Y, Z, epoca === undefined ? epocaCoordenada() : epoca);
    if (!m) return null;
    const steps = m.pasos.map(p => ({
        label: p.etiqueta.replace(/ITRF(\d{4})/g, 'ITRF $1') + (p.sentido === 'inversa' ? ' (inversa)' : ''),
        params: p.parametros,
    }));
    return { result: m.resultado, steps, epoca: m.epoca };
}

// ── Construir HTML de la tabla de parámetros ──────────────────
function buildParamsHTML(steps) {
    let html = '';
    steps.forEach((step, idx) => {
        const p = step.params;
        const label = steps.length > 1
            ? `<span class="it-param-step">Paso ${idx + 1}</span> ${step.label}`
            : step.label;
        html += `<div class="it-param-path">${label}</div>`;
        html += `
        <table class="it-param-table">
          <thead><tr><th>Parámetro</th><th>Valor en la época</th><th>Tasa anual</th><th>Unidad</th></tr></thead>
          <tbody>
            ${[['T<sub>1</sub>', 't1', 'mm'], ['T<sub>2</sub>', 't2', 'mm'], ['T<sub>3</sub>', 't3', 'mm'], ['D', 'd', 'ppb'],
               ['R<sub>x</sub>', 'rx', 'mas'], ['R<sub>y</sub>', 'ry', 'mas'], ['R<sub>z</sub>', 'rz', 'mas']]
              .map(([n, k, u]) => `<tr><td>${n}</td><td>${formatoNumero(p[k] || 0, 4)}</td><td>${formatoNumero(p['d' + k] || 0, 2)}</td><td>${u}</td></tr>`).join('')}
          </tbody>
        </table>`;
        if (idx < steps.length - 1) html += '<hr class="it-hr" style="margin:8px 0;">';
    });
    html += `<div class="it-param-formula">
        <span>Helmert de 14 parámetros (Tabla 2, t₀ = 2015,0):</span>
        p(t) = p(t₀) + ṗ·(t − t₀); X₂ = X₁ + T + D·X₁ + R·X₁
    </div>`;
    return html;
}

// ── GRS80 — conversión geocéntrica → geográfica ───────────────
const _a = 6378137.0, _f = 1 / 298.257223563;

function xyzToLatLon(X, Y, Z) {
    const e2 = 2 * _f - _f * _f;
    const p   = Math.sqrt(X * X + Y * Y);
    const lon = Math.atan2(Y, X);
    let lat   = Math.atan2(Z, p * (1 - e2));
    for (let i = 0; i < 15; i++) {
        const sinLat = Math.sin(lat);
        const N      = _a / Math.sqrt(1 - e2 * sinLat * sinLat);
        const latNew = Math.atan2(Z + e2 * N * sinLat, p);
        if (Math.abs(latNew - lat) < 1e-12) break;
        lat = latNew;
    }
    return { lat: lat * 180 / Math.PI, lon: lon * 180 / Math.PI };
}

function contarDecimalesEntrada(valor) {
    let texto = String(valor ?? '').trim();
    if (!texto) return 4;

    texto = texto
        .replace(/\u00a0/g, ' ')
        .replace(/\s+/g, '')
        .replace(/[^\d.,+-]/g, '')
        .replace(/^[+-]/, '');

    const lastComma = texto.lastIndexOf(',');
    const lastDot = texto.lastIndexOf('.');
    const tieneComa = lastComma >= 0;
    const tienePunto = lastDot >= 0;

    if (tieneComa && !tienePunto && texto.split(',').length > 2) return 0;
    if (tienePunto && !tieneComa && texto.split('.').length > 2) return 0;

    const decimalIdx = Math.max(lastComma, lastDot);
    if (decimalIdx < 0) return 0;

    const decimal = texto.slice(decimalIdx + 1).replace(/[.,]/g, '');
    return Math.max(0, Math.min(decimal.length, 12));
}

function calcularVectorTransformacion(X, Y, Z, newX, newY, newZ) {
    const dX = newX - X;
    const dY = newY - Y;
    const dZ = newZ - Z;
    const posIn = xyzToLatLon(X, Y, Z);
    const phi = posIn.lat * Math.PI / 180;
    const lam = posIn.lon * Math.PI / 180;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    const sinLam = Math.sin(lam);
    const cosLam = Math.cos(lam);

    const dEste = -sinLam * dX + cosLam * dY;
    const dNorte = -sinPhi * cosLam * dX - sinPhi * sinLam * dY + cosPhi * dZ;
    const dArriba = cosPhi * cosLam * dX + cosPhi * sinLam * dY + sinPhi * dZ;
    const horizontal = Math.hypot(dEste, dNorte);
    const magnitud3D = Math.hypot(dX, dY, dZ);
    const azimut = horizontal > 1e-12
        ? (Math.atan2(dEste, dNorte) * 180 / Math.PI + 360) % 360
        : null;

    return { dX, dY, dZ, dEste, dNorte, dArriba, horizontal, magnitud3D, azimut };
}

function direccionCardinal(azimut) {
    if (azimut === null || !Number.isFinite(azimut)) return 'Indefinida';
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(azimut / 45) % 8];
}

function fmtDelta(valor, decimales) {
    const n = Number(valor);
    const signo = n > 0 ? '+' : '';
    return signo + formatoNumero(n, decimales);
}

function renderVectorTransformacion(vector, decimales, itrfStart, itrfEnd) {
    const panel = document.getElementById('it-vector-panel');
    if (!panel) return;

    const az = vector.azimut;
    const angle = Number.isFinite(az) ? az : 0;
    const rad = angle * Math.PI / 180;
    const x2 = 59 + Math.sin(rad) * 38;
    const y2 = 59 - Math.cos(rad) * 38;
    const azTexto = Number.isFinite(az)
        ? `${formatoNumero(az, 2)}° ${direccionCardinal(az)}`
        : 'Indefinido';

    panel.innerHTML = `
      <div class="it-vector-head">
        <span><i class="bi bi-compass me-1"></i>Vector de diferencia entre marcos</span>
        <span class="it-vector-badge">${LABELS_ITRF[itrfStart]} → ${LABELS_ITRF[itrfEnd]} · época ${require('../class/formato.js').conSeparador(require('../class/formato.js').formatoCopia(epocaCoordenada(), 4))}</span>
      </div>
      <div class="it-vector-body">
        <div class="it-vector-plot" aria-label="Visualización amplificada del vector horizontal">
          <svg viewBox="0 0 118 118" role="img">
            <defs>
              <marker id="it-vector-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3.5" orient="auto">
                <polygon points="0 0, 7 3.5, 0 7" fill="currentColor"></polygon>
              </marker>
            </defs>
            <circle cx="59" cy="59" r="48" fill="none" stroke="currentColor" stroke-opacity="0.16"></circle>
            <line x1="59" y1="14" x2="59" y2="104" stroke="currentColor" stroke-opacity="0.12"></line>
            <line x1="14" y1="59" x2="104" y2="59" stroke="currentColor" stroke-opacity="0.12"></line>
            <text x="59" y="10" text-anchor="middle" fill="currentColor" opacity="0.55" font-size="9">N</text>
            <text x="109" y="62" text-anchor="middle" fill="currentColor" opacity="0.55" font-size="9">E</text>
            <circle cx="59" cy="59" r="5" fill="currentColor" opacity="0.45"></circle>
            <line x1="59" y1="59" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"
              stroke="currentColor" stroke-width="4" stroke-linecap="round" marker-end="url(#it-vector-arrow)"></line>
          </svg>
        </div>
        <div class="it-vector-grid">
          <div class="it-vector-metric"><div class="it-vector-label">Magnitud 3D (m)</div><div class="it-vector-value">${formatoNumero(vector.magnitud3D, decimales)}</div></div>
          <div class="it-vector-metric"><div class="it-vector-label">Horizontal (m)</div><div class="it-vector-value">${formatoNumero(vector.horizontal, decimales)}</div></div>
          <div class="it-vector-metric"><div class="it-vector-label">Azimut</div><div class="it-vector-value">${azTexto}</div></div>
          <div class="it-vector-metric"><div class="it-vector-label">Arriba (m)</div><div class="it-vector-value">${fmtDelta(vector.dArriba, decimales)}</div></div>
          <div class="it-vector-metric"><div class="it-vector-label">Delta X (m)</div><div class="it-vector-value">${fmtDelta(vector.dX, decimales)}</div></div>
          <div class="it-vector-metric"><div class="it-vector-label">Delta Y (m)</div><div class="it-vector-value">${fmtDelta(vector.dY, decimales)}</div></div>
          <div class="it-vector-metric"><div class="it-vector-label">Delta Z (m)</div><div class="it-vector-value">${fmtDelta(vector.dZ, decimales)}</div></div>
          <div class="it-vector-metric"><div class="it-vector-label">Este / Norte (m)</div><div class="it-vector-value">${fmtDelta(vector.dEste, decimales)} / ${fmtDelta(vector.dNorte, decimales)}</div></div>
          <div class="it-vector-note">
            Visualización horizontal amplificada. Representa la diferencia matemática entre realizaciones ITRF; no corresponde a velocidad, cambio de época ni desplazamiento físico observado.
          </div>
        </div>
      </div>`;
    panel.style.display = 'block';
}

function clearVectorTransformacion() {
    const panel = document.getElementById('it-vector-panel');
    if (!panel) return;
    panel.innerHTML = '';
    panel.style.display = 'none';
}

// ── Mapa Leaflet ──────────────────────────────────────────────
let itrfMap = null, markerIn = null, markerOut = null;

function initMap() {
    itrfMap = L.map('itrf-map', { zoomControl: true }).setView([4.5, -74.0], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19
    }).addTo(itrfMap);
    if (window.agregarShapeColombia) window.agregarShapeColombia(itrfMap);
}

function makeIcon(color) {
    return L.divIcon({
        className: '',
        html: `<svg width="24" height="36" viewBox="0 0 24 36" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 0C5.37 0 0 5.37 0 12c0 9 12 24 12 24s12-15 12-24C24 5.37 18.63 0 12 0z"
            fill="${color}" stroke="rgba(0,0,0,0.4)" stroke-width="1"/>
          <circle cx="12" cy="12" r="5" fill="white" opacity="0.85"/>
        </svg>`,
        iconSize: [24, 36], iconAnchor: [12, 36], popupAnchor: [0, -36]
    });
}

function updateMap(latIn, lonIn, latOut, lonOut, labelIn, labelOut) {
    if (!itrfMap) return;
    if (markerIn)  { itrfMap.removeLayer(markerIn);  markerIn  = null; }
    if (markerOut) { itrfMap.removeLayer(markerOut); markerOut = null; }

    markerIn = L.marker([latIn, lonIn], { icon: makeIcon('#3b82f6') })
        .addTo(itrfMap)
        .bindPopup(`<b>Partida — ${labelIn}</b><br>φ: ${formatoNumero(latIn, 8)}°<br>λ: ${formatoNumero(lonIn, 8)}°`);

    markerOut = L.marker([latOut, lonOut], { icon: makeIcon('#22c55e') })
        .addTo(itrfMap)
        .bindPopup(`<b>Destino — ${labelOut}</b><br>φ: ${formatoNumero(latOut, 8)}°<br>λ: ${formatoNumero(lonOut, 8)}°`);

    itrfMap.setView([latIn, lonIn], 10);
    setTimeout(() => itrfMap.invalidateSize(), 50);
}

function clearMap() {
    if (!itrfMap) return;
    if (markerIn)  { itrfMap.removeLayer(markerIn);  markerIn  = null; }
    if (markerOut) { itrfMap.removeLayer(markerOut); markerOut = null; }
    itrfMap.setView([4.5, -74.0], 5);
}

// Fecha de las coordenadas → época GNSS decimal, como la 7.0.1 (365 o 366 días; 6 decimales).
function actualizarEpocaDesdeFecha() {
    const fecha = document.getElementById('itrfFecha'), epoca = document.getElementById('itrfEpoca');
    if (!fecha || !epoca) return;
    const t = window.ITRF_TRANSFORMATIONS.fechaAEpoca(fecha.value);
    if (Number.isFinite(t)) epoca.value = t.toFixed(6);
}
function vincularFechaEpoca() {
    const fecha = document.getElementById('itrfFecha');
    if (!fecha) return;
    fecha.addEventListener('change', actualizarEpocaDesdeFecha);
    fecha.addEventListener('input', actualizarEpocaDesdeFecha);
    actualizarEpocaDesdeFecha();
}

// ── Eventos UI ────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', function () {
    const itrfStart  = document.getElementById('itrfStart');
    const itrfEnd    = document.getElementById('itrfEnd');
    const processBtn = document.getElementById('processBtn');
    const limpiarBtn = document.getElementById('limpiarBtn');

    initMap();
    vincularFechaEpoca();

    itrfStart.addEventListener('change', function () {
        const destinos = DESTINOS_POR_PARTIDA[this.value] || [];
        itrfEnd.innerHTML = '';
        if (destinos.length === 0) {
            itrfEnd.innerHTML = '<option value="" disabled selected>Sin destinos disponibles</option>';
            itrfEnd.disabled = true;
        } else if (destinos.length === 1) {
            const opt = document.createElement('option');
            opt.value = destinos[0]; opt.textContent = LABELS_ITRF[destinos[0]]; opt.selected = true;
            itrfEnd.appendChild(opt);
            itrfEnd.disabled = false;
        } else {
            const ph = document.createElement('option');
            ph.value = ''; ph.disabled = true; ph.selected = true; ph.textContent = 'Seleccione…';
            itrfEnd.appendChild(ph);
            destinos.forEach(d => {
                const opt = document.createElement('option');
                opt.value = d; opt.textContent = LABELS_ITRF[d];
                itrfEnd.appendChild(opt);
            });
            itrfEnd.disabled = false;
        }
    });

    processBtn.addEventListener('click', processCoordinates);

    limpiarBtn.addEventListener('click', function () {
        ['coordX','coordY','coordZ','coordX_T','coordY_T','coordZ_T'].forEach(id => {
            document.getElementById(id).value = '';
        });
        itrfStart.selectedIndex = 0;
        itrfEnd.innerHTML = '<option value="" selected disabled>— primero seleccione partida —</option>';
        itrfEnd.disabled = true;
        document.getElementById('it-placeholder').style.display    = 'flex';
        document.getElementById('it-result-display').style.display = 'none';
        document.getElementById('card-params').style.display       = 'none';   // none es válido aquí
        document.getElementById('params-content').innerHTML         = '';
        clearVectorTransformacion();
        clearMap();
    });
});

function processCoordinates() {
    const coordXEl = document.getElementById('coordX');
    const coordYEl = document.getElementById('coordY');
    const coordZEl = document.getElementById('coordZ');
    const X = parseNumeroFlexible(coordXEl.value);
    const Y = parseNumeroFlexible(coordYEl.value);
    const Z = parseNumeroFlexible(coordZEl.value);
    const decX = contarDecimalesEntrada(coordXEl.value);
    const decY = contarDecimalesEntrada(coordYEl.value);
    const decZ = contarDecimalesEntrada(coordZEl.value);
    const itrfStart = document.getElementById('itrfStart').value;
    const itrfEnd   = document.getElementById('itrfEnd').value;

    // Errores junto a cada campo (window.msErrorCampo), no solo un aviso general.
    const panel = coordXEl.closest('form, .it-card, .card') || document;
    window.msLimpiarErrores(document);
    let errores = 0;
    [[coordXEl, X], [coordYEl, Y], [coordZEl, Z]].forEach(([el, v]) => {
        const t = String(el.value || '').trim();
        if (!t) { window.msErrorCampo(el, 'Falta este dato.'); errores++; }
        else if (isNaN(v)) { window.msErrorCampo(el, 'Escriba un número (metros).'); errores++; }
    });
    if (!errores) {
        const radioKm = Math.sqrt(X * X + Y * Y + Z * Z) / 1000;
        if (!(radioKm > 6340 && radioKm < 6400)) {
            window.msErrorCampo(coordXEl, 'X, Y, Z no corresponden a un punto sobre la Tierra: su distancia al centro es ' + Math.round(radioKm) + ' km y debe estar cerca de 6371 km. Revise las cifras (en metros).');
            errores++;
        }
    }
    [['itrfStart', itrfStart, 'Elija el ITRF de partida.'], ['itrfEnd', itrfEnd, 'Elija el ITRF de destino.']].forEach(([id, v, msg]) => {
        if (!v) { window.msErrorCampo(id, msg); errores++; }
    });
    const epocaEl = document.getElementById('itrfEpoca');
    const epocaV = epocaEl ? parseNumeroFlexible(epocaEl.value) : window.ITRF_TRANSFORMATIONS.EPOCA_REFERENCIA;
    if (epocaEl && !(epocaV >= 1980 && epocaV <= 2100)) {
        window.msErrorCampo(epocaEl, 'Época en años decimales, por ejemplo 2015.0 (entre 1980 y 2100).');
        errores++;
    }
    if (errores) {
        window.msEnfocarError(document);
        window.msNotify(errores > 1 ? 'Revise los ' + errores + ' campos marcados.' : 'Revise el campo marcado.', 'error', 4500);
        return;
    }

    const xform = applyTransformation(itrfStart, itrfEnd, X, Y, Z);
    if (!xform) {
        alert(`No existe transformación de ${itrfStart} a ${itrfEnd}.`);
        return;
    }

    const [newX, newY, newZ] = xform.result;

    // Resultados
    document.getElementById('coordX_T').value = formatoNumero(newX, decX);
    document.getElementById('coordY_T').value = formatoNumero(newY, decY);
    document.getElementById('coordZ_T').value = formatoNumero(newZ, decZ);
    document.getElementById('it-placeholder').style.display    = 'none';
    document.getElementById('it-result-display').style.display = 'block';

    const decVector = Math.max(4, Math.min(Math.max(decX, decY, decZ), 8));
    renderVectorTransformacion(
        calcularVectorTransformacion(X, Y, Z, newX, newY, newZ),
        decVector,
        itrfStart,
        itrfEnd
    );

    // Parámetros — usar '' para dejar que el CSS (display:flex) tome control
    document.getElementById('params-content').innerHTML = buildParamsHTML(xform.steps);
    document.getElementById('card-params').style.display = '';   // ← FIX: no 'block'

    // Mapa
    try {
        const posIn  = xyzToLatLon(X,    Y,    Z);
        const posOut = xyzToLatLon(newX, newY, newZ);
        updateMap(posIn.lat, posIn.lon, posOut.lat, posOut.lon,
                  LABELS_ITRF[itrfStart], LABELS_ITRF[itrfEnd]);
    } catch (e) {
        console.warn('No se pudo actualizar el mapa:', e);
    }
}
