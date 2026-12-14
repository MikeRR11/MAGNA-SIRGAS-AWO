const { ETIQUETA_ORIGEN_SQL } = require('../db/etiqueta_origen.js');
const { formatoNumero, parseNumero, formatoCopia } = require('../class/formato.js');

// Calificador de hemisferio en vivo junto a cada campo decimal, detectado por el signo.
(function () {
    const latInput = document.getElementById('latitud-decimal');
    const lonInput = document.getElementById('longitud-decimal');
    const latHint = document.getElementById('hem-lat-decimal');
    const lonHint = document.getElementById('hem-lon-decimal');
    if (latInput && latHint) {
        latInput.addEventListener('input', () => {
            const v = parseNumero(latInput.value);
            latHint.textContent = isNaN(v) ? '—' : (v >= 0 ? 'AL NORTE DEL ECUADOR' : 'AL SUR DEL ECUADOR');
        });
    }
    if (lonInput && lonHint) {
        lonInput.addEventListener('input', () => {
            const v = parseNumero(lonInput.value);
            lonHint.textContent = isNaN(v) ? '—' : (v >= 0 ? 'AL ESTE DE GREENWICH' : 'AL OESTE DE GREENWICH');
        });
    }
})();

// Cálculo: núcleo puro en src/nucleo/epoca.js (sin DOM, probado en Node).
const {
    DECIMALES_RESULTADO_XYZ, DECIMALES_RESULTADO_H, parseFechaCalendario, elipsoidalToCartesian,
    cartesianToEllipsoidal, realizarCambioDeEpocaPorModelos: cambioDeEpocaNucleo,
} = require('../nucleo/epoca.js');

// La vista lee las grillas con fetch (rutas relativas a src/view).
async function leerGrillaVista(archivo) {
    const response = await fetch(archivo);
    if (!response.ok) throw new Error("No se pudo cargar el archivo de grilla.");
    return response.text();
}

// Modelo de velocidades elegido en pantalla ('' = automático, encadena según las fechas).
function modeloElegido() {
    try { const s = document.getElementById('modelo-velocidades'); return s ? s.value : ''; } catch (e) { return ''; }
}

function realizarCambioDeEpocaPorModelos(fechaInicio, fechaDestino, lat, lon, x0, y0, z0) {
    return cambioDeEpocaNucleo(fechaInicio, fechaDestino, lat, lon, x0, y0, z0, { registrar: addLog, leerGrilla: leerGrillaVista, modelo: modeloElegido() });
}

// Aviso (no bloquea) si el modelo elegido no cubre las fechas: se extrapola.
function avisarValidezModelo() {
    const nota = document.getElementById('modelo-velocidades-nota');
    if (!nota) return;
    const nombre = modeloElegido();
    const fi = parseFechaCalendario(document.getElementById('fechaRastreoPartida').value);
    const fd = parseFechaCalendario(document.getElementById('fechaReferenciaPartida').value);
    nota.classList.remove('ce-nota-aviso');
    if (!nombre) { nota.textContent = 'Cada tramo del intervalo usa el modelo vigente en esas fechas.'; return; }
    const m = require('../nucleo/epoca.js').modelosVelocidad.find(x => x.nombre === nombre);
    if (!m || isNaN(fi) || isNaN(fd)) { nota.textContent = ''; return; }
    const ini = fi < fd ? fi : fd, fin = fi < fd ? fd : fi;
    const fuera = (m.inicio && ini < m.inicio) || (m.fin && fin > m.fin);
    nota.textContent = fuera
        ? `Las fechas salen del periodo de validez de ${nombre}: sus velocidades se extrapolan. Para usar el modelo vigente en cada tramo, elija «Automático».`
        : `${nombre} se aplica a todo el intervalo.`;
    nota.classList.toggle('ce-nota-aviso', !!fuera);
}

function addLog(message, type = 'info') {
    console.log(`LOG [${type}]: ${message}`);
    const logsContent = document.getElementById('logsContent');

    const placeholder = document.getElementById('log-placeholder');
    if (placeholder) placeholder.style.display = 'none';

    let el;
    if (type === 'section') {
        el = document.createElement('div');
        el.className = 'log-section';
        el.innerHTML = `<i class="bi bi-arrow-right-circle-fill"></i><span>${message}</span>`;
    } else if (type === 'final') {
        // Los valores finales se muestran solo en la tarjeta «Resultado en todos
        // los sistemas»; el registro queda como traza del proceso.
        el = document.createElement('div');
        el.className = 'log-entry log-success';
        el.innerHTML = '<i class="bi bi-check-circle-fill"></i><span>Cambio de época terminado. Resultados en la tarjeta «Resultado en todos los sistemas».</span>';
    } else {
        const iconMap = {
            info:    'bi-dot',
            success: 'bi-check-circle-fill',
            error:   'bi-x-circle-fill',
            warn:    'bi-exclamation-triangle-fill'
        };
        el = document.createElement('div');
        el.className = `log-entry log-${type}`;
        el.innerHTML = `<i class="bi ${iconMap[type] || 'bi-dot'}"></i><span>${message}</span>`;
    }

    logsContent.appendChild(el);
    logsContent.scrollTop = logsContent.scrollHeight;
}

function readInputCoordinates() {
    const activeTab = document.querySelector('#myTab .nav-link.active');
    const tabId = activeTab ? activeTab.getAttribute('data-bs-target') : '#coordenadas-decimales';

    if (tabId === '#coordenadas-decimales') {
        const lat = parseNumero(document.getElementById('latitud-decimal').value);
        const lon = parseNumero(document.getElementById('longitud-decimal').value);
        const h   = parseNumero(document.getElementById('altura-elipsoidal').value) || 0;
        if (isNaN(lat) || isNaN(lon)) return null;
        const { X, Y, Z } = elipsoidalToCartesian(lat, lon, h);
        return { lat, lon, x0: X, y0: Y, z0: Z };
    }

    if (tabId === '#coordenadas-sexagesimales') {
        const latG   = parseNumero(document.getElementById('lat-grados-sex').value)   || 0;
        const latM   = parseNumero(document.getElementById('lat-minutos-sex').value)   || 0;
        const latSec = parseNumero(document.getElementById('lat-segundos-sex').value)  || 0;
        const latHem = document.getElementById('lat-hemisferio-sex').value;
        const lonG   = parseNumero(document.getElementById('lon-grados-sex').value)   || 0;
        const lonM   = parseNumero(document.getElementById('lon-minutos-sex').value)   || 0;
        const lonSec = parseNumero(document.getElementById('lon-segundos-sex').value)  || 0;
        const lonHem = document.getElementById('lon-hemisferio-sex').value;
        const h      = parseNumero(document.getElementById('altura-elipsoidal-sex').value) || 0;
        if (isNaN(latG) || isNaN(lonG)) return null;
        let lat = latG + latM / 60 + latSec / 3600;
        let lon = lonG + lonM / 60 + lonSec / 3600;
        if (latHem === 'S') lat = -lat;
        if (lonHem === 'W') lon = -lon;
        const { X, Y, Z } = elipsoidalToCartesian(lat, lon, h);
        return { lat, lon, x0: X, y0: Y, z0: Z };
    }

    if (tabId === '#coordenadas-geocentricas') {
        const x0 = parseNumero(document.getElementById('geocentrica-x').value);
        const y0 = parseNumero(document.getElementById('geocentrica-y').value);
        const z0 = parseNumero(document.getElementById('geocentrica-z').value);
        if (isNaN(x0) || isNaN(y0) || isNaN(z0)) return null;
        const elip = cartesianToEllipsoidal(x0, y0, z0);
        return { lat: elip.lat, lon: elip.lon, x0, y0, z0 };
    }

    return null;
}

// ── Partida en coordenadas planas (como en la 5.1) ─────────────────────
// Se pasan a φ, λ con las MISMAS funciones que usa Conversión y
// transformación para esas pestañas de partida, siempre en MAGNA-SIRGAS.
const SISTEMA_EPOCA = 'MAGNA-SIRGAS';
const TABS_PLANAS = ['#coordenadas-origen-nacional', '#coordenadas-utm', '#coordenadas-gauss-kruger', '#coordenadas-plana-cartesiana'];

function pestanaPartidaActiva() {
    const activa = document.querySelector('#myTab .nav-link.active');
    return activa ? activa.getAttribute('data-bs-target') : '#coordenadas-decimales';
}

// Devuelve { lat, lon, x0, y0, z0 } o { error } si falta un dato.
async function leerPartida() {
    const tabId = pestanaPartidaActiva();
    if (!TABS_PLANAS.includes(tabId)) {
        const c = readInputCoordinates();
        return c || { error: 'Verifique que las coordenadas de entrada sean válidas.' };
    }
    const coord_planas = require('../class/coord_planas.js');
    const { planas_a_curvilineas, planas_cartesianas_a_curvilineas } = require('../controller/conversion_coordenadas.js');
    const { origen_nacional, gauss_kruger, origen_UTM_planas_a_curvilienas } = require('../controller/origen.js');
    const num = (id) => parseNumero(document.getElementById(id).value);
    const pref = { '#coordenadas-origen-nacional': 'on', '#coordenadas-utm': 'utm', '#coordenadas-gauss-kruger': 'gk', '#coordenadas-plana-cartesiana': 'pc' }[tabId];
    const norte = num(pref + '-norte'), este = num(pref + '-este');
    const h = num(pref + '-altura') || 0;
    if (isNaN(norte) || isNaN(este)) return { error: 'Ingrese Norte y Este de la coordenada de partida.' };
    const cp = new coord_planas(norte, este, h);

    let cc;
    if (pref === 'on') {
        cc = await planas_a_curvilineas(cp, await origen_nacional(SISTEMA_EPOCA), SISTEMA_EPOCA);
    } else if (pref === 'utm') {
        const huso = parseInt(document.getElementById('utm-huso').value, 10);
        const hem = document.getElementById('utm-hemisferio').value;
        cc = await planas_a_curvilineas(cp, await origen_UTM_planas_a_curvilienas(huso, hem), SISTEMA_EPOCA);
    } else if (pref === 'gk') {
        cc = await planas_a_curvilineas(cp, await gauss_kruger(document.getElementById('gk-origen').value, SISTEMA_EPOCA), SISTEMA_EPOCA);
    } else {
        const idOrigen = document.getElementById('cp-origen').value;
        if (!idOrigen) return { error: 'Elija el origen cartesiano de partida (departamento, municipio y origen).' };
        cc = await planas_cartesianas_a_curvilineas(cp, idOrigen);
    }
    if (!cc || !Number.isFinite(cc.phi) || !Number.isFinite(cc.lambda)) return { error: 'No se pudo pasar la coordenada plana a geográficas.' };
    const { X, Y, Z } = elipsoidalToCartesian(cc.phi, cc.lambda, cc.h);
    return { lat: cc.phi, lon: cc.lambda, x0: X, y0: Y, z0: Z };
}


// ── Época decimal y paso directo a los demás sistemas ─────────────────
// La época de referencia viene en 2018-01-01 (época 2018,0 del marco
// MAGNA-SIRGAS vigente), como en MAGNA-SIRGAS PRO 5.1; el usuario la cambia.
const EPOCA_REFERENCIA_DEFECTO = '2018-01-01';

// Época decimal: año + (día del año − 1) / días del año (366 en bisiesto).
// Solo se muestra como ayuda; el cálculo sigue usando las fechas.
function epocaDecimal(fecha) {
    if (!(fecha instanceof Date) || isNaN(fecha)) return NaN;
    const anio = fecha.getFullYear();
    const inicio = new Date(anio, 0, 1);
    const dias = (new Date(anio + 1, 0, 1) - inicio) / 86400000;
    const diaDelAnio = Math.round((fecha - inicio) / 86400000);
    return anio + diaDelAnio / dias;
}

function mostrarEpocaDecimal(inputId, salidaId) {
    const salida = document.getElementById(salidaId);
    const input = document.getElementById(inputId);
    if (!salida || !input) return;
    const ep = epocaDecimal(parseFechaCalendario(input.value));
    salida.textContent = Number.isFinite(ep) ? `Época ${require('../class/formato.js').conSeparador(formatoCopia(ep, 4))}` : '';
}

let ultimoResultadoEpoca = null;

function ponerValor(id, valor) {
    const el = document.getElementById(id);
    if (el) el.value = valor;
}

async function mostrarOtrosSistemas(res) {
    // Mismas funciones que Conversión y transformación (src/nucleo/todos.js).
    const { todosLosSistemas } = require('../nucleo/todos.js');
    const { formatoDMS } = require('../class/formato.js');
    const r = await todosLosSistemas({ phi: res.lat, lambda: res.lon, h: res.h }, 'MAGNA-SIRGAS');

    ponerValor('resultado-lat-dms', formatoDMS(Math.abs(res.lat), 8, res.lat >= 0 ? 'N' : 'S'));
    ponerValor('resultado-lon-dms', formatoDMS(Math.abs(res.lon), 8, res.lon >= 0 ? 'E' : 'W'));
    ponerValor('resultado-on-norte', formatoNumero(r.origenNacional.norte, 6));
    ponerValor('resultado-on-este', formatoNumero(r.origenNacional.este, 6));
    ponerValor('resultado-utm-norte', formatoNumero(r.utm.norte, 6));
    ponerValor('resultado-utm-este', formatoNumero(r.utm.este, 6));
    ponerValor('resultado-utm-zona', r.utm.zona);

    await actualizarGaussKruger(r);
    await actualizarPlanaCartesiana();
    // planilla.js agrega el punto a la lista de la sesión.
    document.dispatchEvent(new CustomEvent('ms:punto-calculado'));
}

// Gauss-Krüger del resultado: origen automático según la longitud (como
// Conversión) o el que elija el usuario (paso 8 del manual de la 5.1).
let ultimoTodos = null;
async function actualizarGaussKruger(todos) {
    if (todos) ultimoTodos = todos;
    const r = ultimoResultadoEpoca;
    if (!r || !ultimoTodos) return;
    const elegido = document.getElementById('ce-gk-origen')?.value || '';
    if (!elegido) {
        const gk = ultimoTodos.gaussKruger;
        ponerValor('resultado-gk-norte', gk ? formatoNumero(gk.norte, 6) : '');
        ponerValor('resultado-gk-este', gk ? formatoNumero(gk.este, 6) : '');
        ponerValor('resultado-gk-origen', gk ? gk.origen : 'Fuera de los orígenes');
        return;
    }
    const coord_curvilineas = require('../class/coord_curvilineas.js');
    const { curvilineas_a_planas } = require('../controller/conversion_coordenadas.js');
    const { gauss_kruger } = require('../controller/origen.js');
    const p = await curvilineas_a_planas(new coord_curvilineas(r.lat, r.lon, r.h), await gauss_kruger(elegido, SISTEMA_EPOCA), SISTEMA_EPOCA);
    ponerValor('resultado-gk-norte', formatoNumero(p.norte, 6));
    ponerValor('resultado-gk-este', formatoNumero(p.este, 6));
    ponerValor('resultado-gk-origen', elegido);
}

// Texto del origen aplicado (nombre, N0, E0, plano de proyección, id), como en Conversión.
async function textoOrigenCartesiano(idOrigen) {
    try {
        const o = await require('./controller/origen_cartesiano_ui.js').obtenerDetalleOrigenCartesiano(idOrigen);
        if (!o) return 'id ' + idOrigen;
        const base = String(o.detalle || o.municipio || '').trim();
        const corr = String(o.corregimiento || '').trim();
        const nombre = corr && !base.toUpperCase().includes(corr.toUpperCase()) ? base + ' - ' + corr : base;
        const datos = [];
        if (o.norte !== null && Number.isFinite(Number(o.norte))) datos.push('N0 ' + formatoNumero(Number(o.norte), 3));
        if (o.este !== null && Number.isFinite(Number(o.este))) datos.push('E0 ' + formatoNumero(Number(o.este), 3));
        if (o.plano_proyeccion !== null && o.plano_proyeccion !== undefined && o.plano_proyeccion !== '') datos.push('PP ' + formatoNumero(Number(o.plano_proyeccion), 0) + ' m');
        return [nombre, datos.join(' · '), o.usuario ? 'creado por el usuario' : 'id ' + o.id].filter(Boolean).join(' · ');
    } catch (e) {
        console.error('No se pudo leer el origen:', e);
        return 'id ' + idOrigen;
    }
}

async function actualizarPlanaCartesiana() {
    const idOrigen = document.getElementById('ce-pc-origen')?.value;
    if (!ultimoResultadoEpoca || !idOrigen) {
        ponerValor('resultado-pc-norte', '');
        ponerValor('resultado-pc-este', '');
        ponerValor('resultado-pc-origen', '');
        return;
    }
    const coord_curvilineas = require('../class/coord_curvilineas.js');
    const { curvilineas_a_planas_cartesianas } = require('../controller/conversion_coordenadas.js');
    const r = ultimoResultadoEpoca;
    const pc = await curvilineas_a_planas_cartesianas(new coord_curvilineas(r.lat, r.lon, r.h), SISTEMA_EPOCA, idOrigen);
    ponerValor('resultado-pc-norte', pc ? formatoNumero(pc.norte, 6) : '');
    ponerValor('resultado-pc-este', pc ? formatoNumero(pc.este, 6) : '');
    const texto = pc ? await textoOrigenCartesiano(idOrigen) : '';
    ponerValor('resultado-pc-origen', texto);
    const caja = document.getElementById('resultado-pc-origen');
    if (caja && texto) { caja.style.height = 'auto'; caja.style.height = caja.scrollHeight + 'px'; }
}

async function consultaOrigenes(sql, params) {
    const conexion = require('../db/conexion.js');
    const con = new conexion();
    try {
        await con.open();
        return await con.getAll(sql, params);
    } finally {
        await con.close();
    }
}

// Selector de origen cartesiano en tres pasos (departamento → municipio →
// orígenes disponibles), como en la 5.1. prefijo: 'cp' (partida) o 'ce-pc' (destino).
// Los orígenes del usuario se listan siempre al final.
function selectorOrigen(prefijo, alCambiar) {
    const $ = (s) => document.getElementById(prefijo + '-' + s);
    const dep = $('departamento'), mun = $('municipio'), org = $('origen');
    if (!dep || !mun || !org) return null;

    async function cargarMunicipios() {
        mun.innerHTML = '<option value="">Todos los municipios</option>';
        if (!dep.value) return;
        const filas = await consultaOrigenes(
            "select DISTINCT m.id, m.nombre from municipio m inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where m.fk_departamento = ? and sr.nombre = ? order by m.nombre asc",
            [String(dep.value), SISTEMA_EPOCA]);
        filas.forEach(f => mun.add(new Option(f.nombre, f.id)));
    }
    async function cargarOrigenes() {
        const anterior = org.value;
        org.innerHTML = '<option value="">Seleccione origen</option>';
        if (dep.value) {
            const porMunicipio = mun.value ? ' and m.id = ?' : '';
            const params = [String(dep.value), SISTEMA_EPOCA].concat(mun.value ? [String(mun.value)] : []);
            const filas = await consultaOrigenes(
                "select o.id, m.nombre as municipio, " + ETIQUETA_ORIGEN_SQL + " as detalle, o.descripcion from origen_cartografico o inner join municipio m on m.id = o.fk_municipio inner join sistema_referencia s on s.id = o.fk_sistema where m.fk_departamento = ? and s.nombre = ?" + porMunicipio + " order by m.nombre, o.detalle, o.id",
                params);
            const grupo = document.createElement('optgroup');
            grupo.label = 'Orígenes IGAC';
            filas.forEach(f => {
                const op = new Option(f.detalle || f.municipio, f.id);
                if (f.descripcion) op.title = f.descripcion;
                grupo.appendChild(op);
            });
            org.appendChild(grupo);
        }
        try {
            require('./controller/origen_cartesiano_ui.js').cargarOrigenesUsuarioEnSelect(org, SISTEMA_EPOCA);
        } catch (e) {
            console.error('No se pudieron cargar los orígenes del usuario:', e);
        }
        if ([...org.options].some(o => o.value === anterior)) org.value = anterior;
    }
    async function iniciar() {
        const filas = await consultaOrigenes(
            "select DISTINCT d.id, d.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where sr.nombre = ? order by d.nombre asc",
            [SISTEMA_EPOCA]);
        filas.forEach(f => dep.add(new Option(f.nombre, f.id)));
        await cargarOrigenes();
    }
    const fallo = (e) => { console.error('Orígenes cartesianos:', e); window.msNotify && window.msNotify('No se pudieron cargar los orígenes cartesianos: ' + e.message, 'error'); };
    dep.addEventListener('change', () => cargarMunicipios().then(cargarOrigenes).then(alCambiar).catch(fallo));
    mun.addEventListener('change', () => cargarOrigenes().then(alCambiar).catch(fallo));
    org.addEventListener('change', () => Promise.resolve(alCambiar()).catch(fallo));
    iniciar().catch(fallo);
    return {
        limpiar() { dep.value = ''; mun.innerHTML = '<option value="">Todos los municipios</option>'; return cargarOrigenes(); },
    };
}

async function mostrarDetalleOrigenPartida() {
    const id = document.getElementById('cp-origen')?.value;
    const salida = document.getElementById('cp-origen-detalle');
    if (salida) salida.textContent = id ? await textoOrigenCartesiano(id) : '';
}

function limpiarOtrosSistemas() {
    ['resultado-lat-dms', 'resultado-lon-dms', 'resultado-on-norte', 'resultado-on-este',
     'resultado-gk-norte', 'resultado-gk-este', 'resultado-gk-origen',
     'resultado-utm-norte', 'resultado-utm-este', 'resultado-utm-zona',
     'resultado-pc-norte', 'resultado-pc-este', 'resultado-pc-origen'].forEach(id => ponerValor(id, ''));
    ultimoTodos = null;
}


// EVENTOS DE LA INTERFAZ
document.addEventListener('DOMContentLoaded', function () {
    // En captura manual se permite coma o punto, pero solo uno como separador
    // decimal, como en la 7.0.1 del 1-dic-2026 («4,5,6» o «1..2» no se aceptan).
    // Al pegar, src/js/pegado.js ya deja un solo separador.
    const { normalizarEntradaDecimal } = require('./controller/numero_utils.js');
    [
        'latitud-decimal', 'longitud-decimal', 'altura-elipsoidal',
        'lat-grados-sex', 'lat-minutos-sex', 'lat-segundos-sex',
        'lon-grados-sex', 'lon-minutos-sex', 'lon-segundos-sex',
        'altura-elipsoidal-sex',
        'geocentrica-x', 'geocentrica-y', 'geocentrica-z'
    ].forEach(function (id) {
        const input = document.getElementById(id);
        if (!input) return;
        input.addEventListener('input', function () {
            const normalizado = normalizarEntradaDecimal(input.value);
            if (input.value !== normalizado) input.value = normalizado;
        });
    });

    const fechaRef = document.getElementById('fechaReferenciaPartida');
    if (fechaRef && !fechaRef.value) fechaRef.value = EPOCA_REFERENCIA_DEFECTO;
    [['fechaRastreoPartida', 'epoca-dec-rastreo'], ['fechaReferenciaPartida', 'epoca-dec-referencia']].forEach(([i, o]) => {
        const el = document.getElementById(i);
        if (el) el.addEventListener('input', () => { mostrarEpocaDecimal(i, o); avisarValidezModelo(); });
        mostrarEpocaDecimal(i, o);
    });
    document.getElementById('modelo-velocidades')?.addEventListener('change', avisarValidezModelo);
    avisarValidezModelo();

    // Origen cartesiano de partida (pestaña Plana Cartesiana) y de destino.
    const origenPartida = selectorOrigen('cp', mostrarDetalleOrigenPartida);
    const origenDestino = selectorOrigen('ce-pc', actualizarPlanaCartesiana);
    document.getElementById('ce-gk-origen')?.addEventListener('change', () => {
        actualizarGaussKruger().catch(e => {
            console.error(e);
            window.msNotify && window.msNotify('No se pudo calcular Gauss-Krüger: ' + e.message, 'error');
        });
    });

    const calculateButton = document.getElementById('calcular');
    const clearButton     = document.getElementById('limpiar');

    // Errores junto al campo: borde, texto debajo (role=alert) y foco en el primero.
    function limpiarErrores() {
        document.querySelectorAll('.ce-form-col .ce-error').forEach(e => e.remove());
        document.querySelectorAll('.ce-form-col [aria-invalid="true"]').forEach(e => {
            e.removeAttribute('aria-invalid');
            e.removeAttribute('aria-describedby');
        });
    }
    function marcarError(id, mensaje) {
        const campo = document.getElementById(id);
        if (!campo) return;
        campo.setAttribute('aria-invalid', 'true');
        const aviso = document.createElement('small');
        aviso.id = id + '-error';
        aviso.className = 'ce-error';
        aviso.setAttribute('role', 'alert');
        aviso.textContent = mensaje;
        (campo.closest('.col-12, .col-6') || campo.parentElement).appendChild(aviso);
        campo.setAttribute('aria-describedby', aviso.id);
    }
    // Al corregir un campo marcado, su aviso desaparece.
    document.querySelector('.ce-form-col')?.addEventListener('input', (e) => {
        const campo = e.target;
        if (campo && campo.getAttribute && campo.getAttribute('aria-invalid') === 'true') {
            campo.removeAttribute('aria-invalid');
            document.getElementById(campo.id + '-error')?.remove();
        }
    });

    // Campo que se marca cuando falta la coordenada de partida, según la pestaña.
    const CAMPO_PARTIDA = {
        '#coordenadas-decimales': 'latitud-decimal', '#coordenadas-sexagesimales': 'lat-grados-sex',
        '#coordenadas-geocentricas': 'geocentrica-x', '#coordenadas-origen-nacional': 'on-norte',
        '#coordenadas-utm': 'utm-norte', '#coordenadas-gauss-kruger': 'gk-norte', '#coordenadas-plana-cartesiana': 'pc-norte',
    };

    calculateButton.addEventListener('click', async function (event) {
        event.preventDefault();
        if (calculateButton.getAttribute('aria-busy') === 'true') return;

        // Resetear log y ocultar resultados anteriores
        document.getElementById('logsContent').innerHTML =
            '<div class="log-placeholder" id="log-placeholder"><i class="bi bi-clock-history"></i><span>El proceso se mostrará aquí al ejecutar el cálculo</span></div>';
        document.getElementById('card-resultados').style.display = 'none';
        limpiarErrores();

        const fechaInicio  = parseFechaCalendario(document.getElementById('fechaRastreoPartida').value);
        const fechaDestino = parseFechaCalendario(document.getElementById('fechaReferenciaPartida').value);
        const errores = [];
        if (isNaN(fechaInicio)) errores.push(['fechaRastreoPartida', 'Indique la época de rastreo (fecha del levantamiento).']);
        if (isNaN(fechaDestino)) errores.push(['fechaReferenciaPartida', 'Indique la época de referencia (por defecto 01/01/2018).']);

        let coords = null;
        if (!errores.length) {
            try {
                coords = await leerPartida();
            } catch (e) {
                console.error('Partida:', e);
                coords = { error: 'No se pudo leer la coordenada de partida: ' + e.message };
            }
            if (!coords || coords.error) {
                const tab = pestanaPartidaActiva();
                const msg = coords && coords.error ? coords.error : 'Ingrese la coordenada de partida completa.';
                const campo = /origen cartesiano/i.test(msg) ? 'cp-origen' : (CAMPO_PARTIDA[tab] || 'latitud-decimal');
                errores.push([campo, msg]);
            }
        }
        if (errores.length) {
            errores.forEach(([id, msg]) => { marcarError(id, msg); addLog(msg, 'error'); });
            document.getElementById(errores[0][0])?.focus();
            return;
        }
        const { lat, lon, x0, y0, z0 } = coords;

        // El punto debe estar sobre la Tierra y en rango antes de calcular.
        const tabActiva = pestanaPartidaActiva();
        const campoPartida = CAMPO_PARTIDA[tabActiva] || 'latitud-decimal';
        const avisarPartida = (msg) => {
            marcarError(campoPartida, msg);
            addLog(msg, 'error');
            document.getElementById(campoPartida)?.focus();
        };
        const radioKm = Math.sqrt(x0 * x0 + y0 * y0 + z0 * z0) / 1000;
        const kmTexto = (v) => require('../class/formato.js').conSeparador(formatoCopia(v, 0));
        if (tabActiva === '#coordenadas-geocentricas' && !(radioKm > 6340 && radioKm < 6400)) {
            avisarPartida(`X, Y, Z no corresponden a un punto sobre la Tierra: su distancia al centro es ${kmTexto(radioKm)} km y debe estar cerca de 6371 km. Revise las cifras (en metros).`);
            return;
        }
        if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) {
            avisarPartida('La latitud debe estar entre −90° y 90°, y la longitud entre −180° y 180°.');
            return;
        }
        if (!(radioKm > 6340 && radioKm < 6400)) {
            avisarPartida('La altura elipsoidal está fuera de rango para un punto sobre la Tierra. Revise el valor (en metros).');
            return;
        }

        calculateButton.setAttribute('aria-busy', 'true');
        calculateButton.disabled = true;
        try {
            const resultado = await realizarCambioDeEpocaPorModelos(fechaInicio, fechaDestino, lat, lon, x0, y0, z0);
            if (resultado) {
                document.getElementById('resultado-x').value = formatoNumero(resultado.coordX, DECIMALES_RESULTADO_XYZ);
                document.getElementById('resultado-y').value = formatoNumero(resultado.coordY, DECIMALES_RESULTADO_XYZ);
                document.getElementById('resultado-z').value = formatoNumero(resultado.coordZ, DECIMALES_RESULTADO_XYZ);
                document.getElementById('resultado-lat').value = formatoNumero(resultado.lat, 10);
                document.getElementById('resultado-lon').value = formatoNumero(resultado.lon, 10);
                document.getElementById('resultado-h').value   = formatoNumero(resultado.h, DECIMALES_RESULTADO_H);
                const ep = epocaDecimal(fechaDestino);
                const nota = document.getElementById('resultado-epoca');
                if (nota) nota.textContent = 'MAGNA-SIRGAS · época de referencia ' + require('../class/formato.js').conSeparador(formatoCopia(ep, 4)) +
                    (resultado.modelosUsados && resultado.modelosUsados.length ? ' · ' + resultado.modelosUsados.join(', ') : '');
                document.getElementById('card-resultados').style.display = '';
                document.getElementById('card-resultados').scrollIntoView({ block: 'start' });
                ultimoResultadoEpoca = resultado;
                try {
                    await mostrarOtrosSistemas(resultado);
                } catch (e) {
                    console.error('Paso a otros sistemas:', e);
                    window.msNotify && window.msNotify('No se pudieron calcular las proyecciones: ' + e.message, 'error');
                }
            } else {
                avisarPartida('No se pudo completar el cambio de época. Revise las fechas y la coordenada; el detalle está en el registro del proceso.');
            }
        } catch (e) {
            // Antes el error quedaba sin mostrar y el cálculo parecía detenido.
            console.error('Cambio de época:', e);
            const fuera = /Sin nodos de grilla|IDW sin denominador/.test(e.message || '');
            avisarPartida(fuera
                ? `El punto (φ ${formatoNumero(lat, 6)}°, λ ${formatoNumero(lon, 6)}°) está fuera de la cobertura del modelo de velocidades VEMOS (Colombia y su entorno). Revise la coordenada de partida.`
                : 'No se pudo calcular el cambio de época: ' + (e.message || e));
        } finally {
            calculateButton.removeAttribute('aria-busy');
            calculateButton.disabled = false;
        }
    });

    clearButton.addEventListener('click', function (event) {
        event.preventDefault();
        // Elipsoidal decimal
        document.getElementById('latitud-decimal').value        = '';
        document.getElementById('longitud-decimal').value       = '';
        document.getElementById('altura-elipsoidal').value      = '';
        // Sexagesimal
        document.getElementById('lat-grados-sex').value         = '';
        document.getElementById('lat-minutos-sex').value        = '';
        document.getElementById('lat-segundos-sex').value       = '';
        document.getElementById('lat-hemisferio-sex').value     = 'N';
        document.getElementById('lon-grados-sex').value         = '';
        document.getElementById('lon-minutos-sex').value        = '';
        document.getElementById('lon-segundos-sex').value       = '';
        document.getElementById('lon-hemisferio-sex').value     = 'W';
        document.getElementById('altura-elipsoidal-sex').value  = '';
        // Geocéntrica
        document.getElementById('geocentrica-x').value          = '';
        document.getElementById('geocentrica-y').value          = '';
        document.getElementById('geocentrica-z').value          = '';
        // Planas (Origen Nacional, UTM, Gauss-Krüger, plana cartesiana)
        ['on', 'utm', 'gk', 'pc'].forEach(p => ['norte', 'este', 'altura'].forEach(c => {
            const el = document.getElementById(p + '-' + c);
            if (el) el.value = '';
        }));
        if (origenPartida) origenPartida.limpiar().then(mostrarDetalleOrigenPartida).catch(e => console.error(e));
        // Fechas y resultados
        document.getElementById('fechaRastreoPartida').value    = '';
        document.getElementById('fechaReferenciaPartida').value = EPOCA_REFERENCIA_DEFECTO;
        const selModelo = document.getElementById('modelo-velocidades');
        if (selModelo) selModelo.value = '';
        avisarValidezModelo();
        mostrarEpocaDecimal('fechaRastreoPartida', 'epoca-dec-rastreo');
        mostrarEpocaDecimal('fechaReferenciaPartida', 'epoca-dec-referencia');
        ultimoResultadoEpoca = null;
        limpiarOtrosSistemas();
        limpiarErrores();
        document.getElementById('logsContent').innerHTML =
            '<div class="log-placeholder" id="log-placeholder"><i class="bi bi-clock-history"></i><span>El proceso se mostrará aquí al ejecutar el cálculo</span></div>';
        document.getElementById('card-resultados').style.display = 'none';
    });
});
