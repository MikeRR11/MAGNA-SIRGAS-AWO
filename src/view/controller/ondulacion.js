const { ETIQUETA_ORIGEN_SQL } = require('../db/etiqueta_origen.js');
const coord_planas_cartesianas = require("../class/coord_planas_cartesianas.js");
const coord_planas = require("../class/coord_planas.js");
const coord_curvilineas = require("../class/coord_curvilineas.js");
const coord_geocentricas = require("../class/coord_geocentricas.js");
const conexion = require('../db/conexion.js');
const { formatoNumero } = require('../class/formato.js');
const { parseNumeroFlexible } = require('./controller/numero_utils.js');
const { cargarSelectOrigenesUsuario } = require('./controller/origen_cartesiano_ui.js');
//importación de modulos matemáticos
const { planas_cartesianas_a_curvilineas, geocentricas_a_curvilineas, curvilineas_a_geocentricas, planas_a_curvilineas, curvilineas_a_planas, curvilineas_a_planas_cartesianas } = require('../controller/conversion_coordenadas.js');
const { origen_nacional, gauss_kruger, origen_UTM, origen_UTM_planas_a_curvilienas } = require('../controller/origen.js');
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

document.getElementById('coordenadas-decimales').addEventListener('change', function () {
    const isChecked = this.checked;
    toggleCoordinateInput(isChecked);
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

function toggleCoordinateInput(isDecimal) {
    const dmsFields = document.querySelectorAll('.dms-field');
    const decimalFields = document.querySelectorAll('.decimal-field');
    if (isDecimal) {
        dmsFields.forEach(field => field.style.display = 'none');
        decimalFields.forEach(field => field.style.display = 'block');
    } else {
        dmsFields.forEach(field => field.style.display = 'block');
        decimalFields.forEach(field => field.style.display = 'none');
    }
}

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
});

document.getElementById('calcular').addEventListener('click', async function (event) {
    event.preventDefault();
    console.log('dentro de funcion ', document.querySelector("#myTab .nav-link.active").id);

    var nav_a = document.querySelector("#myTab .nav-link.active").id;

    let lat, lon;
    if (nav_a == 'elipsoidaldecimal-tab') {
        // Leer coordenadas decimales directamente
        lat = parseNumeroFlexible(document.getElementById('latitud-decimal').value);
        lon = parseNumeroFlexible(document.getElementById('longitud-decimal').value);
    } else if (nav_a == 'elipsoidal-tab') {
        // Obtener valores de latitud y longitud en grados, minutos y segundos
        const latGrados = parseNumeroFlexible(document.getElementById('latitud-grados').value);
        const latMinutos = parseNumeroFlexible(document.getElementById('latitud-minutos').value);
        const latSegundos = parseNumeroFlexible(document.getElementById('latitud-segundos').value);
        const latHemisferio = document.getElementById('latitud-hemisferio').value;

        const lonGrados = parseNumeroFlexible(document.getElementById('longitud-grados').value);
        const lonMinutos = parseNumeroFlexible(document.getElementById('longitud-minutos').value);
        const lonSegundos = parseNumeroFlexible(document.getElementById('longitud-segundos').value);
        const lonHemisferio = document.getElementById('longitud-hemisferio').value;

        // Convertir a coordenadas decimales
        lat = latGrados + (latMinutos / 60) + (latSegundos / 3600);
        if (latHemisferio === 'S') {
            lat = -lat;
        }

        lon = lonGrados + (lonMinutos / 60) + (lonSegundos / 3600);
        if (lonHemisferio === 'W') {
            lon = -lon;
        }
    } else if (nav_a == 'origen-nacional-tab') {
        var norte_on = parseNumeroFlexible(document.getElementById('norte').value);
        var este_on = parseNumeroFlexible(document.getElementById('este').value);
        var cp_on = new coord_planas(norte_on, este_on, 0);
        let on = await origen_nacional('MAGNA-SIRGAS');
        if (!on) throw new Error('No se pudo cargar el origen nacional MAGNA-SIRGAS.');
        var ccr = await planas_a_curvilineas(cp_on, on, 'MAGNA-SIRGAS');
        var cc = new coord_curvilineas(ccr.phi, ccr.lambda, 0);


        lat = cc.phi;
        lon = cc.lambda;



    } else if (nav_a == 'geocentrica-tab') {

        var x = parseNumeroFlexible(document.getElementById('x').value);
        var y = parseNumeroFlexible(document.getElementById('y').value);
        var z = parseNumeroFlexible(document.getElementById('z').value);

        var cg = new coord_geocentricas(x, y, z);

        var cgr = await geocentricas_a_curvilineas(cg, 'MAGNA-SIRGAS')
        var cc = new coord_curvilineas(cgr.phi, cgr.lambda, cgr.h);

        lat = cc.phi;
        lon = cc.lambda;


    } else if (nav_a == 'plana-cartesiana-tab') {
        var npc = parseNumeroFlexible(document.getElementById('norte-pc').value);
        var epc = parseNumeroFlexible(document.getElementById('este-pc').value);

        var usaOrigenUsuario = getModoOrigenPlana() === 'usuario';
        var origen_cartesiano = usaOrigenUsuario
            ? document.getElementById('origenes-cartesianos-usuario-plana').value
            : document.getElementById('origenes-cartesianos').value;

        if (!origen_cartesiano || origen_cartesiano == 'defecto') {
            alert(usaOrigenUsuario ? 'Debes escoger un origen creado por el usuario' : 'Debes escoger un origen IGAC');
        }

        else {
            var c_p = new coord_planas(npc, epc, 0);
            let c_cc_m = await planas_cartesianas_a_curvilineas(c_p, origen_cartesiano);

            var cc = new coord_curvilineas(c_cc_m.phi, c_cc_m.lambda, c_cc_m.h);

            lat = cc.phi;
            lon = cc.lambda;

        }

    } else if (nav_a == 'origen-usuario-tab') {
        var npc = parseNumeroFlexible(document.getElementById('norte-ou').value);
        var epc = parseNumeroFlexible(document.getElementById('este-ou').value);
        var origen_cartesiano = document.getElementById('origenes-cartesianos-usuario').value;

        if (!origen_cartesiano || origen_cartesiano == 'defecto') {
            alert('Debes escoger un origen creado por el usuario');
            return;
        }

        var c_p = new coord_planas(npc, epc, 0);
        let c_cc_m = await planas_cartesianas_a_curvilineas(c_p, origen_cartesiano);
        var cc = new coord_curvilineas(c_cc_m.phi, c_cc_m.lambda, c_cc_m.h);

        lat = cc.phi;
        lon = cc.lambda;

    } else if (nav_a == 'utm-tab') {
        var nutm = parseNumeroFlexible(document.getElementById('norte-utm').value);
        var eutm = parseNumeroFlexible(document.getElementById('este-utm').value);
        var huso = parseInt(document.getElementById('huso').value);
        var hemisferio = document.getElementById('hemisferio').value;

        var c_utm = new coord_planas(nutm, eutm, 0)
        var origen_utm = await origen_UTM_planas_a_curvilienas(huso, hemisferio);

        let cutm = await planas_a_curvilineas(c_utm, origen_utm, 'MAGNA-SIRGAS');
        var cc = new coord_curvilineas(cutm.phi, cutm.lambda, cutm.h);

        lat = cc.phi;
        lon = cc.lambda;

    } else if (nav_a == 'gauss-kruger-tab') {
        var ngk = parseNumeroFlexible(document.getElementById('norte-gk').value);
        var egk = parseNumeroFlexible(document.getElementById('este-gk').value);
        var origen_gauss_partida = document.getElementById('origen-gauss').value;

        var c_gk = new coord_planas(ngk, egk, 0);

        var o = await gauss_kruger(origen_gauss_partida, 'MAGNA-SIRGAS');

        let cgk = await planas_a_curvilineas(c_gk, o, 'MAGNA-SIRGAS');
        var cc = new coord_curvilineas(cgk.phi, cgk.lambda, cgk.h);

        lat = cc.phi;
        lon = cc.lambda;

    }

    // Validar coordenadas
    // El error va junto a los campos de la pestaña activa, no dentro del resultado.
    document.getElementById('ondulacion-geoidal').value = '';
    if (isNaN(lat) || isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        marcarCamposPartida();
        return;
    }

    ondulacion_geoidal(lat, lon)
        .then(({ resultado, t, u, NO, NE, SO, SE, latNorte, latSur, lonOeste, lonEste }) => {
            document.getElementById('ondulacion-geoidal').value = formatoNumero(resultado, 6);
            mostrarDiagrama({ lat, lon, latNorte, latSur, lonOeste, lonEste, NO, NE, SO, SE, t, u, resultado });
        })
        .catch((err) => {
            console.error('Error en el cálculo:', err);
            document.getElementById('ondulacion-geoidal').value = '';
            const fuera = /fuera|rango|grilla|nodo/i.test((err && err.message) || '');
            window.msNotify(fuera
                ? 'El punto (φ ' + formatoNumero(lat, 6) + '°, λ ' + formatoNumero(lon, 6) + '°) está fuera de la cobertura del modelo geoidal elegido. Revise las coordenadas.'
                : 'No se pudo calcular la ondulación: ' + ((err && err.message) || err), 'error', 8000);
        });
});

// Marca los campos vacíos o no numéricos de la pestaña de partida activa (ayuda común).
function marcarCamposPartida() {
    window.msMarcarCamposPanel();
}

document.getElementById('limpiar').addEventListener('click', function (event) {
    event.preventDefault();

    document
        .querySelectorAll('#ondulacionForm input')
        .forEach(input => { input.value = ''; });

    const resetSelect = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.value = value;
    };
    resetSelect('latitud-hemisferio', 'N');
    resetSelect('longitud-hemisferio', 'W');
    resetSelect('hemisferio', 'N');
    resetSelect('departamento', 'defecto');
    resetSelect('municipio', 'defecto');
    resetSelect('origenes-cartesianos', 'defecto');
    resetSelect('origen-gauss', 'Central');

    const field = document.getElementById('ondulacion-geoidal');
    if (field) field.value = '';

    const latHint = document.getElementById('hem-lat-decimal');
    const lonHint = document.getElementById('hem-lon-decimal');
    if (latHint) latHint.textContent = '—';
    if (lonHint) lonHint.textContent = '—';

    const diag = document.getElementById('oi-grid-diagram');
    const calc = document.getElementById('oi-calc-detail');
    const body = document.querySelector('.oi-result-body');
    if (diag) diag.innerHTML = '';
    if (calc) calc.innerHTML = '';
    if (body) body.classList.remove('has-result');
});

function ondulacion_geoidal(latitud, longitud) {
    return new Promise((resolve, reject) => {
        cabecero()
            .then((datos) => {
                if (latitud < datos.minLatitud || latitud > datos.maxLatitud) {
                    alert("Latitud fuera del rango permitido");
                    return reject("Latitud fuera del rango");
                }
                if (longitud < datos.minLongitud || longitud > datos.maxLongitud) {
                    alert("Longitud fuera del rango permitido");
                    return reject("Longitud fuera del rango");
                }

                const i = Math.floor((datos.maxLatitud - latitud) / datos.incrementoLat);
                const j = Math.floor((longitud - datos.minLongitud) / datos.incrementoLon);

                const latNorte = datos.maxLatitud - i * datos.incrementoLat;
                const latSur   = latNorte - datos.incrementoLat;
                const lonOeste = datos.minLongitud + j * datos.incrementoLon;
                const lonEste  = lonOeste + datos.incrementoLon;

                if (!datos.grilla[i] || !datos.grilla[i + 1]) {
                    alert("La grilla geoidal está incompleta o el punto está fuera de cobertura.");
                    return reject("Grilla incompleta para la fila " + i);
                }
                const NO = datos.grilla[i][j];
                const NE = datos.grilla[i][j + 1];
                const SO = datos.grilla[i + 1][j];
                const SE = datos.grilla[i + 1][j + 1];

                const t = (latNorte - latitud) / (latNorte - latSur);
                const u = (longitud - lonOeste) / (lonEste - lonOeste);
                const resultado = interpolacion_bilineal(
                    latitud, longitud,
                    latNorte, latSur, lonOeste, lonEste,
                    NO, NE, SO, SE
                );
                resolve({ resultado, t, u, NO, NE, SO, SE, latNorte, latSur, lonOeste, lonEste });
            })
            .catch(reject);
    });
}

function interpolacion_bilineal(lat, lon, latNorte, latSur, lonOeste, lonEste, NO, NE, SO, SE) {
    const t = (latNorte - lat) / (latNorte - latSur);
    const u = (lon - lonOeste) / (lonEste - lonOeste);
    return (1 - t) * (1 - u) * NO +
           (1 - t) * u * NE +
           t * (1 - u) * SO +
           t * u * SE;
}

function mostrarDiagrama(params) {
    const diag = document.getElementById('oi-grid-diagram');
    const calc = document.getElementById('oi-calc-detail');
    const body = document.querySelector('.oi-result-body');
    if (diag)  diag.innerHTML  = buildSVG(params);
    if (calc)  calc.innerHTML  = buildCalcHTML(params);
    if (body)  body.classList.add('has-result');
}

function buildSVG({ latNorte, latSur, lonOeste, lonEste, NO, NE, SO, SE, t, u, resultado }) {
    const bx = 82, by = 52, bw = 158, bh = 112;
    const qx = bx + u * bw;
    const qy = by + t * bh;
    const q  = (v) => v.toFixed(1);
    const labelX = Math.max(bx + 58, Math.min(bx + bw - 58, qx));
    const labelY = qy < by + 38 ? qy + 30 : qy - 22;

    const fLat = (d) => {
        const a = Math.abs(d), g = Math.floor(a), m = Math.floor((a - g) * 60);
        return `${g}°${String(m).padStart(2,'0')}'${d >= 0 ? 'N' : 'S'}`;
    };
    const fLon = (d) => {
        const a = Math.abs(d), g = Math.floor(a), m = Math.floor((a - g) * 60);
        return `${g}°${String(m).padStart(2,'0')}'${d >= 0 ? 'E' : 'W'}`;
    };

    const vals = [NO, NE, SO, SE];
    const minN = Math.min(...vals), maxN = Math.max(...vals);
    const op = (n) => (maxN === minN ? 0.7 : 0.42 + 0.48 * (n - minN) / (maxN - minN)).toFixed(2);

    return `<svg viewBox="0 0 322 238" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;">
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

<circle cx="${bx}"      cy="${by}"      r="8" style="fill:var(--result-accent);fill-opacity:${op(NO)};stroke:var(--result-value-border);stroke-width:1.5;"/>
<circle cx="${bx+bw}"   cy="${by}"      r="8" style="fill:var(--result-accent);fill-opacity:${op(NE)};stroke:var(--result-value-border);stroke-width:1.5;"/>
<circle cx="${bx}"      cy="${by+bh}"   r="8" style="fill:var(--result-accent);fill-opacity:${op(SO)};stroke:var(--result-value-border);stroke-width:1.5;"/>
<circle cx="${bx+bw}"   cy="${by+bh}"   r="8" style="fill:var(--result-accent);fill-opacity:${op(SE)};stroke:var(--result-value-border);stroke-width:1.5;"/>

<text x="${bx-2}"    y="${by-10}" style="font-size:8px;font-weight:700;fill:var(--text-muted);" text-anchor="end">N-O</text>
<text x="${bx+bw+2}" y="${by-10}" style="font-size:8px;font-weight:700;fill:var(--text-muted);" text-anchor="start">N-E</text>
<text x="${bx-2}"    y="${by+bh+13}" style="font-size:8px;font-weight:700;fill:var(--text-muted);" text-anchor="end">S-O</text>
<text x="${bx+bw+2}" y="${by+bh+13}" style="font-size:8px;font-weight:700;fill:var(--text-muted);" text-anchor="start">S-E</text>

<text x="${bx+bw/2}" y="${by-15}" style="font-size:8px;fill:var(--text-muted);" text-anchor="middle">${fLat(latNorte)}</text>
<text x="${bx+bw/2}" y="${by+bh+36}" style="font-size:8px;fill:var(--text-muted);" text-anchor="middle">${fLat(latSur)}</text>
<text x="${bx-42}"   y="${by+bh/2}" style="font-size:8px;fill:var(--text-muted);" text-anchor="middle"
      transform="rotate(-90,${bx-42},${by+bh/2})">${fLon(lonOeste)}</text>
<text x="${bx+bw+42}" y="${by+bh/2}" style="font-size:8px;fill:var(--text-muted);" text-anchor="middle"
      transform="rotate(-90,${bx+bw+42},${by+bh/2})">${fLon(lonEste)}</text>

<text x="${bx+13}"    y="${by+20}"     style="font-size:10px;font-family:monospace;font-weight:700;fill:var(--result-accent);">${formatoNumero(NO, 3)}</text>
<text x="${bx+bw-13}" y="${by+20}"     style="font-size:10px;font-family:monospace;font-weight:700;fill:var(--result-accent);" text-anchor="end">${formatoNumero(NE, 3)}</text>
<text x="${bx+13}"    y="${by+bh-9}"   style="font-size:10px;font-family:monospace;font-weight:700;fill:var(--result-accent);">${formatoNumero(SO, 3)}</text>
<text x="${bx+bw-13}" y="${by+bh-9}"   style="font-size:10px;font-family:monospace;font-weight:700;fill:var(--result-accent);" text-anchor="end">${formatoNumero(SE, 3)}</text>

<rect x="${q(labelX-57)}" y="${q(labelY-14)}" width="114" height="21" rx="5"
      style="fill:var(--result-badge-bg);stroke:var(--result-badge-border);stroke-opacity:.85;stroke-width:.8;"/>
<text x="${q(labelX)}" y="${q(labelY)}"
      style="font-size:8.5px;font-family:monospace;font-weight:800;fill:var(--result-badge-color);" text-anchor="middle">N = ${formatoNumero(resultado, 6)}</text>

<circle cx="${q(qx)}" cy="${q(qy)}" r="8" class="qring"
        style="fill:none;stroke:var(--result-accent);stroke-width:1.5;"/>
<circle cx="${q(qx)}" cy="${q(qy)}" r="5"
        style="fill:var(--result-point-fill);stroke:var(--result-accent);stroke-width:2.5;"/>
</svg>`;
}

function buildCalcHTML({ t, u, NO, NE, SO, SE, resultado }) {
    const r = (v, d) => formatoNumero(v, d);
    const rm = (v, d) => formatoNumero(v, d);
    const T1 = (1-t)*(1-u)*NO, T2 = (1-t)*u*NE;
    const T3 = t*(1-u)*SO,     T4 = t*u*SE;
    return `<table class="oi-var-table">
<tr><td>t</td><td>Fracción meridional (→ Sur)</td><td>${r(t,6)}</td></tr>
<tr><td>u</td><td>Fracción longitudinal (→ Este)</td><td>${r(u,6)}</td></tr>
<tr><td>N<sub>NO</sub></td><td>Ondulación Nor-Oeste</td><td>${rm(NO,3)}</td></tr>
<tr><td>N<sub>NE</sub></td><td>Ondulación Nor-Este</td><td>${rm(NE,3)}</td></tr>
<tr><td>N<sub>SO</sub></td><td>Ondulación Sur-Oeste</td><td>${rm(SO,3)}</td></tr>
<tr><td>N<sub>SE</sub></td><td>Ondulación Sur-Este</td><td>${rm(SE,3)}</td></tr>
</table>
<div class="oi-formula-block">
<div class="oi-formula-line">N = (1−t)(1−u)·N<sub>NO</sub> + (1−t)u·N<sub>NE</sub> + t(1−u)·N<sub>SO</sub> + tu·N<sub>SE</sub></div>
<div class="oi-formula-line">N = (${r(1-t,4)})(${r(1-u,4)})(${r(NO,3)}) + (${r(1-t,4)})(${r(u,4)})(${r(NE,3)})</div>
<div class="oi-formula-line">&nbsp;&nbsp;&nbsp;&nbsp;+ (${r(t,4)})(${r(1-u,4)})(${r(SO,3)}) + (${r(t,4)})(${r(u,4)})(${r(SE,3)})</div>
<div class="oi-formula-line">N = ${r(T1,6)} + ${r(T2,6)} + ${r(T3,6)} + ${r(T4,6)}</div>
<div class="oi-formula-result">N = ${rm(resultado,6)}</div>
</div>`;
}

// Grilla leída y analizada una sola vez por modelo (antes se releía el
// archivo completo en cada cálculo: ≈ 41 ms por punto con GEOCOL2004).
// Los valores interpolados no cambian.
const grillasOndulacion = new Map();
function cabecero() {
    var sel = document.getElementById('modelo-grilla');
    var archivo = (sel && sel.value === 'geocol2023')
        ? 'grids/Gravimetric_QGeoidCOL2023.txt'
        : 'grids/Geocol2004.txt';
    if (!grillasOndulacion.has(archivo)) {
        const promesa = leerGrillaOndulacion(archivo);
        promesa.catch(() => grillasOndulacion.delete(archivo));
        grillasOndulacion.set(archivo, promesa);
    }
    return grillasOndulacion.get(archivo);
}

function leerGrillaOndulacion(archivo) {
    return new Promise((resolve, reject) => {
        fetch(archivo)
            .then(response => {
                if (!response.ok) throw new Error(`Error al cargar el archivo: ${response.statusText}`);
                return response.text();
            })
            .then(texto => {
                const lineas = texto.trim().split(/\r?\n/).filter(l => l.trim() !== '');
                if (lineas.length < 2) { reject("El archivo de grilla no contiene datos suficientes."); return; }
                const header = lineas[0].trim().split(/\s+/).map(Number);
                if (header.length < 6) { reject("Datos de cabecera incompletos."); return; }
                const grilla = lineas.slice(1).map(l => l.trim().split(/\s+/).map(Number));
                resolve({
                    minLatitud:    header[0],
                    maxLatitud:    header[1],
                    minLongitud:   header[2],
                    maxLongitud:   header[3],
                    incrementoLat: header[4],
                    incrementoLon: header[5],
                    grilla
                });
            })
            .catch(reject);
    });
}


document.getElementById('myTab').addEventListener("click", async function () {
    var nav_a = document.querySelector("#myTab .nav-link.active").id;
    if (nav_a == 'origen-usuario-tab') {
        cargarSelectOrigenesUsuario('origenes-cartesianos-usuario', 'MAGNA-SIRGAS');
        return;
    }
    if (nav_a == 'plana-cartesiana-tab') {
        actualizarModoOrigenPlana();
        var con = new conexion();

        console.log('dentro de planas cartesianas')


        var sist_refe = 'MAGNA-SIRGAS';
        try {
            await con.open();

            //seleccionar a todos los departamentos
            var query_departamentos = "select DISTINCT d.id, d.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where sr.nombre = ? order by d.nombre asc";
            var result_departamento = await con.getAll(query_departamentos, [sist_refe]);



            var select_departamento_planas_destino = document.getElementById('departamento');
            select_departamento_planas_destino.innerHTML = '<option value="defecto" >Seleccione Departamento</option>';

            result_departamento.forEach(i => {

                var option_departamento = document.createElement('option');
                option_departamento.value = i.id,
                    option_departamento.textContent = i.nombre;


                select_departamento_planas_destino.appendChild(option_departamento);


            });



            //funcion para mostrar los municipios segun el departamento que se encuentre activo

            document.getElementById('departamento').addEventListener("change", async function () {
                //seleccionar a todos los departamentos

                try {
                    var sist_refe = 'MAGNA-SIRGAS';
                    await con.open();
                    var id_departamento = document.getElementById('departamento').value;
                    var query_municipios = "select DISTINCT  m.id, m.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where m.fk_departamento = ? and sr.nombre = ? order by m.nombre asc";
                    var parametros_municipio = [id_departamento.toString(), sist_refe]
                    var result_municipio = await con.getAll(query_municipios, parametros_municipio);

                    var select_municipios = document.getElementById('municipio');

                    select_municipios.innerHTML = '<option value="defecto">Seleccione Municipio</option>';


                    result_municipio.forEach(i => {

                        var option_municipio = document.createElement('option');
                        option_municipio.value = i.id,
                            option_municipio.textContent = i.nombre;


                        select_municipios.appendChild(option_municipio);
                    });



                    console.log(result_municipio)

                } catch (error) {
                    console.error("Ocurrió un error:", error);
                    return null;
                } finally {
                    await con.close();
                }





            });


            document.getElementById('municipio').addEventListener("change", async function () {

                try {
                    await con.open();
                    var select_municipio_detalle = document.getElementById('municipio').value;

                    //traer todos los datos del origen cartografico
                    var query_origen = "select o.id, d.nombre as departamento, m.nombre as municipio, c.nombre as corregimiento, " + ETIQUETA_ORIGEN_SQL + " as detalle , o.descripcion as descripcion, s.nombre as sistema_referencia  from departamento d inner join municipio m on d.id = m.fk_departamento  inner join origen_cartografico o on m.id = o.fk_municipio LEFT join  corregimiento c on c.id = o.fk_corregimiento  inner join sistema_referencia s on s.id = o.fk_sistema where m.id = ? and s.nombre = ? ";
                    var sist_refe = 'MAGNA-SIRGAS'



                    var parametros_detalle = [select_municipio_detalle, sist_refe]
                    var result_origen_detalle = await con.getAll(query_origen, parametros_detalle);

                    var detalle_select_origen = document.getElementById('origenes-cartesianos');
                    detalle_select_origen.innerHTML = '<option value="defecto">Seleccione año, municipio y/o corregimiento</option>';

                    result_origen_detalle.forEach(i => {

                        var option_detalle = document.createElement('option');
                        option_detalle.value = i.id,
                            option_detalle.textContent = i.detalle;


                        detalle_select_origen.appendChild(option_detalle);
                    });
                    console.log(result_origen_detalle)

                } catch (error) {
                    console.error("Ocurrió un error:", error);
                    return null;
                } finally {
                    await con.close();
                }
            })
        } catch (error) {
            console.error("Ocurrió un error:", error);
            return null;
        } finally {
            await con.close();
        }
    }
});
