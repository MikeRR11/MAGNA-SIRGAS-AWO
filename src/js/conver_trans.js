const { ETIQUETA_ORIGEN_SQL } = require('../db/etiqueta_origen.js');
const elipsoide_referencia = require("../class/elipsoide_referencia.js");
const coord_planas_cartesianas = require("../class/coord_planas_cartesianas.js");
const coord_planas = require("../class/coord_planas.js");
const coord_curvilineas = require("../class/coord_curvilineas.js");
const coord_geocentricas = require("../class/coord_geocentricas.js");
const conexion = require('../db/conexion.js');
const { origen_nacional, gauss_kruger, origen_UTM, origen_UTM_planas_a_curvilienas } = require('../controller/origen.js');
const origen = require('../class/origen.js');
const { formatoNumero, formatoCopia, parseNumero, formatoDMS } = require('../class/formato.js');
const {
  cargarSelectOrigenesUsuario,
  obtenerDetalleOrigenCartesiano,
  htmlDetalleOrigen,
} = require('../view/controller/origen_cartesiano_ui.js');


//importacion de la libreria proj4
// const { utm_a_curvilineas, origen_nacional_a_curvilienas, planas_cartesianas_a_curvilienas, geocentricas_a_curvilineas, gauss_kruger_a_curvilineas, curvilienas_a_curvilienas, curvilienas_a_planas_cartesianas, curvilienas_a_origen_nacional, curvilineas_a_utm, curvilineas_a_geocentricas, curvilineas_a_gauss_kruger, origen_nacional_a_origen_nacional } = require('../controller/conversion');

//importación de modulos matemáticos
const { planas_cartesianas_a_curvilineas, geocentricas_a_curvilineas, curvilineas_a_geocentricas, planas_a_curvilineas, curvilineas_a_planas, curvilineas_a_planas_cartesianas } = require('../controller/conversion_coordenadas.js');

const map = require('../js/mapa_colombia.js');
const geoide = require('../controller/geoide.js');

const DECIMALES_CURVILINEAS_DECIMALES = 12;




function mostrarPuente(phi, lambda, h) {
  function fmt(deg, isLat) {
    const hem = isLat ? (deg >= 0 ? 'N' : 'S') : (deg >= 0 ? 'E' : 'W');
    return formatoDMS(deg, 6, hem);
  }
  document.getElementById('puente-phi').textContent = fmt(phi, true);
  document.getElementById('puente-lambda').textContent = fmt(lambda, false);
  const hw = document.getElementById('puente-h-wrapper');
  if (h !== null && h !== undefined && !isNaN(h) && h !== 0) {
    document.getElementById('puente-h').textContent = formatoNumero(h, 3);
    hw.style.display = 'inline';
  } else {
    hw.style.display = 'none';
  }
  document.getElementById('banner-puente').style.display = 'flex';
}

function ocultarPuente() {
  document.getElementById('banner-puente').style.display = 'none';
}

function limpiarErroresAltura() {
  document.querySelectorAll('.ct-altura-req').forEach(el => el.style.display = 'none');
  document.querySelectorAll('.ct-input-error').forEach(el => el.classList.remove('ct-input-error'));
}

function validarAlturaGeocentric(activeTabPartidaId) {
  const mapa = {
    'elipsoidal-tab-partida':         ['altura-partida-elipsoidal',         'error-h-elipsoidal'],
    'elipsoidal-decimal-tab-partida': ['altura-partida-elipsoidal-decimal', 'error-h-elipsoidal-decimal'],
    'origen-nacional-tab-partida':    ['altura-partida-origen-nacional',    'error-h-origen-nacional'],
    'plana-cartesiana-tab-partida':   ['altura-partida-plana-cartesiana',   'error-h-plana-cartesiana'],
    'origen-usuario-tab-partida':     ['altura-partida-origen-usuario',     'error-h-origen-usuario'],
    'utm-tab-partida':                ['altura-partida-utm',                'error-h-utm'],
    'gauss-kruger-tab-partida':       ['altura-partida-gauss-kruger',       'error-h-gauss-kruger'],
  };
  const entrada = mapa[activeTabPartidaId];
  if (!entrada) return true;
  const [inputId, errorId] = entrada;
  const el = document.getElementById(inputId);
  if (!el || el.value.trim() === '' || isNaN(parseNumero(el.value))) {
    if (el) el.classList.add('ct-input-error');
    const errEl = document.getElementById(errorId);
    if (errEl) errEl.style.display = 'inline';
    return false;
  }
  return true;
}

function sistemaDesdeRadio(nombre, idMagna) {
  const activo = document.querySelector(`input[name="${nombre}"]:checked`);
  return activo && activo.id === idMagna ? 'MAGNA-SIRGAS' : 'BOGOTÁ';
}

const TAB_DESTINO_EQUIVALENTE = {
  'elipsoidal-tab-partida': 'elipsoidal-tab-destino',
  'elipsoidal-decimal-tab-partida': 'elipsoidal-decimal-tab-destino',
  'origen-nacional-tab-partida': 'origen-nacional-tab-destino',
  'geocentrica-tab-partida': 'geocentrica-tab-destino',
  'plana-cartesiana-tab-partida': 'plana-cartesiana-tab-destino',
  'utm-tab-partida': 'utm-tab-destino',
  'gauss-kruger-tab-partida': 'gauss-kruger-tab-destino',
  'origen-usuario-tab-partida': 'origen-usuario-tab-destino',
};

const TABS_PLANAS_A_GEOCENTRICA_BLOQUEADAS = new Set([
  'origen-nacional-tab-partida',
  'plana-cartesiana-tab-partida',
  'origen-usuario-tab-partida',
  'utm-tab-partida',
  'gauss-kruger-tab-partida',
]);

function sistemasReferenciaIguales() {
  return sistemaDesdeRadio('sistemaPartida', 'magnaSIRGASPartida')
    === sistemaDesdeRadio('sistemaLlegada', 'magnaSIRGASLlegada');
}

// ── Transformación de datum Bogotá ↔ MAGNA-SIRGAS (src/nucleo/datum.js) ──────────
// Solo cuando partida y llegada están en datums distintos. Antes la app proyectaba
// con el datum de llegada sin transformar (hallazgo A-01). Flujo: partida → φ, λ, h
// en su datum → transformación regional (Molodensky-Badekas por región del IGAC) →
// destino y «todos los sistemas» en el datum de llegada, con la región y la precisión.
const datumNucleo = require('../nucleo/datum.js');
const numeroCampo = (id) => parseNumero(document.getElementById(id).value);
const alturaCampo = (id) => { const v = numeroCampo(id); return Number.isFinite(v) ? v : 0; };

async function leerCurvilineasPartida(tab, sist) {
  if (tab === 'elipsoidal-tab-partida') {
    let lat = GMS_a_decimal(parseInt(document.getElementById('latitud-grados-partida').value), parseInt(document.getElementById('latitud-minutos-partida').value), numeroCampo('latitud-segundos-partida'));
    let lon = GMS_a_decimal(parseInt(document.getElementById('longitud-grados-partida').value), parseInt(document.getElementById('longitud-minutos-partida').value), numeroCampo('longitud-segundos-partida'));
    if (document.getElementById('latitud-hemisferio-partida').value === 'S') lat = -lat;
    if (document.getElementById('longitud-hemisferio-partida').value === 'W') lon = -lon;
    return new coord_curvilineas(lat, lon, alturaCampo('altura-partida-elipsoidal'));
  }
  if (tab === 'elipsoidal-decimal-tab-partida') {
    return new coord_curvilineas(numeroCampo('latitud-decimal-partida'), numeroCampo('longitud-decimal-partida'), alturaCampo('altura-partida-elipsoidal-decimal'));
  }
  if (tab === 'origen-nacional-tab-partida') {
    const c = new coord_planas(numeroCampo('norte-partida'), numeroCampo('este-partida'), alturaCampo('altura-partida-origen-nacional'));
    return await planas_a_curvilineas(c, await origen_nacional(sist), sist);
  }
  if (tab === 'geocentrica-tab-partida') {
    return await geocentricas_a_curvilineas(new coord_geocentricas(numeroCampo('x-partida'), numeroCampo('y-partida'), numeroCampo('z-partida')), sist);
  }
  if (tab === 'plana-cartesiana-tab-partida') {
    const id = document.getElementById('detalle-planas-partida').value;
    if (!id || id === 'defecto') { avisoCalculo('Elija el origen cartesiano de partida.'); return null; }
    return await planas_cartesianas_a_curvilineas(new coord_planas(numeroCampo('norte-pc-partida'), numeroCampo('este-pc-partida'), alturaCampo('altura-partida-plana-cartesiana')), id);
  }
  if (tab === 'utm-tab-partida') {
    const o = await origen_UTM_planas_a_curvilienas(parseInt(document.getElementById('huso-partida').value), document.getElementById('hemisferio-partida').value);
    return await planas_a_curvilineas(new coord_planas(numeroCampo('norte-utm-partida'), numeroCampo('este-utm-partida'), alturaCampo('altura-partida-utm')), o, sist);
  }
  if (tab === 'gauss-kruger-tab-partida') {
    const o = await gauss_kruger(document.getElementById('origen-gauss-partida').value, sist);
    return await planas_a_curvilineas(new coord_planas(numeroCampo('norte-gk-partida'), numeroCampo('este-gk-partida'), alturaCampo('altura-partida-gauss-kruger')), o, sist);
  }
  return null;
}

async function escribirDestinoDesdeCurvilineas(tab, c, sist) {
  const poner = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  if (tab === 'elipsoidal-tab-destino' || tab === 'elipsoidal-decimal-tab-destino') {
    poner('latitud-hemisferio-destino', c.phi < 0 ? 'S' : 'N');
    poner('longitud-hemisferio-destino', c.lambda < 0 ? 'W' : 'E');
    // La h de destino solo se ve con partida geocéntrica (actualizarAlturasVisibles).
    // La 7.0.1 deja este campo vacío en ese caso; aquí se muestra la h calculada.
    poner(tab === 'elipsoidal-decimal-tab-destino' ? 'altura-destino-elipsoidal-decimal' : 'altura-destino-elipsoidal', formatoNumero(c.h || 0, 6));
    if (tab === 'elipsoidal-decimal-tab-destino') {
      poner('latitud-decimal-destino', formatoNumero(c.phi, DECIMALES_CURVILINEAS_DECIMALES));
      poner('longitud-decimal-destino', formatoNumero(c.lambda, DECIMALES_CURVILINEAS_DECIMALES));
    } else {
      const la = decimal_a_GMS(c.phi), lo = decimal_a_GMS(c.lambda);
      poner('latitud-grados-destino', formatoNumero(la.grados, 0)); poner('latitud-minutos-destino', formatoNumero(la.minutos, 0)); poner('latitud-segundos-destino', formatoNumero(la.segundos, 8));
      poner('longitud-grados-destino', formatoNumero(lo.grados, 0)); poner('longitud-minutos-destino', formatoNumero(lo.minutos, 0)); poner('longitud-segundos-destino', formatoNumero(lo.segundos, 8));
    }
    return;
  }
  if (tab === 'origen-nacional-tab-destino') {
    const r = await curvilineas_a_planas(c, await origen_nacional(sist), sist);
    poner('norte-destino', formatoNumero(r.norte, 6)); poner('este-destino', formatoNumero(r.este, 6));
    poner('altura-destino-origen-nacional', formatoNumero(r.h || c.h || 0, 6));   // como la 7.0.1
    return;
  }
  if (tab === 'utm-tab-destino') {
    const o = await origen_UTM(c);
    const r = await curvilineas_a_planas(c, o, sist);
    poner('norte-utm-destino', formatoNumero(r.norte, 6)); poner('este-utm-destino', formatoNumero(r.este, 6)); poner('huso-destino', o.nombre);
    poner('altura-destino-utm', formatoNumero(r.h || c.h || 0, 6));               // como la 7.0.1
    return;
  }
  if (tab === 'geocentrica-tab-destino') {
    const r = await curvilineas_a_geocentricas(c, sist);
    poner('x-destino', formatoNumero(r.X, 6)); poner('y-destino', formatoNumero(r.Y, 6)); poner('z-destino', formatoNumero(r.Z, 6));
    return;
  }
  if (tab === 'plana-cartesiana-tab-destino') {
    const id = document.getElementById('detalle-planas-destino').value;
    if (!id || id === 'defecto') { avisoCalculo('Elija el origen cartesiano de destino.'); return; }
    const r = await curvilineas_a_planas_cartesianas(c, sist, id);
    poner('norte-pc-destino', formatoNumero(r.norte, 6)); poner('este-pc-destino', formatoNumero(r.este, 6)); poner('altura-destino-plana-cartesiana', formatoNumero(r.h, 6));
    return;
  }
  if (tab === 'gauss-kruger-tab-destino') {
    const nombre = await origen_gauss_kruger(c.lambda, sist);
    const r = await curvilineas_a_planas(c, await gauss_kruger(nombre, sist), sist);
    poner('norte-gk-destino', formatoNumero(r.norte, 6)); poner('este-gk-destino', formatoNumero(r.este, 6));
    poner('altura-destino-gauss-kruger', formatoNumero(r.h, 6)); poner('origen-gauss-destino', nombre);
  }
}

function mostrarRegionDatum(texto, fuera) {
  const el = document.getElementById('ct-datum-region');
  if (!el) return;
  el.hidden = !texto;
  el.textContent = texto || '';
  el.classList.toggle('ct-geoide-aviso', !!fuera);
}

async function calcularConTransformacionDatum(tabPartida, tabLlegada, tabPartidaOriginal, tabLlegadaOriginal, sistPartida, sistLlegada) {
  if (tabPartida === 'elipsoidal-tab-partida' && !validarSexagesimalPartida()) {
    avisoCalculo('Revise los campos marcados en la coordenada de partida.');
    return;
  }
  const cOrigen = await leerCurvilineasPartida(tabPartida, sistPartida);
  if (!cOrigen) return;
  if (!Number.isFinite(cOrigen.phi) || !Number.isFinite(cOrigen.lambda)) { avisoCalculo('Faltan datos de partida o no son numéricos. Revise los campos marcados.'); return; }
  registrarPuntoPartida(cOrigen);
  const t = await datumNucleo.transformarCurvilineas(cOrigen, sistPartida, sistLlegada);
  const cDestino = new coord_curvilineas(t.coord.phi, t.coord.lambda, t.coord.h);
  if (tabPartida !== 'elipsoidal-tab-partida' && tabPartida !== 'elipsoidal-decimal-tab-partida') mostrarPuente(cDestino.phi, cDestino.lambda, cDestino.h);
  await escribirDestinoDesdeCurvilineas(tabLlegada, cDestino, sistLlegada);
  copiarResultadoOrigenUsuarioDestino(tabLlegadaOriginal);
  await mostrarPanelOrigen(tabLlegadaOriginal, sistLlegada);
  actualizarCalificadoresDestino(tabLlegadaOriginal);
  const textoRegion = sistPartida + ' → ' + sistLlegada + '. ' + datumNucleo.textoRegion(t);
  mostrarRegionDatum(textoRegion, !t.dentroDeRegion);
  if (!t.dentroDeRegion && window.msNotify) window.msNotify(datumNucleo.textoRegion(t), 'warning', 9000);
  // «Todos los sistemas» y alturas, en el datum de llegada con el punto transformado.
  puntoPartida = { phi: cDestino.phi, lambda: cDestino.lambda, h: cDestino.h };
  sistemaPuntoPartida = sistLlegada;
  const idAltura = ALTURA_PARTIDA[tabPartidaOriginal];
  alturaPartidaConocida = tabPartidaOriginal === 'geocentrica-tab-partida'
    || (!!idAltura && Number.isFinite(parseNumero(document.getElementById(idAltura).value)));
  mostrarGeoide();
  await mostrarTodos();
  const sis = document.getElementById('ct-todos-sistema');
  if (sis) sis.textContent = sistLlegada + ' · transformado desde ' + sistPartida + ' (región ' + t.region + ')';
}

function mostrarTabDestino(tabButton) {
  if (!tabButton) return;
  if (window.bootstrap && window.bootstrap.Tab) {
    window.bootstrap.Tab.getOrCreateInstance(tabButton).show();
  } else {
    tabButton.click();
  }
}

function actualizarDisponibilidadTabsDestino() {
  const activeTabPartida = document.querySelector('#myTabPartida .nav-link.active');
  const tabsDestinoBloqueados = new Map();

  if (activeTabPartida && sistemasReferenciaIguales()) {
    const tabEquivalente = TAB_DESTINO_EQUIVALENTE[activeTabPartida.id];
    if (tabEquivalente) {
      tabsDestinoBloqueados.set(
        tabEquivalente,
        'Redundante cuando Partida y Llegada usan el mismo sistema de referencia.'
      );
    }
  }

  if (activeTabPartida && TABS_PLANAS_A_GEOCENTRICA_BLOQUEADAS.has(activeTabPartida.id)) {
    tabsDestinoBloqueados.set(
      'geocentrica-tab-destino',
      'La conversion a geocentricas se habilita solo cuando la partida es curvilinea o geocentrica.'
    );
  }

  document.querySelectorAll('#myTabDestino button[data-bs-toggle="tab"]').forEach(tab => {
    const bloqueado = tabsDestinoBloqueados.has(tab.id);
    tab.disabled = bloqueado;
    tab.classList.toggle('disabled', bloqueado);
    tab.setAttribute('aria-disabled', bloqueado ? 'true' : 'false');
    tab.title = bloqueado ? tabsDestinoBloqueados.get(tab.id) : '';
  });

  const activeTabDestino = document.querySelector('#myTabDestino .nav-link.active');
  if (activeTabDestino && tabsDestinoBloqueados.has(activeTabDestino.id)) {
    const siguienteDestino = Array.from(document.querySelectorAll('#myTabDestino button[data-bs-toggle="tab"]'))
      .find(tab => !tab.disabled && !tab.closest('[hidden]'));
    mostrarTabDestino(siguienteDestino);
  }
}

function cargarOrigenesUsuarioTransformacion() {
  cargarSelectOrigenesUsuario('origen-usuario-partida-select', sistemaDesdeRadio('sistemaPartida', 'magnaSIRGASPartida'));
  cargarSelectOrigenesUsuario('origen-usuario-destino-select', sistemaDesdeRadio('sistemaLlegada', 'magnaSIRGASLlegada'));
  cargarSelectOrigenesUsuario('origen-usuario-plana-partida-select', sistemaDesdeRadio('sistemaPartida', 'magnaSIRGASPartida'));
  cargarSelectOrigenesUsuario('origen-usuario-plana-destino-select', sistemaDesdeRadio('sistemaLlegada', 'magnaSIRGASLlegada'));
}

function modoOrigenPlana(lado) {
  const select = document.getElementById(`modo-origen-plana-${lado}`);
  return select ? select.value : 'igac';
}

function esOrigenUsuarioPlanaPartida(tabPartidaId) {
  return tabPartidaId === 'origen-usuario-tab-partida'
    || (tabPartidaId === 'plana-cartesiana-tab-partida' && modoOrigenPlana('partida') === 'usuario');
}

function esOrigenUsuarioPlanaDestino(tabLlegadaId) {
  return tabLlegadaId === 'origen-usuario-tab-destino'
    || (tabLlegadaId === 'plana-cartesiana-tab-destino' && modoOrigenPlana('destino') === 'usuario');
}

function actualizarModoOrigenPlanaTransformacion(lado) {
  const esUsuario = modoOrigenPlana(lado) === 'usuario';
  const panelUsuario = document.getElementById(`origen-usuario-plana-panel-${lado}`);
  const panelIgac = document.getElementById(`div-origen-cartesiano-${lado}`);
  if (panelUsuario) panelUsuario.hidden = !esUsuario;
  if (panelIgac) panelIgac.hidden = esUsuario;
  if (esUsuario) {
    const selectId = lado === 'partida'
      ? 'origen-usuario-plana-partida-select'
      : 'origen-usuario-plana-destino-select';
    const sistema = lado === 'partida'
      ? sistemaDesdeRadio('sistemaPartida', 'magnaSIRGASPartida')
      : sistemaDesdeRadio('sistemaLlegada', 'magnaSIRGASLlegada');
    cargarSelectOrigenesUsuario(selectId, sistema);
  }
}

function validarOrigenUsuarioSeleccionado(tabPartidaId, tabLlegadaId) {
  const pares = [
    [tabPartidaId === 'origen-usuario-tab-partida', 'origen-usuario-partida-select'],
    [tabLlegadaId === 'origen-usuario-tab-destino', 'origen-usuario-destino-select'],
    [tabPartidaId === 'plana-cartesiana-tab-partida' && modoOrigenPlana('partida') === 'usuario', 'origen-usuario-plana-partida-select'],
    [tabLlegadaId === 'plana-cartesiana-tab-destino' && modoOrigenPlana('destino') === 'usuario', 'origen-usuario-plana-destino-select'],
  ];
  for (const [aplica, selectId] of pares) {
    if (!aplica) continue;
    const select = document.getElementById(selectId);
    if (!select || !select.value || select.value === 'defecto') {
      alert('Seleccione un origen creado por el usuario.');
      return false;
    }
  }
  return true;
}

function seleccionarOrigenTemporal(selectId, origenSelectId) {
  const select = document.getElementById(selectId);
  const origenSelect = document.getElementById(origenSelectId);
  if (!select || !origenSelect) return;
  const value = origenSelect.value;
  if (!value || value === 'defecto') return;

  let option = Array.from(select.options).find(o => o.value === value);
  if (!option) {
    option = document.createElement('option');
    option.value = value;
    option.textContent = origenSelect.options[origenSelect.selectedIndex]
      ? origenSelect.options[origenSelect.selectedIndex].textContent
      : value;
    option.dataset.origenUsuarioTemporal = '1';
    option.hidden = true;
    select.appendChild(option);
  }
  select.value = value;
}

function sincronizarOrigenUsuarioConPlanas(tabPartidaId, tabLlegadaId) {
  if (tabPartidaId === 'origen-usuario-tab-partida') {
    document.getElementById('norte-pc-partida').value = document.getElementById('norte-ou-partida').value;
    document.getElementById('este-pc-partida').value = document.getElementById('este-ou-partida').value;
    document.getElementById('altura-partida-plana-cartesiana').value = document.getElementById('altura-partida-origen-usuario').value;
    seleccionarOrigenTemporal('detalle-planas-partida', 'origen-usuario-partida-select');
  }
  if (tabPartidaId === 'plana-cartesiana-tab-partida' && modoOrigenPlana('partida') === 'usuario') {
    seleccionarOrigenTemporal('detalle-planas-partida', 'origen-usuario-plana-partida-select');
  }
  if (tabLlegadaId === 'origen-usuario-tab-destino') {
    seleccionarOrigenTemporal('detalle-planas-destino', 'origen-usuario-destino-select');
  }
  if (tabLlegadaId === 'plana-cartesiana-tab-destino' && modoOrigenPlana('destino') === 'usuario') {
    seleccionarOrigenTemporal('detalle-planas-destino', 'origen-usuario-plana-destino-select');
  }
}

function normalizarTabPartidaCalculo(tabPartidaId) {
  return tabPartidaId === 'origen-usuario-tab-partida' ? 'plana-cartesiana-tab-partida' : tabPartidaId;
}

function normalizarTabDestinoCalculo(tabLlegadaId) {
  return tabLlegadaId === 'origen-usuario-tab-destino' ? 'plana-cartesiana-tab-destino' : tabLlegadaId;
}

function copiarResultadoOrigenUsuarioDestino(tabLlegadaId) {
  if (tabLlegadaId !== 'origen-usuario-tab-destino') return;
  document.getElementById('norte-ou-destino').value = document.getElementById('norte-pc-destino').value;
  document.getElementById('este-ou-destino').value = document.getElementById('este-pc-destino').value;
  document.getElementById('altura-destino-origen-usuario').value = document.getElementById('altura-destino-plana-cartesiana').value;
}

function ocultarAlturasOrigenUsuario() {
  const ids = [
    'div-altura-partida-origen-usuario',
    'div-altura-destino-origen-usuario',
  ];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  });
}

function limpiarCoordenadasTransformacion() {
  const contenedor = document.querySelector('.ct-wrapper') || document;

  contenedor.querySelectorAll('input').forEach(input => {
    if (input.type === 'radio' || input.type === 'checkbox') return;
    input.value = '';
  });

  const valoresSelect = {
    'latitud-hemisferio-partida': 'N',
    'longitud-hemisferio-partida': 'W',
    'latitud-hemisferio-destino': 'N',
    'longitud-hemisferio-destino': 'W',
    'hemisferio-partida': 'N',
    'origen-gauss-partida': 'Central',
    'origen-gauss-destino': 'Central',
    'modo-origen-plana-partida': 'igac',
    'modo-origen-plana-destino': 'igac',
    'departamento-planas-partida': 'defecto',
    'municipio-planas-partida': 'defecto',
    'detalle-planas-partida': 'defecto',
    'origen-usuario-partida-select': 'defecto',
    'origen-usuario-plana-partida-select': 'defecto',
    'departamento-planas-destino': 'defecto',
    'municipio-planas-destino': 'defecto',
    'detalle-planas-destino': 'defecto',
    'origen-usuario-destino-select': 'defecto',
    'origen-usuario-plana-destino-select': 'defecto',
  };

  Object.entries(valoresSelect).forEach(([id, valor]) => {
    const select = document.getElementById(id);
    if (!select) return;
    if (Array.from(select.options).some(option => option.value === valor)) {
      select.value = valor;
    }
  });

  ['partida', 'destino'].forEach(lado => {
    const municipio = document.getElementById(`municipio-planas-${lado}`);
    const detalle = document.getElementById(`detalle-planas-${lado}`);
    if (municipio) municipio.innerHTML = '<option value="defecto">Seleccione Municipio</option>';
    if (detalle) detalle.innerHTML = '<option value="defecto">Seleccione año, municipio y/o corregimiento</option>';
  });

  document.querySelectorAll('.ct-sex-err, .ct-altura-req').forEach(el => {
    el.style.display = 'none';
  });
  document.querySelectorAll('.ct-input-error').forEach(el => {
    el.classList.remove('ct-input-error');
  });

  [
    'preview-sex-lat',
    'preview-sex-lon',
    'preview-lat-dms',
    'preview-lon-dms',
    'puente-phi',
    'puente-lambda',
    'puente-h',
    'banner-origen-body',
    'modal-body-content-partida',
    'modal-body-content',
    'modal-body-content-usuario-partida',
    'modal-body-content-usuario-destino',
  ].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '';
  });

  ['preview-sexagesimal', 'preview-decimal', 'ct-dir-destino-dec'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });

  ocultarPuente();
  ocultarOrigen();
  ocultarGeoide();
  puntoPartida = null;
  limpiarErroresAltura();
  ocultarAlturasOrigenUsuario();
  actualizarAlturasVisibles();
  actualizarCalificadoresDestino(null);
  actualizarModoOrigenPlanaTransformacion('partida');
  actualizarModoOrigenPlanaTransformacion('destino');
  actualizarDisponibilidadTabsDestino();

  ['ct-dir-lat-d-dec', 'ct-dir-lon-d-dec', 'ct-dir-lat-d-partida', 'ct-dir-lon-d-partida'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = '-';
  });

  if (document.getElementById('datumBogotaLlegada')?.checked) {
    map.mapaDatumBogota();
  } else {
    map.mapaDepartamentos();
  }
}

window.limpiarCoordenadasTransformacion = limpiarCoordenadasTransformacion;

function configurarModalOrigenUsuario(modalId, selectId, labelId, bodyId) {
  const modal = document.getElementById(modalId);
  if (!modal || modal.dataset.origenUsuarioConfigurado === '1') return;
  modal.dataset.origenUsuarioConfigurado = '1';
  modal.addEventListener('show.bs.modal', async function () {
    const select = document.getElementById(selectId);
    const headModal = document.getElementById(labelId);
    const modalBodyContent = document.getElementById(bodyId);
    const idOrigen = select ? select.value : '';

    if (!idOrigen || idOrigen === 'defecto') {
      if (headModal) headModal.textContent = 'Orígenes creados por el usuario';
      if (modalBodyContent) modalBodyContent.innerHTML = '<h4>No has escogido origen de coordenadas cartesianas</h4>';
      return;
    }

    const roc = await obtenerDetalleOrigenCartesiano(idOrigen);
    if (headModal) headModal.textContent = roc && roc.detalle ? roc.detalle : 'Orígenes creados por el usuario';
    if (modalBodyContent) modalBodyContent.innerHTML = htmlDetalleOrigen(roc);
  });
}

function configurarOrigenesUsuarioTransformacion() {
  cargarOrigenesUsuarioTransformacion();
  actualizarModoOrigenPlanaTransformacion('partida');
  actualizarModoOrigenPlanaTransformacion('destino');
  document.querySelectorAll('#myTabPartida button[data-bs-toggle="tab"], #myTabDestino button[data-bs-toggle="tab"]')
    .forEach(tab => tab.addEventListener('shown.bs.tab', cargarOrigenesUsuarioTransformacion));
  document.querySelectorAll('input[name="sistemaPartida"], input[name="sistemaLlegada"]')
    .forEach(radio => radio.addEventListener('change', cargarOrigenesUsuarioTransformacion));
  ['partida', 'destino'].forEach(lado => {
    const select = document.getElementById(`modo-origen-plana-${lado}`);
    if (select) {
      select.addEventListener('change', () => actualizarModoOrigenPlanaTransformacion(lado));
    }
  });
  configurarModalOrigenUsuario(
    'informacion_origen_usuario_partida',
    'origen-usuario-partida-select',
    'informacion_origen_usuario_Label_partida',
    'modal-body-content-usuario-partida'
  );
  configurarModalOrigenUsuario(
    'informacion_origen_usuario_destino',
    'origen-usuario-destino-select',
    'informacion_origen_usuario_Label_destino',
    'modal-body-content-usuario-destino'
  );
}

function GMS_a_decimal(grados, minutos, segundos) {
  // Convertir minutos y segundos a grados decimales
  const decimalMinutos = minutos / 60;
  const decimalSegundos = segundos / 3600;

  // Sumar los grados decimales
  const grados_decimales = grados + decimalMinutos + decimalSegundos;

  return grados_decimales;
}


function decimal_a_GMS(coordenada) {
  //sacar valor absoluto
  var absolute = Math.abs(coordenada);
  var grados = Math.floor(absolute);
  var minutos_p = (absolute - grados) * 60;
  var minutos = Math.floor(minutos_p);
  // Mantener suficiente precision visual para no ocultar diferencias submilimetricas.
  var segundos = parseFloat(((minutos_p - minutos) * 60).toFixed(8));

  // El redondeo de segundos puede llegar a 60 (p.ej. 4.35° -> "20' 60,00000000""
  // en vez de "21' 0""); si pasa, se acarrea a minutos y, si hace falta, a grados.
  if (segundos >= 60) {
    segundos -= 60;
    minutos += 1;
  }
  if (minutos >= 60) {
    minutos -= 60;
    grados += 1;
  }

  return {
    grados: grados,
    minutos: minutos,
    segundos: segundos
  }
}

//devuelve el origen segun la longitud
async function origen_gauss_kruger(longitud, sist_refe) {

  var bogota, este_central, este_este, oeste, oeste_oeste, insular;

  if (sist_refe == 'BOGOTÁ') {
    bogota = -74.0809166666667;
    este_central = -71.0809166666667;
    este_este = -68.0809166666667;
    oeste = -77.0809166666667;
    oeste_oeste = -80.0809166666667;
    insular = -83.0809166666667;
  } else {
    bogota = -74.0775079166667;
    este_central = -71.0775079166667;
    este_este = -68.0775079166667;
    oeste = -77.0775079166667;
    oeste_oeste = -80.0775079166667;
    insular = -83.0775079166667;
  }


  /*
  Para cada origen se tiene 3 grados
  */

  var origen = "";

  if (longitud < insular + 1.5 && longitud >= insular - 1.5) {
    origen = "Insular"
  }
  else if (longitud < oeste_oeste + 1.5 && longitud >= oeste_oeste - 1.5) {
    origen = "Oeste-oeste"
  } else if (longitud < oeste + 1.5 && longitud >= oeste - 1.5) {
    origen = "Oeste"
  } else if (longitud < bogota + 1.5 && longitud >= bogota - 1.5) {
    origen = "Central"
  }
  else if (longitud < este_central + 1.5 && longitud >= este_central - 1.5) {
    origen = "Este"
  }
  else if (longitud < este_este + 1.5 && longitud >= este_este - 1.5) {
    origen = "Este-este"
  } else {
    return "El origen no se encuentra"
  }

  return origen;

}



//cambiar mapa segun datum coordenadas elegido
document.getElementById('datumBogotaLlegada').addEventListener('change', async function (event) {
 
  if(document.getElementById('datumBogotaLlegada').checked){
    map.mapaDatumBogota()
  }
  actualizarDisponibilidadTabsDestino();

});


document.getElementById('magnaSIRGASLlegada').addEventListener('change', async function (event) {
  if(document.getElementById('magnaSIRGASLlegada').checked){
    
    map.mapaDepartamentos()
  }
  actualizarDisponibilidadTabsDestino();

});

document.querySelectorAll('input[name="sistemaPartida"]').forEach(radio => {
  radio.addEventListener('change', actualizarDisponibilidadTabsDestino);
});

document.querySelectorAll('#myTabPartida button[data-bs-toggle="tab"]').forEach(tab => {
  tab.addEventListener('shown.bs.tab', actualizarDisponibilidadTabsDestino);
});

actualizarDisponibilidadTabsDestino();

//funcion donde se calculan todas las transformaciones y connversiones de coordenadas

// Campos obligatorios de cada pestaña de partida (id de la pestaña original).
const CAMPOS_PARTIDA = {
  'elipsoidal-tab-partida': ['latitud-grados-partida', 'latitud-minutos-partida', 'latitud-segundos-partida',
    'longitud-grados-partida', 'longitud-minutos-partida', 'longitud-segundos-partida'],
  'elipsoidal-decimal-tab-partida': ['latitud-decimal-partida', 'longitud-decimal-partida'],
  'origen-nacional-tab-partida': ['norte-partida', 'este-partida'],
  'geocentrica-tab-partida': ['x-partida', 'y-partida', 'z-partida'],
  'plana-cartesiana-tab-partida': ['norte-pc-partida', 'este-pc-partida'],
  'utm-tab-partida': ['norte-utm-partida', 'este-utm-partida', 'huso-partida'],
  'gauss-kruger-tab-partida': ['norte-gk-partida', 'este-gk-partida'],
  'origen-usuario-tab-partida': ['norte-ou-partida', 'este-ou-partida'],
};

// Marca los campos vacíos o no numéricos de la pestaña de partida. Devuelve
// false si falta alguno, para no calcular con NaN.
function validarCamposPartida(tabPartidaId) {
  const faltantes = (CAMPOS_PARTIDA[tabPartidaId] || []).filter(id => {
    const el = document.getElementById(id);
    return el && !Number.isFinite(parseNumero(el.value));
  });
  faltantes.forEach(id => document.getElementById(id).classList.add('ct-input-error'));
  if (faltantes.length) {
    const primero = document.getElementById(faltantes[0]);
    if (primero) primero.focus();
    avisoCalculo('Faltan datos de partida o no son numéricos. Revise los campos marcados.');
    return false;
  }
  return true;
}

function avisoCalculo(mensaje) {
  if (window.msNotify) window.msNotify(mensaje, 'error');
  else alert(mensaje);
}

// Al escribir en un campo marcado, se quita la marca de error.
document.addEventListener('input', (e) => {
  if (e.target && e.target.classList && e.target.classList.contains('ct-input-error')) {
    e.target.classList.remove('ct-input-error');
  }
});

let calculoEnCurso = false;
document.getElementById("calcular_trans_cover").addEventListener("click", async function () {
  if (calculoEnCurso) return;
  calculoEnCurso = true;
  try {
    await calcularConversion();
  } catch (error) {
    // Antes la excepción quedaba sin capturar y el usuario no veía nada.
    console.error('Error en la conversión:', error);
    avisoCalculo('No se pudo calcular: ' + ((error && error.message) || error));
  } finally {
    calculoEnCurso = false;
  }
});

// ── Ondulación geoidal del punto calculado ─────────────────────────────
// Punto curvilíneo de partida del último cálculo (φ, λ en el sistema de
// partida; h elipsoidal si el usuario la ingresó o si viene de geocéntricas).
let puntoPartida = null;
let sistemaPuntoPartida = null;
let alturaPartidaConocida = false;

const ALTURA_PARTIDA = {
  'elipsoidal-tab-partida': 'altura-partida-elipsoidal',
  'elipsoidal-decimal-tab-partida': 'altura-partida-elipsoidal-decimal',
  'origen-nacional-tab-partida': 'altura-partida-origen-nacional',
  'plana-cartesiana-tab-partida': 'altura-partida-plana-cartesiana',
  'origen-usuario-tab-partida': 'altura-partida-origen-usuario',
  'utm-tab-partida': 'altura-partida-utm',
  'gauss-kruger-tab-partida': 'altura-partida-gauss-kruger',
};

function registrarPuntoPartida(cc) {
  puntoPartida = { phi: cc.phi, lambda: cc.lambda, h: cc.h };
  map.agregarPuntoSecuencial(cc.phi, cc.lambda);
}

const ALTURA_DESTINO = {
  'elipsoidal-tab-destino': 'altura-destino-elipsoidal',
  'elipsoidal-decimal-tab-destino': 'altura-destino-elipsoidal-decimal',
  'origen-nacional-tab-destino': 'altura-destino-origen-nacional',
  'plana-cartesiana-tab-destino': 'altura-destino-plana-cartesiana',
  'origen-usuario-tab-destino': 'altura-destino-origen-usuario',
  'utm-tab-destino': 'altura-destino-utm',
  'gauss-kruger-tab-destino': 'altura-destino-gauss-kruger',
};

// ── Campos de altura según la combinación, como la 7.0.1 ─────────────────
// Partida: la altura elipsoidal h se pide (requerida) solo con destino
// geocéntrico, porque X, Y, Z dependen de h. Con datums distintos (Bogotá ↔
// MAGNA-SIRGAS) se ofrece como opcional (decisión de Michael, 2026-11-25): vacía
// se calcula con h = 0, igual que la 7.0.1; con su valor la transformación es más
// exacta (Tunja 47,5 cm, Bogotá 20,3 cm de diferencia horizontal).
// Destino: con partida geocéntrica se muestra la h que resulta.
// En los demás casos solo se piden coordenadas.
// Una altura que deja de pedirse se vacía, para que no entre oculta en el cálculo.
function actualizarAlturasVisibles() {
  const activo = (sel) => { const t = document.querySelector(sel + ' .nav-link.active'); return t ? t.id : null; };
  const p = activo('#myTabPartida'), d = activo('#myTabDestino');
  const cambiaDatum = !sistemasReferenciaIguales();
  Object.entries(ALTURA_PARTIDA).forEach(([tab, id]) => {
    const div = document.getElementById('div-' + id);
    if (!div) return;
    const requerida = tab === p && d === 'geocentrica-tab-destino';
    const opcional = tab === p && !requerida && cambiaDatum;
    div.hidden = !(requerida || opcional);
    const marca = div.querySelector('.ct-altura-opc');
    if (marca) marca.hidden = !opcional;
    if (div.hidden) {
      const el = document.getElementById(id);
      if (el) { el.value = ''; el.classList.remove('ct-input-error'); }
    }
  });
  Object.entries(ALTURA_DESTINO).forEach(([tab, id]) => {
    const div = document.getElementById('div-' + id);
    if (div) div.hidden = !(tab === d && p === 'geocentrica-tab-partida');
  });
}

function ocultarGeoide() {
  const caja = document.getElementById('ct-geoide');
  if (caja) caja.hidden = true;
  const todos = document.getElementById('ct-todos');
  if (todos) todos.hidden = true;
}

// ── El punto en todos los sistemas ────────────────────────────────────
// Usa las mismas funciones que las pestañas (src/nucleo/todos.js), en el
// sistema de referencia de partida, para copiar el punto completo a la
// planilla sin recalcular pestaña por pestaña.
const { todosLosSistemas } = require('../nucleo/todos.js');

async function mostrarTodos() {
  const caja = document.getElementById('ct-todos');
  if (!caja || !puntoPartida || !sistemaPuntoPartida) return;
  const poner = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const conAltura = alturaPartidaConocida && Number.isFinite(puntoPartida.h);
  const r = await todosLosSistemas(puntoPartida, sistemaPuntoPartida, { conAltura });
  const g = r.geograficas;
  poner('ct-todos-lat', formatoNumero(g.phi, DECIMALES_CURVILINEAS_DECIMALES));
  poner('ct-todos-lon', formatoNumero(g.lambda, DECIMALES_CURVILINEAS_DECIMALES));
  poner('ct-todos-lat-dms', formatoDMS(Math.abs(g.phi), 8, g.phi >= 0 ? 'N' : 'S'));
  poner('ct-todos-lon-dms', formatoDMS(Math.abs(g.lambda), 8, g.lambda >= 0 ? 'E' : 'W'));
  poner('ct-todos-h', conAltura ? formatoNumero(g.h, 6) : '');
  const filaH = document.getElementById('ct-todos-h').closest('.ms-dato');
  if (filaH) filaH.hidden = !conAltura;
  poner('ct-todos-on-n', formatoNumero(r.origenNacional.norte, 6));
  poner('ct-todos-on-e', formatoNumero(r.origenNacional.este, 6));
  poner('ct-todos-gk-n', r.gaussKruger ? formatoNumero(r.gaussKruger.norte, 6) : '');
  poner('ct-todos-gk-e', r.gaussKruger ? formatoNumero(r.gaussKruger.este, 6) : '');
  poner('ct-todos-gk-o', r.gaussKruger ? r.gaussKruger.origen : 'Fuera de los orígenes');
  poner('ct-todos-utm-n', formatoNumero(r.utm.norte, 6));
  poner('ct-todos-utm-e', formatoNumero(r.utm.este, 6));
  poner('ct-todos-utm-z', r.utm.zona);
  poner('ct-todos-x', r.geocentricas ? formatoNumero(r.geocentricas.X, 6) : '');
  poner('ct-todos-y', r.geocentricas ? formatoNumero(r.geocentricas.Y, 6) : '');
  poner('ct-todos-z', r.geocentricas ? formatoNumero(r.geocentricas.Z, 6) : '');
  document.getElementById('ct-todos-gk-titulo').textContent = r.gaussKruger ? r.gaussKruger.origen : 'fuera de los orígenes';
  document.getElementById('ct-todos-utm-titulo').textContent = r.utm.zona;
  document.getElementById('ct-todos-sistema').textContent = sistemaPuntoPartida + ' · calculado desde el punto de partida';
  document.getElementById('ct-todos-nota').textContent = conAltura
    ? ''
    : 'Sin altura elipsoidal h de partida no se muestran h, H ni geocéntricas.';
  await cargarDepartamentosPc();
  await actualizarPlanaCartesianaTodos();
  caja.hidden = false;
  // A media pantalla (columnas apiladas) los resultados quedan debajo del
  // formulario: se lleva la vista hasta ellos.
  if (window.innerWidth <= 1000) caja.scrollIntoView({ block: 'start', behavior: 'smooth' });
  // planilla.js agrega el punto a la lista de la sesión.
  document.dispatchEvent(new CustomEvent('ms:punto-calculado'));
}

function mostrarGeoide() {
  const caja = document.getElementById('ct-geoide');
  if (!caja || !puntoPartida || !sistemaPuntoPartida) return; // sin cálculo terminado
  const modelo = document.getElementById('ct-geoide-modelo').value || geoide.MODELO_DEFECTO;
  const def = geoide.MODELOS[modelo];
  const nota = document.getElementById('ct-geoide-nota');
  const valores = document.getElementById('ct-geoide-valores');
  const campoN = document.getElementById('ct-geoide-n');
  const campoH = document.getElementById('ct-geoide-h');
  document.getElementById('ct-geoide-titulo').textContent = 'Alturas';
  document.getElementById('ct-geoide-n-label').textContent = def.magnitud + ' ' + def.simbolo + ' (m)';
  document.getElementById('ct-geoide-h-label').textContent = def.altura + ' H = h − ' + def.simbolo + ' (m)';
  caja.hidden = false;
  nota.classList.remove('ct-geoide-aviso');
  campoN.value = '';
  campoH.value = '';
  mostrarOtroModelo(modelo);

  if (sistemaPuntoPartida !== 'MAGNA-SIRGAS') {
    valores.hidden = true;
    nota.classList.add('ct-geoide-aviso');
    nota.textContent = 'Los modelos geoidales están referidos a MAGNA-SIRGAS. Con partida en Datum BOGOTÁ no se calcula ' + def.simbolo + '.';
    return;
  }
  const r = geoide.ondulacion(puntoPartida.phi, puntoPartida.lambda, modelo);
  if (r.fueraDeGrilla) {
    valores.hidden = true;
    nota.classList.add('ct-geoide-aviso');
    const c = r.cobertura;
    nota.textContent = 'El punto está fuera de la grilla ' + modelo + ' (latitud ' + formatoNumero(c.minLat, 4) + ' a ' +
      formatoNumero(c.maxLat, 4) + ', longitud ' + formatoNumero(c.minLon, 4) + ' a ' + formatoNumero(c.maxLon, 4) + '). No se calcula ' + def.simbolo + '.';
    return;
  }
  valores.hidden = false;
  campoN.value = formatoNumero(r.valor, 4);
  // Sin h la fila de H no se muestra vacía (igual que la H del otro modelo).
  const filaH = campoH.closest('.ms-dato');
  if (filaH) filaH.hidden = !(alturaPartidaConocida && Number.isFinite(puntoPartida.h));
  if (alturaPartidaConocida && Number.isFinite(puntoPartida.h)) {
    campoH.value = formatoNumero(puntoPartida.h - r.valor, 4);
    nota.textContent = 'Modelo ' + modelo + ', interpolación bilineal en φ, λ del punto de partida.';
  } else {
    nota.textContent = 'H = h − ' + def.simbolo + ' necesita la altura elipsoidal h, que se pide con destino Geocéntricas. Modelo ' + modelo + '.';
  }
}

// ── Plana cartesiana en «todos los sistemas» ───────────────────────────
// Igual que la antigua pestaña de destino (curvilineas_a_planas_cartesianas
// con el id del origen), en el sistema de referencia del cálculo. Incluye los
// orígenes creados por el usuario.
function sistemaPlanaCartesiana() {
  return sistemaPuntoPartida || sistemaDesdeRadio('sistemaPartida', 'magnaSIRGASPartida');
}
let sistemaDepartamentosPc = null;

async function consultaOrigenesPc(sql, params) {
  const con = new conexion();
  try { await con.open(); return await con.getAll(sql, params); } finally { await con.close(); }
}

async function cargarDepartamentosPc() {
  const select = document.getElementById('ct-pc-departamento');
  const sistema = sistemaPlanaCartesiana();
  if (!select || sistema === sistemaDepartamentosPc) return;
  sistemaDepartamentosPc = sistema;
  const anterior = select.value;
  select.innerHTML = '<option value="">Seleccione departamento</option>';
  const filas = await consultaOrigenesPc(
    "select DISTINCT d.id, d.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where sr.nombre = ? order by d.nombre asc",
    [sistema]);
  filas.forEach(f => select.add(new Option(f.nombre, f.id)));
  if ([...select.options].some(o => o.value === anterior)) select.value = anterior;
  await cargarOrigenesPc();
}

// Datos del origen aplicado: falsos norte y este y plano de proyección.
function datosOrigenPc(o) {
  const partes = [];
  if (Number.isFinite(Number(o.norte)) && o.norte !== null) partes.push('N0 ' + formatoNumero(Number(o.norte), 3));
  if (Number.isFinite(Number(o.este)) && o.este !== null) partes.push('E0 ' + formatoNumero(Number(o.este), 3));
  if (o.plano_proyeccion !== null && o.plano_proyeccion !== undefined && o.plano_proyeccion !== '') partes.push('PP ' + formatoNumero(Number(o.plano_proyeccion), 0) + ' m');
  return partes.join(' · ');
}
function nombreOrigenPc(o) {
  const base = String(o.detalle || o.municipio || '').trim();
  const corr = String(o.corregimiento || '').trim();
  return corr && !base.toUpperCase().includes(corr.toUpperCase()) ? base + ' - ' + corr : base;
}
async function cargarOrigenesPc() {
  const select = document.getElementById('ct-pc-origen');
  const dep = document.getElementById('ct-pc-departamento').value;
  const sistema = sistemaPlanaCartesiana();
  const anterior = select.value;
  select.innerHTML = '<option value="">Seleccione origen</option>';
  if (dep) {
    const filas = await consultaOrigenesPc(
      // Etiqueta común a todos los módulos (src/db/etiqueta_origen.js): añade [N | plano | id] solo si el nombre se repite.
      "select o.id, m.nombre as municipio, " + ETIQUETA_ORIGEN_SQL + " as detalle, o.descripcion from origen_cartografico o inner join municipio m on m.id = o.fk_municipio inner join sistema_referencia s on s.id = o.fk_sistema where m.fk_departamento = ? and s.nombre = ? order by m.nombre, o.detalle, o.id",
      [String(dep), sistema]);
    const grupo = document.createElement('optgroup');
    grupo.label = 'Orígenes IGAC';
    filas.forEach(fila => {
      const op = new Option(fila.detalle || fila.municipio, fila.id);
      if (fila.descripcion) op.title = fila.descripcion;
      grupo.appendChild(op);
    });
    select.appendChild(grupo);
  }
  try {
    require('../view/controller/origen_cartesiano_ui.js').cargarOrigenesUsuarioEnSelect(select, sistema);
  } catch (e) { console.error('No se pudieron cargar los orígenes del usuario:', e); }
  if ([...select.options].some(o => o.value === anterior)) select.value = anterior;
}

async function actualizarPlanaCartesianaTodos() {
  const poner = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const idOrigen = document.getElementById('ct-pc-origen').value;
  if (!puntoPartida || !idOrigen) { poner('ct-pc-n', ''); poner('ct-pc-e', ''); poner('ct-pc-o', ''); return; }
  const h = Number.isFinite(puntoPartida.h) ? puntoPartida.h : 0;
  const pc = await curvilineas_a_planas_cartesianas(new coord_curvilineas(puntoPartida.phi, puntoPartida.lambda, h), sistemaPuntoPartida, idOrigen);
  poner('ct-pc-n', pc ? formatoNumero(pc.norte, 6) : '');
  poner('ct-pc-e', pc ? formatoNumero(pc.este, 6) : '');
  // Origen aplicado completo, para que el resultado quede trazable.
  let texto = '';
  if (pc) {
    try {
      const o = await require('../view/controller/origen_cartesiano_ui.js').obtenerDetalleOrigenCartesiano(idOrigen);
      if (o) texto = [nombreOrigenPc(o), datosOrigenPc(o), o.usuario ? 'creado por el usuario' : 'id ' + o.id].filter(Boolean).join(' · ');
    } catch (e) { console.error('No se pudo leer el origen:', e); }
    if (!texto) texto = 'id ' + idOrigen;
  }
  poner('ct-pc-o', texto);
  const caja = document.getElementById('ct-pc-o');
  if (caja && texto) { caja.style.height = 'auto'; caja.style.height = caja.scrollHeight + 'px'; }
}

(function iniciarPlanaCartesianaTodos() {
  const dep = document.getElementById('ct-pc-departamento');
  const org = document.getElementById('ct-pc-origen');
  if (!dep || !org) return;
  dep.addEventListener('change', () => cargarOrigenesPc().then(actualizarPlanaCartesianaTodos).catch(e => console.error(e)));
  org.addEventListener('change', () => actualizarPlanaCartesianaTodos().catch(e => console.error(e)));
  cargarDepartamentosPc().catch(e => console.error(e));
})();

// El modelo que no está elegido en la lista, para ver ζ y N de una vez.
function mostrarOtroModelo(modelo) {
  const caja = document.getElementById('ct-geoide-otro');
  if (!caja) return;
  caja.hidden = true;
  const otro = Object.keys(geoide.MODELOS).find(m => m !== modelo);
  if (!otro || sistemaPuntoPartida !== 'MAGNA-SIRGAS') return;
  const r = geoide.ondulacion(puntoPartida.phi, puntoPartida.lambda, otro);
  if (r.fueraDeGrilla) return;
  const def = geoide.MODELOS[otro];
  document.getElementById('ct-geoide-otro-n-label').textContent = def.simbolo + ' ' + otro + ' (m)';
  document.getElementById('ct-geoide-otro-n').value = formatoNumero(r.valor, 4);
  const conH = alturaPartidaConocida && Number.isFinite(puntoPartida.h);
  document.getElementById('ct-geoide-otro-h-fila').hidden = !conH;
  document.getElementById('ct-geoide-otro-h-label').textContent = def.altura + ' H ' + otro + ' (m)';
  document.getElementById('ct-geoide-otro-h').value = conH ? formatoNumero(puntoPartida.h - r.valor, 4) : '';
  caja.hidden = false;
}

async function calcularConversion() {
  const sistemaPartidaActivo = document.querySelector('input[name="sistemaPartida"]:checked');
  const sistemaLlegadaActivo = document.querySelector('input[name="sistemaLlegada"]:checked');
  const myTabPartida = document.getElementById("myTabPartida");
  const myTabDestino = document.getElementById("myTabDestino");

  // Captura el id de la pestaña actualmente activa
  const activeTabPartida = document.querySelector("#myTabPartida .nav-link.active");
  const activeTabLlegada = document.querySelector("#myTabDestino .nav-link.active");

  let activeTabPartidaId = activeTabPartida ? activeTabPartida.id : null;
  let activeTabLlegadaId = activeTabLlegada ? activeTabLlegada.id : null;
  const activeTabPartidaOriginalId = activeTabPartidaId;
  const activeTabLlegadaOriginalId = activeTabLlegadaId;

  const transformacionRedundante = sistemasReferenciaIguales()
    && TAB_DESTINO_EQUIVALENTE[activeTabPartidaId] === activeTabLlegadaId;
  const transformacionPlanaAGeocentricaBloqueada = TABS_PLANAS_A_GEOCENTRICA_BLOQUEADAS.has(activeTabPartidaId)
    && activeTabLlegadaId === 'geocentrica-tab-destino';
  if (transformacionRedundante || transformacionPlanaAGeocentricaBloqueada) {
    actualizarDisponibilidadTabsDestino();
    return;
  }




  if (activeTabPartidaId) {

    console.log("Botón sistema partida:", sistemaPartidaActivo.id);
    console.log("Botón sistema llegada:", sistemaLlegadaActivo.id);
    console.log("tab seleccionado partida:", activeTabPartidaId);
    console.log("tab seleccionado llegada:", activeTabLlegadaId);
    /*
    ---------------------------------------------
    INICIO DE ENVIO DE COORDENADAS ELIPSOIDALES
    ----------------------------------------------
    */
   

    var sist_refe = sistemaPartidaActivo.id == 'magnaSIRGASPartida' ? 'MAGNA-SIRGAS' : 'BOGOTÁ'
    ocultarPuente();
    ocultarOrigen();
    actualizarCalificadoresDestino(null);
    limpiarErroresAltura();
    puntoPartida = null;
    sistemaPuntoPartida = null;
    ocultarGeoide();
    if (!validarCamposPartida(activeTabPartidaOriginalId)) return;
    if (!validarOrigenUsuarioSeleccionado(activeTabPartidaOriginalId, activeTabLlegadaOriginalId)) return;
    sincronizarOrigenUsuarioConPlanas(activeTabPartidaOriginalId, activeTabLlegadaOriginalId);
    activeTabPartidaId = normalizarTabPartidaCalculo(activeTabPartidaId);
    activeTabLlegadaId = normalizarTabDestinoCalculo(activeTabLlegadaId);
    if (activeTabLlegadaId == 'geocentrica-tab-destino' && activeTabPartidaId != 'geocentrica-tab-partida') {
      if (!validarAlturaGeocentric(activeTabPartidaOriginalId)) return;
    }




    // Datums distintos: transformación regional Bogotá ↔ MAGNA-SIRGAS (camino aparte;
    // con el mismo datum el cálculo sigue exactamente como antes).
    mostrarRegionDatum('');
    if (!sistemasReferenciaIguales()) {
      const sistLlegada = sistemaDesdeRadio('sistemaLlegada', 'magnaSIRGASLlegada');
      await calcularConTransformacionDatum(activeTabPartidaId, activeTabLlegadaId, activeTabPartidaOriginalId, activeTabLlegadaOriginalId, sist_refe, sistLlegada);
      return;
    }

    if (activeTabPartidaId == 'elipsoidal-tab-partida') {
      if (!validarSexagesimalPartida()) { avisoCalculo('Revise los campos marcados en la coordenada de partida.'); if (window.msEnfocarError) window.msEnfocarError(); return; }
      //captura de latitud
      var latitud_grados_partida = parseInt(document.getElementById('latitud-grados-partida').value);
      var latitud_minutos_partida = parseInt(document.getElementById('latitud-minutos-partida').value);
      var latitud_segundos_partida = parseNumero(document.getElementById('latitud-segundos-partida').value);
      var hemisferio_latitud = document.getElementById('latitud-hemisferio-partida').value;
      //captura longitud
      var longitud_grados_partida = parseInt(document.getElementById('longitud-grados-partida').value);
      var longitud_minutos_partida = parseInt(document.getElementById('longitud-minutos-partida').value);
      var longitud_segundos_partida = parseNumero(document.getElementById('longitud-segundos-partida').value);
      var hemisferio_longitud = document.getElementById('longitud-hemisferio-partida').value;

      //captura altura

      var altura = parseNumero(document.getElementById('altura-partida-elipsoidal').value) || 0;


      //convertir en formato decimal

      var lat_par = GMS_a_decimal(latitud_grados_partida, latitud_minutos_partida, latitud_segundos_partida);
      var long_par = GMS_a_decimal(longitud_grados_partida, longitud_minutos_partida, longitud_segundos_partida);



      if (hemisferio_latitud == 'S') {
        lat_par = lat_par * -1;
      }
      if (hemisferio_longitud == 'W') {
        long_par = long_par * -1;
      }


      var c_cc = new coord_curvilineas(lat_par, long_par, altura);

      registrarPuntoPartida(c_cc);


      //seccion de envio de datos de elipsoidales sexagesimal
      if (activeTabLlegadaId == 'elipsoidal-tab-destino') {

        console.log(c_cc)

        if (c_cc.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc.phi).grados, 0);
        document.getElementById('latitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc.phi).minutos, 0);
        document.getElementById('latitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc.phi).segundos, 8);
        document.getElementById('longitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc.lambda).grados, 0);
        document.getElementById('longitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc.lambda).minutos, 0);
        document.getElementById('longitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc.lambda).segundos, 8);


      } else if (activeTabLlegadaId == 'elipsoidal-decimal-tab-destino') {


        if (c_cc.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-decimal-destino').value = formatoNumero(c_cc.phi, DECIMALES_CURVILINEAS_DECIMALES);
        document.getElementById('longitud-decimal-destino').value = formatoNumero(c_cc.lambda, DECIMALES_CURVILINEAS_DECIMALES);



      } else if (activeTabLlegadaId == 'origen-nacional-tab-destino') {
        //llamamos los valores del origen nacional
        let on = await origen_nacional(sist_refe);
        //mandamos valores para la conversion
        let coord_respuesta = await curvilineas_a_planas(c_cc, on, sist_refe);

        var c_on = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);

        //este espacio esta destinado para la transformacion

        document.getElementById('norte-destino').value = formatoNumero(c_on.norte, 6);
        document.getElementById('este-destino').value = formatoNumero(c_on.este, 6);
        //guardar valor de altura mas adelante



      } else if (activeTabLlegadaId == 'utm-tab-destino') {
        //coordenadas de origen UTM
        let utmc = await origen_UTM(c_cc);
        //mandamos valores para conversion
        let coord_respuesta = await curvilineas_a_planas(c_cc, utmc, sist_refe);

        var c_utm = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
        document.getElementById('norte-utm-destino').value = formatoNumero(c_utm.norte, 6);
        document.getElementById('este-utm-destino').value = formatoNumero(c_utm.este, 6);
        document.getElementById('huso-destino').value = utmc.nombre;


      } else if (activeTabLlegadaId == 'geocentrica-tab-destino') {
        let coord_respuesta = await curvilineas_a_geocentricas(c_cc, sist_refe);
        var c_geo = new coord_geocentricas(coord_respuesta.X, coord_respuesta.Y, coord_respuesta.Z)
        document.getElementById('x-destino').value = formatoNumero(c_geo.X, 6);
        document.getElementById('y-destino').value = formatoNumero(c_geo.Y, 6);
        document.getElementById('z-destino').value = formatoNumero(c_geo.Z, 6);



      } else if (activeTabLlegadaId == 'plana-cartesiana-tab-destino') {

        var origen_cartesiano = document.getElementById('detalle-planas-destino').value;

        if (origen_cartesiano == 'defecto') {
          alert('Debes escoger un origen cartesiano');
        } else {
          let coord_respuesta = await curvilineas_a_planas_cartesianas(c_cc, sist_refe, origen_cartesiano);
          var c_p = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
          document.getElementById('norte-pc-destino').value = formatoNumero(c_p.norte, 6);
          document.getElementById('este-pc-destino').value = formatoNumero(c_p.este, 6);
          document.getElementById('altura-destino-plana-cartesiana').value = formatoNumero(c_p.h, 6);
        }


      } else if (activeTabLlegadaId == 'gauss-kruger-tab-destino') {
        //coordenadas origen gauss, se llama el nombre del origen
        var origen_gauss = await origen_gauss_kruger(c_cc.lambda, sist_refe);
        //se llaman los parametros de origen segun el nombre del origen
        var o = await gauss_kruger(origen_gauss, sist_refe);

        let coord_respuesta = await curvilineas_a_planas(c_cc, o, sist_refe);
        var c_pgk = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);

        document.getElementById('norte-gk-destino').value = formatoNumero(c_pgk.norte, 6);
        document.getElementById('este-gk-destino').value = formatoNumero(c_pgk.este, 6);
        // document.getElementById('altura-destino-gauss-kruger').value = formatoNumero(c_pgk.h, 6);
        document.getElementById('origen-gauss-destino').value = origen_gauss;


      }

    }
    /*
   ---------------------------------------------
   INICIO DE ENVIO DE COORDENADAS ELIPSOIDALES DECIMALES
   ----------------------------------------------
   */
    else if (activeTabPartidaId == 'elipsoidal-decimal-tab-partida') {
      // captura de latitud y longitud
      var latitud_decimal_partida = parseNumero(document.getElementById('latitud-decimal-partida').value);
      var longitud_decimal_partida = parseNumero(document.getElementById('longitud-decimal-partida').value);
      var altura = parseNumero(document.getElementById('altura-partida-elipsoidal-decimal').value) || 0;

      var c_cc = new coord_curvilineas(latitud_decimal_partida, longitud_decimal_partida, altura);

      registrarPuntoPartida(c_cc);


      if (activeTabLlegadaId == 'elipsoidal-tab-destino') {

       


        var c_cc_r = new coord_curvilineas(c_cc.phi, c_cc.lambda, c_cc.h);

        if (c_cc_r.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc_r.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).grados, 0);
        document.getElementById('latitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).minutos, 0);
        document.getElementById('latitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).segundos, 8);
        document.getElementById('longitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).grados, 0);
        document.getElementById('longitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).minutos, 0);
        document.getElementById('longitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).segundos, 8);


      } else if (activeTabLlegadaId == 'elipsoidal-decimal-tab-destino') {


        if (c_cc.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-decimal-destino').value = formatoNumero(c_cc.phi, DECIMALES_CURVILINEAS_DECIMALES);
        document.getElementById('longitud-decimal-destino').value = formatoNumero(c_cc.lambda, DECIMALES_CURVILINEAS_DECIMALES);

      } else if (activeTabLlegadaId == 'origen-nacional-tab-destino') {
        //llamamos los valores del origen nacional
        let on = await origen_nacional(sist_refe);
        //mandamos valores para la conversion
        let coord_respuesta = await curvilineas_a_planas(c_cc, on, sist_refe);
        var c_on = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);

        document.getElementById('norte-destino').value = formatoNumero(c_on.norte, 6);
        document.getElementById('este-destino').value = formatoNumero(c_on.este, 6);
        //guardar valor de altura mas adelante

      } else if (activeTabLlegadaId == 'utm-tab-destino') {
        //coordenadas de origen UTM
        let utmc = await origen_UTM(c_cc);
        //mandamos valores para conversion
        let coord_respuesta = await curvilineas_a_planas(c_cc, utmc, sist_refe);

        var c_utm = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
        document.getElementById('norte-utm-destino').value = formatoNumero(c_utm.norte, 6);
        document.getElementById('este-utm-destino').value = formatoNumero(c_utm.este, 6);
        document.getElementById('huso-destino').value = utmc.nombre;


      } else if (activeTabLlegadaId == 'geocentrica-tab-destino') {

        let coord_respuesta = await curvilineas_a_geocentricas(c_cc, sist_refe);
        var c_geo = new coord_geocentricas(coord_respuesta.X, coord_respuesta.Y, coord_respuesta.Z)
        document.getElementById('x-destino').value = formatoNumero(c_geo.X, 6);
        document.getElementById('y-destino').value = formatoNumero(c_geo.Y, 6);
        document.getElementById('z-destino').value = formatoNumero(c_geo.Z, 6);




      } else if (activeTabLlegadaId == 'plana-cartesiana-tab-destino') {
        var origen_cartesiano = document.getElementById('detalle-planas-destino').value;
        console.log('dentro de coordenadas elipsoidales decimales ', origen_cartesiano)
        if (origen_cartesiano == 'defecto') {
          alert('Debes escoger un origen cartesiano');
        } else {
          let coord_respuesta = await curvilineas_a_planas_cartesianas(c_cc, sist_refe, origen_cartesiano);
          var c_p = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
          document.getElementById('norte-pc-destino').value = formatoNumero(c_p.norte, 6);
          document.getElementById('este-pc-destino').value = formatoNumero(c_p.este, 6);
          document.getElementById('altura-destino-plana-cartesiana').value = formatoNumero(c_p.h, 6);
        }

      } else if (activeTabLlegadaId == 'gauss-kruger-tab-destino') {
        //coordenadas origen gauss, se llama el nombre del origen
        var origen_gauss = await origen_gauss_kruger(c_cc.lambda, sist_refe);
        //se llaman los parametros de origen segun el nombre del origen
        var o = await gauss_kruger(origen_gauss, sist_refe);

        let coord_respuesta = await curvilineas_a_planas(c_cc, o, sist_refe);
        var c_pgk = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);

        document.getElementById('norte-gk-destino').value = formatoNumero(c_pgk.norte, 6);
        document.getElementById('este-gk-destino').value = formatoNumero(c_pgk.este, 6);
        // document.getElementById('altura-destino-gauss-kruger').value = formatoNumero(c_pgk.h, 6);
        document.getElementById('origen-gauss-destino').value = origen_gauss;


      }
    }
    /*
  ---------------------------------------------
  INICIO DE ENVIO DE COORDENADAS ORIGEN NACIONAL
  ----------------------------------------------
  */
    else if (activeTabPartidaId == 'origen-nacional-tab-partida') {

      //captura de norte, este y altura
      var norte_partida = parseNumeroFormateado(document.getElementById('norte-partida').value);
      var este_partida = parseNumeroFormateado(document.getElementById('este-partida').value);
      var altura = parseNumero(document.getElementById('altura-partida-origen-nacional').value) || 0;


      var c_on = new coord_planas(norte_partida, este_partida, altura);
      //llamamos los valores del origen nacional
      let on = await origen_nacional(sist_refe);

      let coord_respuesta_m = await planas_a_curvilineas(c_on, on, sist_refe);
      var c_cc_m = new coord_curvilineas(coord_respuesta_m.phi, coord_respuesta_m.lambda, coord_respuesta_m.h);

      registrarPuntoPartida(c_cc_m);

      if (activeTabLlegadaId == 'elipsoidal-tab-destino') {



        let coord_respuesta = await planas_a_curvilineas(c_on, on, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);

        if (c_cc_r.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc_r.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).grados, 0);
        document.getElementById('latitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).minutos, 0);
        document.getElementById('latitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).segundos, 8);
        document.getElementById('longitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).grados, 0);
        document.getElementById('longitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).minutos, 0);
        document.getElementById('longitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).segundos, 8);


      } else if (activeTabLlegadaId == 'elipsoidal-decimal-tab-destino') {

        let coord_respuesta = await planas_a_curvilineas(c_on, on, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);

        if (c_cc_r.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc_r.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-decimal-destino').value = formatoNumero(c_cc_r.phi, DECIMALES_CURVILINEAS_DECIMALES);
        document.getElementById('longitud-decimal-destino').value = formatoNumero(c_cc_r.lambda, DECIMALES_CURVILINEAS_DECIMALES);


      } else if (activeTabLlegadaId == 'origen-nacional-tab-destino') {

        document.getElementById('norte-destino').value = formatoNumero(c_on.norte, 6);
        document.getElementById('este-destino').value = formatoNumero(c_on.este, 6);

      } else if (activeTabLlegadaId == 'utm-tab-destino') {

        //origen nacional a curvilineas

        let on_a_cc = await planas_a_curvilineas(c_on, on, sist_refe);

        var c_cc_r = new coord_curvilineas(on_a_cc.phi, on_a_cc.lambda, on_a_cc.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);

        //coordenadas origen utm
        let utmc = await origen_UTM(c_cc_r);



        let coord_respuesta = await curvilineas_a_planas(c_cc_r, utmc, sist_refe);


        var c_utm = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
        document.getElementById('norte-utm-destino').value = formatoNumero(c_utm.norte, 6);
        document.getElementById('este-utm-destino').value = formatoNumero(c_utm.este, 6);
        document.getElementById('huso-destino').value = utmc.nombre;




      } else if (activeTabLlegadaId == 'geocentrica-tab-destino') {
        //origen nacional a curvilineas
        let on_a_cc = await planas_a_curvilineas(c_on, on, sist_refe);

        var c_cc_r = new coord_curvilineas(on_a_cc.phi, on_a_cc.lambda, on_a_cc.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);

        //de curvilineas a geocentricas
        let coord_respuesta = await curvilineas_a_geocentricas(c_cc_r, sist_refe);
        var c_geo = new coord_geocentricas(coord_respuesta.X, coord_respuesta.Y, coord_respuesta.Z)
        document.getElementById('x-destino').value = formatoNumero(c_geo.X, 6);
        document.getElementById('y-destino').value = formatoNumero(c_geo.Y, 6);
        document.getElementById('z-destino').value = formatoNumero(c_geo.Z, 6);



      } else if (activeTabLlegadaId == 'plana-cartesiana-tab-destino') {


        var origen_cartesiano = document.getElementById('detalle-planas-destino').value;

        if (origen_cartesiano == 'defecto') {
          alert('Debes escoger un origen cartesiano');
        } else {
          mostrarPuente(c_cc_m.phi, c_cc_m.lambda, c_cc_m.h);
          let coord_respuesta = await curvilineas_a_planas_cartesianas(c_cc_m, sist_refe, origen_cartesiano);
          var c_p = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
          document.getElementById('norte-pc-destino').value = formatoNumero(c_p.norte, 6);
          document.getElementById('este-pc-destino').value = formatoNumero(c_p.este, 6);
          document.getElementById('altura-destino-plana-cartesiana').value = formatoNumero(c_p.h, 6);
        }


      } else if (activeTabLlegadaId == 'gauss-kruger-tab-destino') {

        let on_a_cc = await planas_a_curvilineas(c_on, on, sist_refe);

        var c_cc_r = new coord_curvilineas(on_a_cc.phi, on_a_cc.lambda, on_a_cc.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);

        //coordenadas origen gauss, se llama el nombre del origen
        var origen_gauss = await origen_gauss_kruger(c_cc_r.lambda, sist_refe);
        //se llaman los parametros de origen segun el nombre del origen
        var o = await gauss_kruger(origen_gauss, sist_refe);

        let coord_respuesta = await curvilineas_a_planas(c_cc_r, o, sist_refe);
        var c_pgk = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);

        document.getElementById('norte-gk-destino').value = formatoNumero(c_pgk.norte, 6);
        document.getElementById('este-gk-destino').value = formatoNumero(c_pgk.este, 6);
        // document.getElementById('altura-destino-gauss-kruger').value = formatoNumero(c_pgk.h, 6);
        document.getElementById('origen-gauss-destino').value = origen_gauss;



      }

    }
    /*
  ---------------------------------------------
  INICIO DE ENVIO DE COORDENADAS GEOCENTRICA
  ----------------------------------------------
  */
    else if (activeTabPartidaId == 'geocentrica-tab-partida') {

      var x_partida = parseNumeroFormateado(document.getElementById('x-partida').value);
      var y_partida = parseNumeroFormateado(document.getElementById('y-partida').value);
      var z_partida = parseNumeroFormateado(document.getElementById('z-partida').value);

      var c_g = new coord_geocentricas(x_partida, y_partida, z_partida);

      var c_c_g = await geocentricas_a_curvilineas(c_g, sist_refe);

      var cc_g_r = new coord_curvilineas(c_c_g.phi, c_c_g.lambda, c_c_g.h);
      registrarPuntoPartida(cc_g_r);

      if (activeTabLlegadaId == 'elipsoidal-tab-destino') {


        let coord_respuesta = await geocentricas_a_curvilineas(c_g, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);

        if (c_cc_r.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc_r.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).grados, 0);
        document.getElementById('latitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).minutos, 0);
        document.getElementById('latitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).segundos, 8);
        document.getElementById('longitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).grados, 0);
        document.getElementById('longitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).minutos, 0);
        document.getElementById('longitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).segundos, 8);

        document.getElementById('altura-destino-elipsoidal').value = formatoNumero(c_cc_r.h, 6);

      } else if (activeTabLlegadaId == 'elipsoidal-decimal-tab-destino') {

        let coord_respuesta = await geocentricas_a_curvilineas(c_g, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);

        if (c_cc_r.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc_r.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-decimal-destino').value = formatoNumero(c_cc_r.phi, DECIMALES_CURVILINEAS_DECIMALES);
        document.getElementById('longitud-decimal-destino').value = formatoNumero(c_cc_r.lambda, DECIMALES_CURVILINEAS_DECIMALES);
        document.getElementById('altura-destino-elipsoidal-decimal').value = formatoNumero(c_cc_r.h, 6);


      } else if (activeTabLlegadaId == 'origen-nacional-tab-destino') {
        let on = await origen_nacional(sist_refe);
        //mandamos valores para la conversion

        let coord_r = await geocentricas_a_curvilineas(c_g, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_r.phi, coord_r.lambda, coord_r.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);

        let coord_respuesta = await curvilineas_a_planas(c_cc_r, on, sist_refe);
        var c_on = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);

        document.getElementById('norte-destino').value = formatoNumero(c_on.norte, 6);
        document.getElementById('este-destino').value = formatoNumero(c_on.este, 6);
        document.getElementById('altura-destino-origen-nacional').value = formatoNumero(c_on.h, 6);

      } else if (activeTabLlegadaId == 'utm-tab-destino') {

        //mandamos valores para conversion

        let coord_r = await geocentricas_a_curvilineas(c_g, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_r.phi, coord_r.lambda, coord_r.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);
        let utmc = await origen_UTM(c_cc_r);
        let coord_respuesta = await curvilineas_a_planas(c_cc_r, utmc, sist_refe);

        var c_utm = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
        document.getElementById('norte-utm-destino').value = formatoNumero(c_utm.norte, 6);
        document.getElementById('este-utm-destino').value = formatoNumero(c_utm.este, 6);
        document.getElementById('huso-destino').value = utmc.nombre;
        document.getElementById('altura-destino-utm').value = formatoNumero(c_utm.h, 6);


      } else if (activeTabLlegadaId == 'geocentrica-tab-destino') {

        document.getElementById('x-destino').value = formatoNumero(c_g.X, 6);
        document.getElementById('y-destino').value = formatoNumero(c_g.Y, 6);
        document.getElementById('z-destino').value = formatoNumero(c_g.Z, 6);



      } else if (activeTabLlegadaId == 'plana-cartesiana-tab-destino') {

        var origen_cartesiano = document.getElementById('detalle-planas-destino').value;

        if (origen_cartesiano == 'defecto') {
          alert('Debes escoger un origen cartesiano');
        } else {
          mostrarPuente(cc_g_r.phi, cc_g_r.lambda, cc_g_r.h);
          let coord_respuesta = await curvilineas_a_planas_cartesianas(cc_g_r, sist_refe, origen_cartesiano);
          var c_p = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
          document.getElementById('norte-pc-destino').value = formatoNumero(c_p.norte, 6);
          document.getElementById('este-pc-destino').value = formatoNumero(c_p.este, 6);
          document.getElementById('altura-destino-plana-cartesiana').value = formatoNumero(c_p.h, 6);
        }



      } else if (activeTabLlegadaId == 'gauss-kruger-tab-destino') {


        let coord_r = await geocentricas_a_curvilineas(c_g, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_r.phi, coord_r.lambda, coord_r.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);

        //coordenadas origen gauss, se llama el nombre del origen
        var origen_gauss = await origen_gauss_kruger(c_cc_r.lambda, sist_refe);
        //se llaman los parametros de origen segun el nombre del origen
        var o = await gauss_kruger(origen_gauss, sist_refe);

        let coord_respuesta = await curvilineas_a_planas(c_cc_r, o, sist_refe);
        var c_pgk = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);

        document.getElementById('norte-gk-destino').value = formatoNumero(c_pgk.norte, 6);
        document.getElementById('este-gk-destino').value = formatoNumero(c_pgk.este, 6);
        document.getElementById('altura-destino-gauss-kruger').value = formatoNumero(c_pgk.h, 6);
        document.getElementById('origen-gauss-destino').value = origen_gauss;
      }

    }
    /*
  ---------------------------------------------
  INICIO DE ENVIO DE COORDENADAS PLANA CARTESIANA
  ----------------------------------------------
  */
    else if (activeTabPartidaId == 'plana-cartesiana-tab-partida') {

      var norte_pc_partida = parseNumeroFormateado(document.getElementById('norte-pc-partida').value);
      var este_pc_partida = parseNumeroFormateado(document.getElementById('este-pc-partida').value);
      var altura_partida_plana_cartesiana = parseNumero(document.getElementById('altura-partida-plana-cartesiana').value) || 0;;

      var origen_cartesiano = document.getElementById('detalle-planas-partida').value;

      if (origen_cartesiano == 'defecto') {
        alert('Debes escoger un origen cartesiano');
      } 
      
      else {

        var c_p = new coord_planas(norte_pc_partida, este_pc_partida, altura_partida_plana_cartesiana);

        
        let c_cc_m = await planas_cartesianas_a_curvilineas(c_p, origen_cartesiano);
        console.log(c_p, origen_cartesiano, c_cc_m)
        var c_cc_r = new coord_curvilineas(c_cc_m.phi, c_cc_m.lambda, c_cc_m.h);

        console.log(c_cc_m, c_cc_r)

        registrarPuntoPartida(c_cc_r);


        if (activeTabLlegadaId == 'elipsoidal-tab-destino') {

          if (c_cc_r.phi < 0) {
            document.getElementById('latitud-hemisferio-destino').value = 'S'
          } else {
            document.getElementById('latitud-hemisferio-destino').value = 'N'
          }
          if (c_cc_r.lambda < 0) {
            document.getElementById('longitud-hemisferio-destino').value = 'W'
          } else {
            document.getElementById('longitud-hemisferio-destino').value = 'E'
          }

          document.getElementById('latitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).grados, 0);
          document.getElementById('latitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).minutos, 0);
          document.getElementById('latitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).segundos, 8);
          document.getElementById('longitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).grados, 0);
          document.getElementById('longitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).minutos, 0);
          document.getElementById('longitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).segundos, 8);

        } else if (activeTabLlegadaId == 'elipsoidal-decimal-tab-destino') {

          if (c_cc_r.phi < 0) {
            document.getElementById('latitud-hemisferio-destino').value = 'S'
          } else {
            document.getElementById('latitud-hemisferio-destino').value = 'N'
          }
          if (c_cc_r.lambda < 0) {
            document.getElementById('longitud-hemisferio-destino').value = 'W'
          } else {
            document.getElementById('longitud-hemisferio-destino').value = 'E'
          }

          document.getElementById('latitud-decimal-destino').value = formatoNumero(c_cc_r.phi, DECIMALES_CURVILINEAS_DECIMALES);
          document.getElementById('longitud-decimal-destino').value = formatoNumero(c_cc_r.lambda, DECIMALES_CURVILINEAS_DECIMALES);


        } else if (activeTabLlegadaId == 'origen-nacional-tab-destino') {
          mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);
          //llamamos los valores del origen nacional
          let on = await origen_nacional(sist_refe);
          //mandamos valores para la conversion
          let coord_respuesta = await curvilineas_a_planas(c_cc_r, on, sist_refe);
          var c_on = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);

          document.getElementById('norte-destino').value = formatoNumero(c_on.norte, 6);
          document.getElementById('este-destino').value = formatoNumero(c_on.este, 6);

        } else if (activeTabLlegadaId == 'utm-tab-destino') {
          mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);
          //coordenadas de origen UTM
          let utmc = await origen_UTM(c_cc_r);
          //mandamos valores para conversion
          let coord_respuesta = await curvilineas_a_planas(c_cc_r, utmc, sist_refe);

          var c_utm = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
          document.getElementById('norte-utm-destino').value = formatoNumero(c_utm.norte, 6);
          document.getElementById('este-utm-destino').value = formatoNumero(c_utm.este, 6);
          document.getElementById('huso-destino').value = utmc.nombre;


        } else if (activeTabLlegadaId == 'geocentrica-tab-destino') {
          mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);
          let coord_respuesta = await curvilineas_a_geocentricas(c_cc_r, sist_refe);
          var c_geo = new coord_geocentricas(coord_respuesta.X, coord_respuesta.Y, coord_respuesta.Z)
          document.getElementById('x-destino').value = formatoNumero(c_geo.X, 6);
          document.getElementById('y-destino').value = formatoNumero(c_geo.Y, 6);
          document.getElementById('z-destino').value = formatoNumero(c_geo.Z, 6);


        } else if (activeTabLlegadaId == 'plana-cartesiana-tab-destino') {

          var origen_cartesiano_d = document.getElementById('detalle-planas-destino').value;

          if (origen_cartesiano_d == 'defecto') {
            alert('Debes escoger un origen cartesiano');
          } else {
            mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);
            let coord_respuesta = await curvilineas_a_planas_cartesianas(c_cc_r, sist_refe, origen_cartesiano_d);
            var c_p = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
            document.getElementById('norte-pc-destino').value = formatoNumero(c_p.norte, 6);
            document.getElementById('este-pc-destino').value = formatoNumero(c_p.este, 6);
            document.getElementById('altura-destino-plana-cartesiana').value = formatoNumero(c_p.h, 6);
          }


        } else if (activeTabLlegadaId == 'gauss-kruger-tab-destino') {
          mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);
          //coordenadas origen gauss, se llama el nombre del origen
          var origen_gauss = await origen_gauss_kruger(c_cc_r.lambda, sist_refe);
          //se llaman los parametros de origen segun el nombre del origen
          var o = await gauss_kruger(origen_gauss, sist_refe);

          let coord_respuesta = await curvilineas_a_planas(c_cc_r, o, sist_refe);
          var c_pgk = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);

          document.getElementById('norte-gk-destino').value = formatoNumero(c_pgk.norte, 6);
          document.getElementById('este-gk-destino').value = formatoNumero(c_pgk.este, 6);
          document.getElementById('altura-destino-gauss-kruger').value = formatoNumero(c_pgk.h, 6);
          document.getElementById('origen-gauss-destino').value = origen_gauss;

        }
      }
    }

    /*
  ---------------------------------------------
  INICIO DE ENVIO DE COORDENADAS UTM
  ----------------------------------------------
  */
    else if (activeTabPartidaId == 'utm-tab-partida') {

      //captura de datos de UTM
      var norte_utm_partida = parseNumeroFormateado(document.getElementById('norte-utm-partida').value);
      var este_utm_partida = parseNumeroFormateado(document.getElementById('este-utm-partida').value);
      var huso_partida = parseInt(document.getElementById('huso-partida').value);
      var hemisferio_partida = document.getElementById('hemisferio-partida').value;
      var altura = parseNumero(document.getElementById('altura-partida-utm').value) || 0;

      var c_utm = new coord_planas(norte_utm_partida, este_utm_partida, altura)
      var origen_utm = await origen_UTM_planas_a_curvilienas(huso_partida, hemisferio_partida);

      let coord_respuesta_m = await planas_a_curvilineas(c_utm, origen_utm, sist_refe);
      var c_cc_m = new coord_curvilineas(coord_respuesta_m.phi, coord_respuesta_m.lambda, coord_respuesta_m.h);

      registrarPuntoPartida(c_cc_m);


      if (activeTabLlegadaId == 'elipsoidal-tab-destino') {

        let coord_respuesta = await planas_a_curvilineas(c_utm, origen_utm, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);

        if (c_cc_r.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc_r.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).grados, 0);
        document.getElementById('latitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).minutos, 0);
        document.getElementById('latitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).segundos, 8);
        document.getElementById('longitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).grados, 0);
        document.getElementById('longitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).minutos, 0);
        document.getElementById('longitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).segundos, 8);



      } else if (activeTabLlegadaId == 'elipsoidal-decimal-tab-destino') {

        let coord_respuesta = await planas_a_curvilineas(c_utm, origen_utm, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);

        if (c_cc_r.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc_r.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-decimal-destino').value = formatoNumero(c_cc_r.phi, DECIMALES_CURVILINEAS_DECIMALES);
        document.getElementById('longitud-decimal-destino').value = formatoNumero(c_cc_r.lambda, DECIMALES_CURVILINEAS_DECIMALES);


      } else if (activeTabLlegadaId == 'origen-nacional-tab-destino') {

        let coord_respuesta = await planas_a_curvilineas(c_utm, origen_utm, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);

        let on = await origen_nacional(sist_refe);
        //mandamos valores para la conversion
        let coord_respuesta2 = await curvilineas_a_planas(c_cc_r, on, sist_refe);
        var c_on = new coord_planas(coord_respuesta2.norte, coord_respuesta2.este, coord_respuesta2.h);

        document.getElementById('norte-destino').value = formatoNumero(c_on.norte, 6);
        document.getElementById('este-destino').value = formatoNumero(c_on.este, 6);


      } else if (activeTabLlegadaId == 'utm-tab-destino') {

        document.getElementById('norte-utm-destino').value = formatoNumero(c_utm.norte, 6);
        document.getElementById('este-utm-destino').value = formatoNumero(c_utm.este, 6);
        document.getElementById('huso-destino').value = `${huso_partida}${hemisferio_partida}`;



      } else if (activeTabLlegadaId == 'geocentrica-tab-destino') {
        let coord_respuesta = await planas_a_curvilineas(c_utm, origen_utm, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);

        let coord_respuesta2 = await curvilineas_a_geocentricas(c_cc_r, sist_refe);
        var c_geo = new coord_geocentricas(coord_respuesta2.X, coord_respuesta2.Y, coord_respuesta2.Z)
        document.getElementById('x-destino').value = formatoNumero(c_geo.X, 6);
        document.getElementById('y-destino').value = formatoNumero(c_geo.Y, 6);
        document.getElementById('z-destino').value = formatoNumero(c_geo.Z, 6);


      } else if (activeTabLlegadaId == 'plana-cartesiana-tab-destino') {

        var origen_cartesiano = document.getElementById('detalle-planas-destino').value;

        if (origen_cartesiano == 'defecto') {
          alert('Debes escoger un origen cartesiano');
        } else {
          mostrarPuente(c_cc_m.phi, c_cc_m.lambda, c_cc_m.h);
          let coord_respuesta = await curvilineas_a_planas_cartesianas(c_cc_m, sist_refe, origen_cartesiano);
          var c_p = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
          document.getElementById('norte-pc-destino').value = formatoNumero(c_p.norte, 6);
          document.getElementById('este-pc-destino').value = formatoNumero(c_p.este, 6);
          document.getElementById('altura-destino-plana-cartesiana').value = formatoNumero(c_p.h, 6);
        }


      } else if (activeTabLlegadaId == 'gauss-kruger-tab-destino') {
        let coord_respuesta = await planas_a_curvilineas(c_utm, origen_utm, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);

        var origen_gauss = await origen_gauss_kruger(c_cc_r.lambda, sist_refe);
        //se llaman los parametros de origen segun el nombre del origen
        var o = await gauss_kruger(origen_gauss, sist_refe);

        let coord_respuesta2 = await curvilineas_a_planas(c_cc_r, o, sist_refe);
        var c_pgk = new coord_planas(coord_respuesta2.norte, coord_respuesta2.este, coord_respuesta2.h);

        document.getElementById('norte-gk-destino').value = formatoNumero(c_pgk.norte, 6);
        document.getElementById('este-gk-destino').value = formatoNumero(c_pgk.este, 6);
        // document.getElementById('altura-destino-gauss-kruger').value = formatoNumero(c_pgk.h, 6);
        document.getElementById('origen-gauss-destino').value = origen_gauss;

      }

    }

    /*
  ---------------------------------------------
  INICIO DE ENVIO DE COORDENADAS GAUSS KRÜGER
  ----------------------------------------------
  */
    else if (activeTabPartidaId == 'gauss-kruger-tab-partida') {

      var norte_gk_partida = parseNumeroFormateado(document.getElementById('norte-gk-partida').value);
      var este_gk_partida = parseNumeroFormateado(document.getElementById('este-gk-partida').value);
      var altura_partida_gauss_kruger = parseNumero(document.getElementById('altura-partida-gauss-kruger').value) || 0;
      var origen_gauss_partida = document.getElementById('origen-gauss-partida').value;

      var c_gk = new coord_planas(norte_gk_partida, este_gk_partida, altura_partida_gauss_kruger);


      console.log("origen coordenadas", origen_gauss_partida)
      var o = await gauss_kruger(origen_gauss_partida, sist_refe);

      let coord_respuesta_m = await planas_a_curvilineas(c_gk, o, sist_refe);
      var c_cc_m = new coord_curvilineas(coord_respuesta_m.phi, coord_respuesta_m.lambda, coord_respuesta_m.h);

      registrarPuntoPartida(c_cc_m);

      if (activeTabLlegadaId == 'elipsoidal-tab-destino') {



        let coord_respuesta = await planas_a_curvilineas(c_gk, o, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);

        if (c_cc_r.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc_r.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).grados, 0);
        document.getElementById('latitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).minutos, 0);
        document.getElementById('latitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.phi).segundos, 8);
        document.getElementById('longitud-grados-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).grados, 0);
        document.getElementById('longitud-minutos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).minutos, 0);
        document.getElementById('longitud-segundos-destino').value = formatoNumero(decimal_a_GMS(c_cc_r.lambda).segundos, 8);

      } else if (activeTabLlegadaId == 'elipsoidal-decimal-tab-destino') {

        let coord_respuesta = await planas_a_curvilineas(c_gk, o, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);

        if (c_cc_r.phi < 0) {
          document.getElementById('latitud-hemisferio-destino').value = 'S'
        } else {
          document.getElementById('latitud-hemisferio-destino').value = 'N'
        }
        if (c_cc_r.lambda < 0) {
          document.getElementById('longitud-hemisferio-destino').value = 'W'
        } else {
          document.getElementById('longitud-hemisferio-destino').value = 'E'
        }

        document.getElementById('latitud-decimal-destino').value = formatoNumero(c_cc_r.phi, DECIMALES_CURVILINEAS_DECIMALES);
        document.getElementById('longitud-decimal-destino').value = formatoNumero(c_cc_r.lambda, DECIMALES_CURVILINEAS_DECIMALES);


      } else if (activeTabLlegadaId == 'origen-nacional-tab-destino') {
        let coord_respuesta = await planas_a_curvilineas(c_gk, o, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);

        let on = await origen_nacional(sist_refe);
        let coord_respuesta2 = await curvilineas_a_planas(c_cc_r, on, sist_refe);
        var c_on = new coord_planas(coord_respuesta2.norte, coord_respuesta2.este, coord_respuesta2.h);

        document.getElementById('norte-destino').value = formatoNumero(c_on.norte, 6);
        document.getElementById('este-destino').value = formatoNumero(c_on.este, 6);
        document.getElementById('altura-destino-origen-nacional').value = formatoNumero(c_on.h, 6);


      } else if (activeTabLlegadaId == 'utm-tab-destino') {
        let coord_respuesta = await planas_a_curvilineas(c_gk, o, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);

        let utmc = await origen_UTM(c_cc_r);
        let coord_respuesta2 = await curvilineas_a_planas(c_cc_r, utmc, sist_refe);

        var c_utm = new coord_planas(coord_respuesta2.norte, coord_respuesta2.este, coord_respuesta2.h);
        document.getElementById('norte-utm-destino').value = formatoNumero(c_utm.norte, 6);
        document.getElementById('este-utm-destino').value = formatoNumero(c_utm.este, 6);
        document.getElementById('huso-destino').value = utmc.nombre;
        document.getElementById('altura-destino-utm').value = formatoNumero(c_utm.h, 6);



      } else if (activeTabLlegadaId == 'geocentrica-tab-destino') {

        let coord_respuesta = await planas_a_curvilineas(c_gk, o, sist_refe);
        var c_cc_r = new coord_curvilineas(coord_respuesta.phi, coord_respuesta.lambda, coord_respuesta.h);
        mostrarPuente(c_cc_r.phi, c_cc_r.lambda, c_cc_r.h);

        let coord_respuesta2 = await curvilineas_a_geocentricas(c_cc_r, sist_refe);
        var c_geo = new coord_geocentricas(coord_respuesta2.X, coord_respuesta2.Y, coord_respuesta2.Z)
        document.getElementById('x-destino').value = formatoNumero(c_geo.X, 6);
        document.getElementById('y-destino').value = formatoNumero(c_geo.Y, 6);
        document.getElementById('z-destino').value = formatoNumero(c_geo.Z, 6);



      } else if (activeTabLlegadaId == 'plana-cartesiana-tab-destino') {

        var origen_cartesiano = document.getElementById('detalle-planas-destino').value;

        if (origen_cartesiano == 'defecto') {
          alert('Debes escoger un origen cartesiano');
        } else {
          mostrarPuente(c_cc_m.phi, c_cc_m.lambda, c_cc_m.h);
          let coord_respuesta = await curvilineas_a_planas_cartesianas(c_cc_m, sist_refe, origen_cartesiano);
          var c_p = new coord_planas(coord_respuesta.norte, coord_respuesta.este, coord_respuesta.h);
          document.getElementById('norte-pc-destino').value = formatoNumero(c_p.norte, 6);
          document.getElementById('este-pc-destino').value = formatoNumero(c_p.este, 6);
          document.getElementById('altura-destino-plana-cartesiana').value = formatoNumero(c_p.h, 6);
        }


      } else if (activeTabLlegadaId == 'gauss-kruger-tab-destino') {



        document.getElementById('norte-gk-destino').value = formatoNumero(c_gk.norte, 6);
        document.getElementById('este-gk-destino').value = formatoNumero(c_gk.este, 6);
        document.getElementById('altura-destino-gauss-kruger').value = formatoNumero(c_gk.h, 6);
        document.getElementById('origen-gauss-destino').value = origen_gauss_partida;
      }

    }

    // Mostrar panel de origen y calificadores al finalizar cualquier conversión
    copiarResultadoOrigenUsuarioDestino(activeTabLlegadaOriginalId);
    await mostrarPanelOrigen(activeTabLlegadaOriginalId, sist_refe);
    actualizarCalificadoresDestino(activeTabLlegadaOriginalId);
    sistemaPuntoPartida = sist_refe;
    const idAltura = ALTURA_PARTIDA[activeTabPartidaOriginalId];
    alturaPartidaConocida = activeTabPartidaOriginalId === 'geocentrica-tab-partida'
      || (!!idAltura && Number.isFinite(parseNumero(document.getElementById(idAltura).value)));
    mostrarGeoide();
    await mostrarTodos();

  } else {
    console.log("No hay ninguna pestaña activa.");
  }
}

const botonLimpiarCoordenadas = document.querySelector('.ct-btn-limpiar');
if (botonLimpiarCoordenadas) {
  botonLimpiarCoordenadas.addEventListener('click', function (event) {
    event.preventDefault();
    limpiarCoordenadasTransformacion();
  });
}





/*
------------------------------------------------------------------------
habilitacion de altura elipsoidal
-------------------------------------------------------------------------

*/

//captura cuando se escoge coordenadas geocentricas y se pone la opcion de altura elipsoidal
// Se ejecuta cuando Bootstrap YA mostró la pestaña nueva (shown.bs.tab). Antes
// era un "click" en la barra, que corría antes del cambio y leía la pestaña
// anterior (altura visible equivocada, orígenes sin cargar).
// Registra un manejador una sola vez por elemento y evento, aunque el código
// que lo registra se ejecute en cada cambio de pestaña (antes se acumulaban
// N manejadores y N consultas a la base por cada cambio de departamento).
function unaVez(el, evento, fn) {
  if (!el) return;
  const clave = 'ctUnaVez_' + evento.replace(/\W/g, '_');
  if (el.dataset[clave]) return;
  el.dataset[clave] = '1';
  el.addEventListener(evento, fn);
}

async function alCambiarPestanaPartida() {

  const activeTabPartida = document.querySelector("#myTabPartida .nav-link.active");

  const sistemaPartidaActivo = document.querySelector('input[name="sistemaPartida"]:checked');
  const sistemaLlegadaActivo = document.querySelector('input[name="sistemaLlegada"]:checked');

  const activeTabLlegada = document.querySelector("#myTabDestino .nav-link.active");
  const activeTabPartidaId = activeTabPartida ? activeTabPartida.id : null;
  const activeTabLlegadaId = activeTabLlegada ? activeTabLlegada.id : null;
  var sist_refe = sistemaPartidaActivo.id == 'magnaSIRGASPartida' ? 'MAGNA-SIRGAS' : 'BOGOTÁ'


  if (activeTabLlegadaId == 'geocentrica-tab-destino') {


    if (activeTabPartidaId == 'elipsoidal-tab-partida') {

      var altura_visible_elipsoidal = document.getElementById('div-altura-partida-elipsoidal');
      altura_visible_elipsoidal.hidden = false;

    } else if (activeTabPartidaId == 'elipsoidal-decimal-tab-partida') {

      var altura_visible_elipsoidal_decimal = document.getElementById('div-altura-partida-elipsoidal-decimal');
      altura_visible_elipsoidal_decimal.hidden = false;

    } else if (activeTabPartidaId == 'origen-nacional-tab-partida') {

      var altura_visible_origen_nacional = document.getElementById('div-altura-partida-origen-nacional');
      altura_visible_origen_nacional.hidden = false;

    } else if (activeTabPartidaId == 'plana-cartesiana-tab-partida') {

      var altura_visible_plana_cartesiana = document.getElementById('div-altura-partida-plana-cartesiana');
      altura_visible_plana_cartesiana.hidden = false;

    } else if (activeTabPartidaId == 'origen-usuario-tab-partida') {

      var altura_visible_origen_usuario = document.getElementById('div-altura-partida-origen-usuario');
      altura_visible_origen_usuario.hidden = false;

    } else if (activeTabPartidaId == 'utm-tab-partida') {

      var altura_visible_utm = document.getElementById('div-altura-partida-utm');
      altura_visible_utm.hidden = false;

    } else if (activeTabPartidaId == 'gauss-kruger-tab-partida') {

      var altura_visible_gauss_kruger = document.getElementById('div-altura-partida-gauss-kruger');
      altura_visible_gauss_kruger.hidden = false;

    }
  } else {

    var altura_visible_elipsoidal = document.getElementById('div-altura-partida-elipsoidal');
    altura_visible_elipsoidal.hidden = true;

    var altura_visible_elipsoidal_decimal = document.getElementById('div-altura-partida-elipsoidal-decimal');
    altura_visible_elipsoidal_decimal.hidden = true;

    var altura_visible_origen_nacional = document.getElementById('div-altura-partida-origen-nacional');
    altura_visible_origen_nacional.hidden = true;

    var altura_visible_plana_cartesiana = document.getElementById('div-altura-partida-plana-cartesiana');
    altura_visible_plana_cartesiana.hidden = true;

    var altura_visible_origen_usuario = document.getElementById('div-altura-partida-origen-usuario');
    altura_visible_origen_usuario.hidden = true;

    var altura_visible_utm = document.getElementById('div-altura-partida-utm');
    altura_visible_utm.hidden = true;

    var altura_visible_gauss_kruger = document.getElementById('div-altura-partida-gauss-kruger');
    altura_visible_gauss_kruger.hidden = true;

    if (activeTabPartidaId == 'geocentrica-tab-partida') {
      if (activeTabLlegadaId == 'elipsoidal-tab-destino') {

        var altura_visible_elipsoidal = document.getElementById('div-altura-destino-elipsoidal');
        altura_visible_elipsoidal.hidden = false;

      } else if (activeTabLlegadaId == 'elipsoidal-decimal-tab-destino') {

        var altura_visible_elipsoidal_decimal = document.getElementById('div-altura-destino-elipsoidal-decimal');
        altura_visible_elipsoidal_decimal.hidden = false;

      } else if (activeTabLlegadaId == 'origen-nacional-tab-destino') {

        var altura_visible_origen_nacional = document.getElementById('div-altura-destino-origen-nacional');
        altura_visible_origen_nacional.hidden = false;

      } else if (activeTabLlegadaId == 'plana-cartesiana-tab-destino') {

        var altura_visible_plana_cartesiana = document.getElementById('div-altura-destino-plana-cartesiana');
        altura_visible_plana_cartesiana.hidden = false;

      } else if (activeTabLlegadaId == 'origen-usuario-tab-destino') {

        var altura_visible_origen_usuario = document.getElementById('div-altura-destino-origen-usuario');
        altura_visible_origen_usuario.hidden = false;

      } else if (activeTabLlegadaId == 'utm-tab-destino') {

        var altura_visible_utm = document.getElementById('div-altura-destino-utm');
        altura_visible_utm.hidden = false;

      } else if (activeTabLlegadaId == 'gauss-kruger-tab-destino') {

        var altura_visible_gauss_kruger = document.getElementById('div-altura-destino-gauss-kruger');
        altura_visible_gauss_kruger.hidden = false;

      }

    }

  }

  if (activeTabPartidaId == 'plana-cartesiana-tab-partida') {
    var con = new conexion();

    console.log('dentro de planas cartesianas')

    var sist_refe = document.querySelector('input[name="sistemaPartida"]:checked').id == 'magnaSIRGASPartida' ? 'MAGNA-SIRGAS' : 'BOGOTÁ'

    try {
      await con.open();

      //seleccionar a todos los departamentos
      var query_departamentos = "select DISTINCT d.id, d.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where sr.nombre = ? order by d.nombre asc";
      var result_departamento = await con.getAll(query_departamentos, [sist_refe]);



      var select_departamento_planas_partida = document.getElementById('departamento-planas-partida');
      select_departamento_planas_partida.innerHTML = '<option value="defecto" >Seleccione Departamento</option>';
      document.getElementById('detalle-planas-partida').innerHTML = '<option value="defecto">Seleccione año, municipio y/o corregimiento</option>';

      result_departamento.forEach(i => {

        var option_departamento = document.createElement('option');
        option_departamento.value = i.id,
          option_departamento.textContent = i.nombre;


        select_departamento_planas_partida.appendChild(option_departamento);


      });



      //funcion para mostrar los municipios segun el departamento que se encuentre activo

      unaVez(document.getElementById('departamento-planas-partida'), "change", async function () {
        const con = new conexion();
        //seleccionar a todos los departamentos
        var sist_refe = document.querySelector('input[name="sistemaPartida"]:checked').id == 'magnaSIRGASPartida' ? 'MAGNA-SIRGAS' : 'BOGOTÁ'
        try {
          await con.open();
          var id_departamento = document.getElementById('departamento-planas-partida').value;
          var query_municipios = "select DISTINCT  m.id, m.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where m.fk_departamento = ? and sr.nombre = ? order by m.nombre asc";
          var parametros_municipio = [id_departamento.toString(), sist_refe]
          var result_municipio = await con.getAll(query_municipios, parametros_municipio);

          var select_municipios = document.getElementById('municipio-planas-partida');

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


      unaVez(document.getElementById('municipio-planas-partida'), "change", async function () {
        const con = new conexion();
        var sist_refe = document.querySelector('input[name="sistemaPartida"]:checked').id == 'magnaSIRGASPartida' ? 'MAGNA-SIRGAS' : 'BOGOTÁ'
        try {
          await con.open();
          var select_municipio_detalle = document.getElementById('municipio-planas-partida').value;

          //traer todos los datos del origen cartografico
          var query_origen = "select o.id, d.nombre as departamento, m.nombre as municipio, c.nombre as corregimiento, " + ETIQUETA_ORIGEN_SQL + " as detalle , o.descripcion as descripcion, s.nombre as sistema_referencia  from departamento d inner join municipio m on d.id = m.fk_departamento  inner join origen_cartografico o on m.id = o.fk_municipio LEFT join  corregimiento c on c.id = o.fk_corregimiento  inner join sistema_referencia s on s.id = o.fk_sistema where m.id = ? and s.nombre = ? ";
          var parametros_detalle = [select_municipio_detalle, sist_refe]
          var result_origen_detalle = await con.getAll(query_origen, parametros_detalle);

          var detalle_select_origen = document.getElementById('detalle-planas-partida');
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

      });

      const detalle_origen = document.getElementById('informacion_origen_partida');
      if (detalle_origen) {
        unaVez(detalle_origen, 'show.bs.modal', async function () {
          const modalBodyContent = document.getElementById('modal-body-content-partida');

          var id_origen_cartesiano = document.getElementById('detalle-planas-partida').value;
          console.log(id_origen_cartesiano);
          var mensaje_detalle = '';
          if (id_origen_cartesiano == 'defecto') {
            mensaje_detalle = '<h4>No has escogido origen de coordenadas cartesianas</h4>';

          } else {
            try {
              var select_detalle_id = document.getElementById('detalle-planas-partida').value;
              var roc = await obtenerDetalleOrigenCartesiano(select_detalle_id);

              var headModal = document.getElementById('informacion_origen_Label_partida')
              headModal.textContent = roc.detalle;

              mensaje_detalle = htmlDetalleOrigen(roc);

              console.log(roc)

            } catch (error) {
              console.error("Ocurrió un error:", error);
              return null;
            }
          }

          if (modalBodyContent) {
            // Cambia textContent a innerHTML para interpretar el HTML en mensaje_detalle
            modalBodyContent.innerHTML = mensaje_detalle;

          }
        });
      }




      // console.log('resultados de origenes cartograficos ', result_origen)



    } catch (error) {
      console.error("Ocurrió un error:", error);
      return null;
    } finally {
      await con.close();
    }





  }


}
document.querySelectorAll('#myTabPartida button[data-bs-toggle="tab"]')
  .forEach(tab => tab.addEventListener('shown.bs.tab', alCambiarPestanaPartida));

// Se ejecuta cuando Bootstrap YA mostró la pestaña nueva (shown.bs.tab). Antes
// era un "click" en la barra, que corría antes del cambio y leía la pestaña
// anterior (altura visible equivocada, orígenes sin cargar).
async function alCambiarPestanaDestino() {

  const activeTabPartida = document.querySelector("#myTabPartida .nav-link.active");

  const sistemaPartidaActivo = document.querySelector('input[name="sistemaPartida"]:checked');
  const sistemaLlegadaActivo = document.querySelector('input[name="sistemaLlegada"]:checked');

  const activeTabLlegada = document.querySelector("#myTabDestino .nav-link.active");
  const activeTabPartidaId = activeTabPartida ? activeTabPartida.id : null;
  const activeTabLlegadaId = activeTabLlegada ? activeTabLlegada.id : null;




  if (activeTabLlegadaId == 'geocentrica-tab-destino') {


    if (activeTabPartidaId == 'elipsoidal-tab-partida') {

      var altura_visible_elipsoidal = document.getElementById('div-altura-partida-elipsoidal');
      altura_visible_elipsoidal.hidden = false;

    } else if (activeTabPartidaId == 'elipsoidal-decimal-tab-partida') {

      var altura_visible_elipsoidal_decimal = document.getElementById('div-altura-partida-elipsoidal-decimal');
      altura_visible_elipsoidal_decimal.hidden = false;

    } else if (activeTabPartidaId == 'origen-nacional-tab-partida') {

      var altura_visible_origen_nacional = document.getElementById('div-altura-partida-origen-nacional');
      altura_visible_origen_nacional.hidden = false;

    } else if (activeTabPartidaId == 'plana-cartesiana-tab-partida') {

      var altura_visible_plana_cartesiana = document.getElementById('div-altura-partida-plana-cartesiana');
      altura_visible_plana_cartesiana.hidden = false;

    } else if (activeTabPartidaId == 'origen-usuario-tab-partida') {

      var altura_visible_origen_usuario = document.getElementById('div-altura-partida-origen-usuario');
      altura_visible_origen_usuario.hidden = false;

    } else if (activeTabPartidaId == 'utm-tab-partida') {

      var altura_visible_utm = document.getElementById('div-altura-partida-utm');
      altura_visible_utm.hidden = false;

    } else if (activeTabPartidaId == 'gauss-kruger-tab-partida') {

      var altura_visible_gauss_kruger = document.getElementById('div-altura-partida-gauss-kruger');
      altura_visible_gauss_kruger.hidden = false;

    }
  } else {

    var altura_visible_elipsoidal = document.getElementById('div-altura-partida-elipsoidal');
    altura_visible_elipsoidal.hidden = true;

    var altura_visible_elipsoidal_decimal = document.getElementById('div-altura-partida-elipsoidal-decimal');
    altura_visible_elipsoidal_decimal.hidden = true;

    var altura_visible_origen_nacional = document.getElementById('div-altura-partida-origen-nacional');
    altura_visible_origen_nacional.hidden = true;

    var altura_visible_plana_cartesiana = document.getElementById('div-altura-partida-plana-cartesiana');
    altura_visible_plana_cartesiana.hidden = true;

    var altura_visible_origen_usuario = document.getElementById('div-altura-partida-origen-usuario');
    altura_visible_origen_usuario.hidden = true;

    var altura_visible_utm = document.getElementById('div-altura-partida-utm');
    altura_visible_utm.hidden = true;

    var altura_visible_gauss_kruger = document.getElementById('div-altura-partida-gauss-kruger');
    altura_visible_gauss_kruger.hidden = true;

    if (activeTabPartidaId == 'geocentrica-tab-partida') {
      if (activeTabLlegadaId == 'elipsoidal-tab-destino') {

        var altura_visible_elipsoidal = document.getElementById('div-altura-destino-elipsoidal');
        altura_visible_elipsoidal.hidden = false;

      } else if (activeTabLlegadaId == 'elipsoidal-decimal-tab-destino') {

        var altura_visible_elipsoidal_decimal = document.getElementById('div-altura-destino-elipsoidal-decimal');
        altura_visible_elipsoidal_decimal.hidden = false;

      } else if (activeTabLlegadaId == 'origen-nacional-tab-destino') {

        var altura_visible_origen_nacional = document.getElementById('div-altura-destino-origen-nacional');
        altura_visible_origen_nacional.hidden = false;

      } else if (activeTabLlegadaId == 'plana-cartesiana-tab-destino') {

        var altura_visible_plana_cartesiana = document.getElementById('div-altura-destino-plana-cartesiana');
        altura_visible_plana_cartesiana.hidden = false;

      } else if (activeTabLlegadaId == 'origen-usuario-tab-destino') {

        var altura_visible_origen_usuario = document.getElementById('div-altura-destino-origen-usuario');
        altura_visible_origen_usuario.hidden = false;

      } else if (activeTabLlegadaId == 'utm-tab-destino') {

        var altura_visible_utm = document.getElementById('div-altura-destino-utm');
        altura_visible_utm.hidden = false;

      } else if (activeTabLlegadaId == 'gauss-kruger-tab-destino') {

        var altura_visible_gauss_kruger = document.getElementById('div-altura-destino-gauss-kruger');
        altura_visible_gauss_kruger.hidden = false;

      }

    }

  }


  /*
si se encuentra activa planas cartesianas de destino se debe activar la opcion de seleccionar
departamento, el municipio y el origen cartesiano

*/
  if (activeTabLlegadaId == 'plana-cartesiana-tab-destino') {
    var con = new conexion();

    console.log('dentro de planas cartesianas')


    var sist_refe = document.querySelector('input[name="sistemaLlegada"]:checked').id == 'magnaSIRGASLlegada' ? 'MAGNA-SIRGAS' : 'BOGOTÁ'
    try {
      await con.open();

      //seleccionar a todos los departamentos
      var query_departamentos = "select DISTINCT d.id, d.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where sr.nombre = ? order by d.nombre asc";
      var result_departamento = await con.getAll(query_departamentos, [sist_refe]);



      var select_departamento_planas_destino = document.getElementById('departamento-planas-destino');
      select_departamento_planas_destino.innerHTML = '<option value="defecto" >Seleccione Departamento</option>';
      document.getElementById('detalle-planas-destino').innerHTML = '<option value="defecto">Seleccione año, municipio y/o corregimiento</option>';

      result_departamento.forEach(i => {

        var option_departamento = document.createElement('option');
        option_departamento.value = i.id,
          option_departamento.textContent = i.nombre;


        select_departamento_planas_destino.appendChild(option_departamento);


      });



      //funcion para mostrar los municipios segun el departamento que se encuentre activo

      unaVez(document.getElementById('departamento-planas-destino'), "change", async function () {
        const con = new conexion();
        //seleccionar a todos los departamentos

        try {
          var sist_refe = document.querySelector('input[name="sistemaLlegada"]:checked').id == 'magnaSIRGASLlegada' ? 'MAGNA-SIRGAS' : 'BOGOTÁ'
          await con.open();
          var id_departamento = document.getElementById('departamento-planas-destino').value;
          var query_municipios = "select DISTINCT  m.id, m.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where m.fk_departamento = ? and sr.nombre = ? order by m.nombre asc";
          var parametros_municipio = [id_departamento.toString(), sist_refe]
          var result_municipio = await con.getAll(query_municipios, parametros_municipio);

          var select_municipios = document.getElementById('municipio-planas-destino');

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


      unaVez(document.getElementById('municipio-planas-destino'), "change", async function () {
        const con = new conexion();

        try {
          await con.open();
          var select_municipio_detalle = document.getElementById('municipio-planas-destino').value;

          //traer todos los datos del origen cartografico
          var query_origen = "select o.id, d.nombre as departamento, m.nombre as municipio, c.nombre as corregimiento, " + ETIQUETA_ORIGEN_SQL + " as detalle , o.descripcion as descripcion, s.nombre as sistema_referencia  from departamento d inner join municipio m on d.id = m.fk_departamento  inner join origen_cartografico o on m.id = o.fk_municipio LEFT join  corregimiento c on c.id = o.fk_corregimiento  inner join sistema_referencia s on s.id = o.fk_sistema where m.id = ? and s.nombre = ? ";
          var sist_refe = document.querySelector('input[name="sistemaLlegada"]:checked').id == 'magnaSIRGASLlegada' ? 'MAGNA-SIRGAS' : 'BOGOTÁ'

          console.log("informacion de sistema de partida pc ", document.getElementById('magnaSIRGASLlegada').value)
          console.log("sistema de referencia ", sist_refe)

          var parametros_detalle = [select_municipio_detalle, sist_refe]
          var result_origen_detalle = await con.getAll(query_origen, parametros_detalle);

          var detalle_select_origen = document.getElementById('detalle-planas-destino');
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

      });

      const detalle_origen = document.getElementById('informacion_origen');
      if (detalle_origen) {
        unaVez(detalle_origen, 'show.bs.modal', async function () {
          const modalBodyContent = document.getElementById('modal-body-content');

          var id_origen_cartesiano = document.getElementById('detalle-planas-destino').value;
          console.log(id_origen_cartesiano);
          var mensaje_detalle = '';
          if (id_origen_cartesiano == 'defecto') {
            mensaje_detalle = '<h4>No has escogido origen de coordenadas cartesianas</h4>';

          } else {
            try {
              var select_detalle_id = document.getElementById('detalle-planas-destino').value;
              var roc = await obtenerDetalleOrigenCartesiano(select_detalle_id);

              var headModal = document.getElementById('informacion_origen_Label')
              headModal.textContent = roc.detalle;

              mensaje_detalle = htmlDetalleOrigen(roc);

              console.log("info", roc)

            } catch (error) {
              console.error("Ocurrió un error:", error);
              return null;
            }
          }

          if (modalBodyContent) {

            modalBodyContent.innerHTML = mensaje_detalle;

          }
        });
      }




      // console.log('resultados de origenes cartograficos ', result_origen)



    } catch (error) {
      console.error("Ocurrió un error:", error);
      return null;
    } finally {
      await con.close();
    }





  }


}
document.querySelectorAll('#myTabDestino button[data-bs-toggle="tab"]')
  .forEach(tab => tab.addEventListener('shown.bs.tab', alCambiarPestanaDestino));

//fin de habilitacion de captura de altura elipsoidal

// ── Preview decimal → sexagesimal ──────────────────────────────
function actualizarPreviewDecimal() {
  const latVal = parseNumero(document.getElementById('latitud-decimal-partida').value);
  const lonVal = parseNumero(document.getElementById('longitud-decimal-partida').value);
  const preview = document.getElementById('preview-decimal');
  if (isNaN(latVal) && isNaN(lonVal)) { preview.style.display = 'none'; return; }
  preview.style.display = 'block';
  function fmtDMS(val) {
    return formatoDMS(Math.abs(val), 8);
  }
  document.getElementById('preview-lat-dms').textContent =
    isNaN(latVal) ? '—' : `${fmtDMS(latVal)} ${latVal >= 0 ? 'AL NORTE DEL ECUADOR' : 'AL SUR DEL ECUADOR'}`;
  document.getElementById('preview-lon-dms').textContent =
    isNaN(lonVal) ? '—' : `${fmtDMS(lonVal)} ${lonVal >= 0 ? 'AL ESTE DE GREENWICH' : 'AL OESTE DE GREENWICH'}`;

  // Calificador direccional en línea, junto a cada campo (igual que en el resultado destino),
  // para que se note al lado de la coordenada que el usuario va escribiendo, sin esperar al otro campo.
  const dirLat = document.getElementById('ct-dir-lat-d-partida');
  const dirLon = document.getElementById('ct-dir-lon-d-partida');
  if (dirLat) dirLat.textContent = isNaN(latVal) ? '—' : (latVal >= 0 ? 'AL NORTE DEL ECUADOR' : 'AL SUR DEL ECUADOR');
  if (dirLon) dirLon.textContent = isNaN(lonVal) ? '—' : (lonVal >= 0 ? 'AL ESTE DE GREENWICH' : 'AL OESTE DE GREENWICH');
}
document.getElementById('latitud-decimal-partida').addEventListener('input', actualizarPreviewDecimal);
document.getElementById('longitud-decimal-partida').addEventListener('input', actualizarPreviewDecimal);

// ── Preview sexagesimal → decimal ───────────────────────────────
function actualizarPreviewSexagesimal() {
  const gLat = parseNumero(document.getElementById('latitud-grados-partida').value);
  const mLat = parseNumero(document.getElementById('latitud-minutos-partida').value);
  const sLat = parseNumero(document.getElementById('latitud-segundos-partida').value);
  const hemLat = document.getElementById('latitud-hemisferio-partida').value;
  const gLon = parseNumero(document.getElementById('longitud-grados-partida').value);
  const mLon = parseNumero(document.getElementById('longitud-minutos-partida').value);
  const sLon = parseNumero(document.getElementById('longitud-segundos-partida').value);
  const hemLon = document.getElementById('longitud-hemisferio-partida').value;
  const preview = document.getElementById('preview-sexagesimal');
  if (isNaN(gLat) && isNaN(gLon)) { preview.style.display = 'none'; return; }
  preview.style.display = 'block';
  if (!isNaN(gLat)) {
    let dec = GMS_a_decimal(gLat, isNaN(mLat) ? 0 : mLat, isNaN(sLat) ? 0 : sLat);
    if (hemLat === 'S') dec = -dec;
    document.getElementById('preview-sex-lat').textContent = formatoNumero(dec, 12);
  }
  if (!isNaN(gLon)) {
    let dec = GMS_a_decimal(gLon, isNaN(mLon) ? 0 : mLon, isNaN(sLon) ? 0 : sLon);
    if (hemLon === 'W') dec = -dec;
    document.getElementById('preview-sex-lon').textContent = formatoNumero(dec, 12);
  }
}
['latitud-grados-partida','latitud-minutos-partida','latitud-segundos-partida',
 'longitud-grados-partida','longitud-minutos-partida','longitud-segundos-partida']
  .forEach(id => document.getElementById(id).addEventListener('input', actualizarPreviewSexagesimal));
['latitud-hemisferio-partida','longitud-hemisferio-partida']
  .forEach(id => document.getElementById(id).addEventListener('change', actualizarPreviewSexagesimal));

// ══════════════════════════════════════════════════════════════════
// FUNCIONES: Panel origen + Calificadores + Validación sexagesimal
// ══════════════════════════════════════════════════════════════════

// DMS sin calificador — para parámetros internos de origen/proyección
function fmtDMS_plain(decDeg) {
  return formatoDMS(decDeg, 6);
}

// DMS con calificador completo — para coordenadas del usuario y resultados
function fmtDMS_dir(decDeg, isLat) {
  const dir = isLat
    ? (decDeg >= 0 ? 'AL NORTE DEL ECUADOR' : 'AL SUR DEL ECUADOR')
    : (decDeg >= 0 ? 'AL ESTE DE GREENWICH' : 'AL OESTE DE GREENWICH');
  return `${formatoDMS(Math.abs(decDeg), 6)} ${dir}`;
}

function mostrarOrigen(titulo, filas) {
  const banner = document.getElementById('banner-origen');
  if (!banner) return;
  document.getElementById('banner-origen-titulo').textContent = titulo;
  const body = document.getElementById('banner-origen-body');
  body.innerHTML = filas.map(f =>
    `<div class="ct-origen-fila"><span class="ct-origen-lbl">${f.label}</span><span class="ct-origen-val">${f.valor}</span></div>`
  ).join('');
  banner.style.display = 'flex';
}

function ocultarOrigen() {
  const banner = document.getElementById('banner-origen');
  if (banner) banner.style.display = 'none';
}

async function mostrarPanelOrigen(tabLlegadaId, sist_refe) {
  try {
    if (tabLlegadaId === 'origen-nacional-tab-destino') {
      const on = await origen_nacional(sist_refe);
      mostrarOrigen('Origen Nacional', [
        { label: 'Sistema:', valor: sist_refe },
        { label: 'Latitud de origen:', valor: fmtDMS_dir(on.latitud_real, true) },
        { label: 'Longitud de origen:', valor: fmtDMS_dir(on.longitud, false) },
        { label: 'Falso Norte:', valor: formatoNumero(on.falso_norte_real, 3) },
        { label: 'Falso Este:', valor: formatoNumero(on.falso_este, 3) },
        { label: 'Factor de escala k:', valor: formatoNumero(on.k, 10) },
      ]);
    } else if (tabLlegadaId === 'utm-tab-destino') {
      const husoVal = (document.getElementById('huso-destino').value || '').toString().trim();
      const match   = husoVal.match(/^(\d+)([NS])$/);
      if (match) {
        const utmc = await origen_UTM_planas_a_curvilienas(parseInt(match[1]), match[2]);
        mostrarOrigen(`Proyeccion UTM - Huso ${husoVal}`, [
          { label: 'Huso:', valor: husoVal },
          { label: 'Latitud de origen:', valor: fmtDMS_dir(utmc.latitud, true) },
          { label: 'Meridiano central:', valor: fmtDMS_dir(utmc.longitud, false) },
          { label: 'Falso Norte:', valor: formatoNumero(utmc.falso_norte, 3) },
          { label: 'Falso Este:', valor: formatoNumero(utmc.falso_este, 3) },
          { label: 'Factor de escala k:', valor: formatoNumero(utmc.k, 10) },
        ]);
      } else { ocultarOrigen(); }
    } else if (tabLlegadaId === 'gauss-kruger-tab-destino') {
      const origenGauss = document.getElementById('origen-gauss-destino').value;
      const o = await gauss_kruger(origenGauss, sist_refe);
      mostrarOrigen(`Gauss-Kruger - ${o.nombre}`, [
        { label: 'Origen:', valor: o.nombre },
        { label: 'Sistema:', valor: sist_refe },
        { label: 'Latitud de origen:', valor: fmtDMS_dir(o.latitud_real, true) },
        { label: 'Meridiano central:', valor: fmtDMS_dir(o.longitud, false) },
        { label: 'Falso Norte:', valor: formatoNumero(o.falso_norte_real, 3) },
        { label: 'Falso Este:', valor: formatoNumero(o.falso_este, 3) },
        { label: 'Factor de escala k:', valor: formatoNumero(o.k, 10) },
      ]);
    } else if (tabLlegadaId === 'plana-cartesiana-tab-destino' || tabLlegadaId === 'origen-usuario-tab-destino') {
      const selectOrigenId = tabLlegadaId === 'origen-usuario-tab-destino'
        ? 'origen-usuario-destino-select'
        : 'detalle-planas-destino';
      const origenPC = document.getElementById(selectOrigenId).value;
      if (origenPC && origenPC !== 'defecto') {
        const roc  = await obtenerDetalleOrigenCartesiano(origenPC);
        if (roc) {
          mostrarOrigen(roc.detalle || 'Plana Cartesiana Local', [
            { label: 'Sistema:', valor: roc.sistema_referencia || sist_refe },
            { label: 'Latitud de origen:', valor: fmtDMS_dir(parseFloat(roc.latitud), true) },
            { label: 'Longitud de origen:', valor: fmtDMS_dir(parseFloat(roc.longitud), false) },
            { label: 'Falso Norte:', valor: formatoNumero(roc.norte, 3) },
            { label: 'Falso Este:', valor: formatoNumero(roc.este, 3) },
            { label: 'Alt. Plano Proy.:', valor: formatoNumero(roc.plano_proyeccion, 3) },
          ]);
        } else { ocultarOrigen(); }
      } else { ocultarOrigen(); }
    } else {
      ocultarOrigen();
    }
  } catch (e) {
    console.warn('mostrarPanelOrigen error:', e);
    ocultarOrigen();
  }
}

// Los calificadores direccionales del resultado sexagesimal ya van integrados
// como texto completo en las opciones del <select> de hemisferio destino
// (ver HTML); aquí solo se completan los del resultado decimal, que se
// muestran en línea junto a cada campo (no como mensaje aparte).
function actualizarCalificadoresDestino(tabLlegadaId) {
  if (tabLlegadaId === 'elipsoidal-decimal-tab-destino') {
    const latVal = parseNumero(document.getElementById('latitud-decimal-destino').value);
    const lonVal = parseNumero(document.getElementById('longitud-decimal-destino').value);
    const elLat = document.getElementById('ct-dir-lat-d-dec');
    const elLon = document.getElementById('ct-dir-lon-d-dec');
    if (elLat && !isNaN(latVal)) elLat.textContent = latVal >= 0 ? 'AL NORTE DEL ECUADOR' : 'AL SUR DEL ECUADOR';
    if (elLon && !isNaN(lonVal)) elLon.textContent = lonVal >= 0 ? 'AL ESTE DE GREENWICH' : 'AL OESTE DE GREENWICH';
  } else {
    ['ct-dir-lat-d-dec', 'ct-dir-lon-d-dec'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = '—';
    });
  }
}

function validarSexagesimalPartida() {
  const campos = [
    ['latitud-minutos-partida',   'err-lat-min-p'],
    ['latitud-segundos-partida',  'err-lat-seg-p'],
    ['longitud-minutos-partida',  'err-lon-min-p'],
    ['longitud-segundos-partida', 'err-lon-seg-p'],
  ];
  let ok = true;
  campos.forEach(([id, errId]) => {
    const el  = document.getElementById(id);
    const err = document.getElementById(errId);
    if (!el) return;
    const v       = parseNumero(el.value);
    const invalid = el.value !== '' && !isNaN(v) && (v < 0 || v >= 60);
    if (err) err.style.display = invalid ? 'inline' : 'none';
    el.classList.toggle('ct-input-error', invalid);
    if (invalid) ok = false;
  });
  // Grados: latitud hasta 90°, longitud hasta 180° (antes se aceptaba cualquier valor).
  [['latitud-grados-partida', 90, 'Latitud: grados entre 0 y 90.'], ['longitud-grados-partida', 180, 'Longitud: grados entre 0 y 180.']].forEach(([id, max, msg]) => {
    const el = document.getElementById(id);
    if (!el || el.value === '') return;
    const v = parseNumero(el.value);
    if (!isNaN(v) && (v < 0 || v > max)) { ok = false; if (window.msErrorCampo) window.msErrorCampo(el, msg); }
  });
  return ok;
}

// Alturas según partida, destino y datum (se registra después de los manejadores
// de pestaña, que también las tocan) y cambio de modelo geoidal sin recalcular.
document.querySelectorAll('#myTabPartida button[data-bs-toggle="tab"], #myTabDestino button[data-bs-toggle="tab"]')
  .forEach(tab => tab.addEventListener('shown.bs.tab', actualizarAlturasVisibles));
document.querySelectorAll('input[name="sistemaPartida"], input[name="sistemaLlegada"]')
  .forEach(radio => radio.addEventListener('change', actualizarAlturasVisibles));
actualizarAlturasVisibles();
document.getElementById('ct-geoide-modelo').addEventListener('change', () => {
  mostrarGeoide();
  if (puntoPartida && sistemaPuntoPartida) document.dispatchEvent(new CustomEvent('ms:punto-calculado'));
});
