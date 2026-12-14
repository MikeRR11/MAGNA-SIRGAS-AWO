#!/usr/bin/env node
'use strict';
// Compara, como los ve el usuario, los resultados de «Conversión y transformación
// de coordenadas» de la versión 7.0.1 del equipo de geodesia con los de este
// repositorio.
//
//   node tools/comparar_conversion_701.js --ref <src de la 7.0.1> [--src <src>] [--n 60] [--json salida.json]
//
// Carga src/js/conver_trans.js de cada versión en un contexto vm con un DOM
// simulado (los mismos id de campos de la vista), llena la coordenada de partida,
// pulsa «Calcular» y lee los campos de destino. Recorre las 7 partidas × 7 destinos
// × 4 combinaciones de datum, con puntos repartidos por Colombia (también las islas),
// alturas de 0 a 4 000 m y los orígenes cartesianos de la base.
//
// Quedan fuera de la comparación, y se informan aparte, las cuatro correcciones que
// este repositorio conserva a propósito (decisión de Michael, 2026-11-25):
//   - orígenes cartesianos corregidos (los id que difieren entre las dos bases);
//   - región de datum: puntos donde el rectángulo de la 7.0.1 y el polígono del IGAC
//     eligen regiones distintas, o donde la 7.0.1 no encuentra región;
//   - inversa MAGNA → Bogotá (la 7.0.1 transpone la rotación: hasta 12 mm);
//   - Vincenty, que no está en este módulo.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createRequire } = require('module');
const { DatabaseSync } = require('node:sqlite');

const args = process.argv.slice(2);
const opcion = (n, d) => { const k = args.indexOf(n); return k >= 0 ? args[k + 1] : d; };
const RAIZ = path.join(__dirname, '..');
const SRC = path.resolve(opcion('--src', path.join(RAIZ, 'src')));
const REF = opcion('--ref') && path.resolve(opcion('--ref'));
if (!REF) { console.error('Indique --ref <carpeta src de la 7.0.1>'); process.exit(2); }
const N_PUNTOS = Number(opcion('--n', 60));
const SALIDA = opcion('--json');

// node_modules del repo (y el adaptador sqlite3 → node:sqlite que usa la 7.0.1)
require('../tests/lib/cargar').habilitarNodeModulesDelRepo();
const log = console.log;

// ── DOM simulado ──────────────────────────────────────────────────────────
function comodin() {
  const fn = function () { return comodin(); };
  return new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'value' || k === 'textContent' || k === 'innerHTML' || k === 'id') return '';
      if (k === 'checked' || k === 'disabled' || k === 'hidden') return false;
      if (['firstChild', 'lastChild', 'nextSibling', 'parentNode', 'parentElement', 'firstElementChild'].includes(k)) return null;
      if (k === 'then') return undefined;
      if (k === 'length') return 0;
      if (k === Symbol.iterator) return function* () {};
      return comodin();
    },
    set() { return true; },
    construct() { return comodin(); },
  });
}

function crearEntorno(estado) {
  const elementos = new Map();
  const avisos = [];
  function elemento(id) {
    const clases = new Set();
    const base = {
      id: id || '', value: '', hidden: false, checked: false, disabled: false, textContent: '', innerHTML: '', title: '',
      style: {}, dataset: {}, options: [], selectedIndex: 0, children: [], selectionStart: null,
      firstChild: null, lastChild: null, parentNode: null, parentElement: null, nextSibling: null, firstElementChild: null,
      classList: {
        add: (...c) => c.forEach(x => clases.add(x)), remove: (...c) => c.forEach(x => clases.delete(x)),
        toggle: (c, f) => { const on = f === undefined ? !clases.has(c) : !!f; on ? clases.add(c) : clases.delete(c); return on; },
        contains: (c) => clases.has(c),
      },
      _l: {},
      addEventListener(t, fn) { (this._l[t] = this._l[t] || []).push(fn); },
      removeEventListener() {}, setAttribute(k, v) { this['attr_' + k] = v; }, getAttribute(k) { return this['attr_' + k] ?? null; },
      removeAttribute() {}, hasAttribute() { return false; },
      appendChild(c) { this.children.push(c); if (c && c.__esOpcion) this.options.push(c); return c; },
      removeChild() {}, remove() {}, closest() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; },
      focus() {}, blur() {}, click() {}, scrollIntoView() {}, dispatchEvent() { return true; }, insertAdjacentHTML() {},
      append() {}, prepend() {}, replaceChildren() {}, contains() { return false; },
      getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 }; },
      cloneNode() { return elemento(); }, matches() { return false; },
    };
    return new Proxy(base, {
      get(t, k) { if (k in t) return t[k]; if (typeof k === 'symbol') return undefined; return comodin(); },
      set(t, k, v) { t[k] = v; return true; },
    });
  }
  const porId = (id) => { if (!elementos.has(id)) elementos.set(id, elemento(id)); return elementos.get(id); };
  const radio = (id) => { const e = porId(id); e.checked = true; return e; };
  const documento = {
    getElementById: porId,
    querySelector(sel) {
      if (sel.includes('#myTabPartida') && sel.includes('active')) return porId(estado.partida);
      if (sel.includes('#myTabDestino') && sel.includes('active')) return porId(estado.destino);
      if (sel.includes('name="sistemaPartida"')) return radio(estado.datumP === 'MAGNA-SIRGAS' ? 'magnaSIRGASPartida' : 'datumBogotaPartida');
      if (sel.includes('name="sistemaLlegada"')) return radio(estado.datumD === 'MAGNA-SIRGAS' ? 'magnaSIRGASLlegada' : 'datumBogotaLlegada');
      return null;
    },
    querySelectorAll() { return []; },
    createElement() { const e = elemento(); e.__esOpcion = true; return e; },
    createTextNode() { return elemento(); },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    body: elemento('body'), documentElement: elemento('html'), readyState: 'complete', activeElement: null,
  };
  return { elementos, porId, documento, avisos };
}

function cargarApp(src, estado) {
  const ent = crearEntorno(estado);
  const reqBase = createRequire(path.join(src, 'view', 'index.ejs'));
  const req = (m) => {
    if (/mapa_(colombia|shape_colombia)\.js$/.test(m) || /leaflet/.test(m)) return comodin();
    return reqBase(m);
  };
  const ctx = {
    console: { log() {}, warn() {}, error(...a) { ent.avisos.push('console.error: ' + a.map(x => (x && x.stack) || String(x)).join(' ')); }, info() {}, debug() {} },
    document: ent.documento,
    alert: (m) => ent.avisos.push('alert: ' + m),
    setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask,
    Promise, Date, Math, Number, String, JSON, Map, Set, WeakMap, Array, Object, Error, TypeError, RangeError, Boolean, Proxy, Reflect,
    isNaN, isFinite, parseFloat, parseInt, Intl, Symbol, RegExp, CustomEvent: function () {}, Event: function () {},
    Option: function (texto, valor) {
      const e = ent.documento.createElement('option');
      e.textContent = texto || ''; e.value = valor === undefined ? (texto || '') : String(valor);
      return e;
    },
    fetch: async (ruta) => {
      const p = path.join(src, 'view', decodeURIComponent(String(ruta)));
      const texto = fs.readFileSync(p, 'utf8');
      return { ok: true, statusText: 'OK', text: async () => texto, json: async () => JSON.parse(texto) };
    },
    L: comodin(), bootstrap: undefined, ol: comodin(), proj4: comodin(), particlesJS() {}, pJSDom: [],
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    navigator: { clipboard: { writeText: async () => {} } },
    innerWidth: 1366, innerHeight: 768, matchMedia: () => ({ matches: false, addEventListener() {} }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    msNotify: (m) => ent.avisos.push('aviso: ' + m),
    require: req, module: { exports: {} }, __dirname: path.join(src, 'view'),
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const rel of ['js/numero-miles.js', 'js/conver_trans.js']) {
    const f = path.join(src, rel);
    if (fs.existsSync(f)) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
  }
  const boton = ent.porId('calcular_trans_cover');
  return { ...ent, ctx, calcular: async () => { for (const fn of boton._l.click || []) await fn.call(boton, {}); } };
}

// ── Lectura de lo que muestra la pantalla ─────────────────────────────────
function leerNumero(texto) {
  let s = String(texto == null ? '' : texto).replace(/metros|m\b/g, '').replace(/[\s  ]/g, '');
  if (!s) return null;
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c >= 0 && p >= 0) s = c > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c >= 0) s = s.replace(',', '.');
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

const SALIDAS = {
  'elipsoidal-tab-destino': ['latitud-hemisferio-destino', 'latitud-grados-destino', 'latitud-minutos-destino', 'latitud-segundos-destino',
    'longitud-hemisferio-destino', 'longitud-grados-destino', 'longitud-minutos-destino', 'longitud-segundos-destino', 'altura-destino-elipsoidal'],
  'elipsoidal-decimal-tab-destino': ['latitud-decimal-destino', 'longitud-decimal-destino', 'altura-destino-elipsoidal-decimal'],
  'origen-nacional-tab-destino': ['norte-destino', 'este-destino', 'altura-destino-origen-nacional'],
  'geocentrica-tab-destino': ['x-destino', 'y-destino', 'z-destino'],
  'plana-cartesiana-tab-destino': ['norte-pc-destino', 'este-pc-destino', 'altura-destino-plana-cartesiana'],
  'utm-tab-destino': ['norte-utm-destino', 'este-utm-destino', 'huso-destino', 'altura-destino-utm'],
  'gauss-kruger-tab-destino': ['norte-gk-destino', 'este-gk-destino', 'origen-gauss-destino', 'altura-destino-gauss-kruger'],
};

// Convierte lo leído a valores comparables: ángulos a grados decimales; texto (hemisferio,
// huso, origen) tal cual; números como número. Las alturas de destino solo se comparan
// cuando la 7.0.1 las muestra (partida geocéntrica).
function resultado(app, destino) {
  const v = {};
  const val = (id) => app.porId(id).value;
  if (destino === 'elipsoidal-tab-destino') {
    for (const ej of ['latitud', 'longitud']) {
      const g = leerNumero(val(`${ej}-grados-destino`)), m = leerNumero(val(`${ej}-minutos-destino`)), s = leerNumero(val(`${ej}-segundos-destino`));
      if (g == null || m == null || s == null) { v[ej] = null; continue; }
      const hem = val(`${ej}-hemisferio-destino`);
      v[ej] = (Math.abs(g) + m / 60 + s / 3600) * (hem === 'S' || hem === 'W' ? -1 : 1);
    }
    v.h = leerNumero(val('altura-destino-elipsoidal'));
    return v;
  }
  for (const id of SALIDAS[destino]) {
    const t = val(id);
    v[id] = /huso|origen-gauss/.test(id) ? String(t) : leerNumero(t);
  }
  return v;
}

// ── Puntos de prueba ──────────────────────────────────────────────────────
function puntos(n) {
  // Ciudades y extremos conocidos + una malla pseudoaleatoria reproducible.
  const fijos = [
    ['Bogotá', 4.598056, -74.075833, 2640], ['Medellín', 6.244203, -75.581212, 1495], ['Cali', 3.451647, -76.531985, 1018],
    ['Barranquilla', 10.963889, -74.796387, 18], ['Cartagena', 10.391049, -75.479426, 5], ['Leticia', -4.215278, -69.940556, 96],
    ['Riohacha', 11.544444, -72.907222, 3], ['Pasto', 1.213611, -77.281111, 2527], ['Cúcuta', 7.893907, -72.507820, 320],
    ['Mitú', 1.198333, -70.173333, 180], ['Puerto Carreño', 6.189167, -67.485833, 51], ['Tumaco', 1.798611, -78.815556, 2],
    ['Nevado del Ruiz', 4.895, -75.322, 5321], ['San Andrés', 12.584, -81.700, 6], ['Providencia', 13.348, -81.374, 30],
    ['Punta Gallinas', 12.459, -71.668, 10], ['Inírida', 3.865, -67.924, 95], ['Quibdó', 5.692, -76.658, 43],
  ].map(([nombre, phi, lambda, h]) => ({ nombre, phi, lambda, h }));
  let s = 20261125;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const out = [...fijos];
  while (out.length < n) {
    const phi = -4.2 + rnd() * 16.6, lambda = -79.0 + rnd() * 12.2;
    out.push({ nombre: `malla ${out.length}`, phi: +phi.toFixed(9), lambda: +lambda.toFixed(9), h: +(rnd() * 4000).toFixed(4) });
  }
  return out.slice(0, n);
}

const PARTIDAS = ['elipsoidal-tab-partida', 'elipsoidal-decimal-tab-partida', 'origen-nacional-tab-partida', 'geocentrica-tab-partida',
  'plana-cartesiana-tab-partida', 'utm-tab-partida', 'gauss-kruger-tab-partida'];
const DESTINOS = Object.keys(SALIDAS);
const PLANAS = new Set(['origen-nacional-tab-partida', 'plana-cartesiana-tab-partida', 'utm-tab-partida', 'gauss-kruger-tab-partida']);
const EQUIV = Object.fromEntries(PARTIDAS.map(p => [p, p.replace('-partida', '-destino')]));
const ALTURA = {
  'elipsoidal-tab-partida': 'altura-partida-elipsoidal', 'elipsoidal-decimal-tab-partida': 'altura-partida-elipsoidal-decimal',
  'origen-nacional-tab-partida': 'altura-partida-origen-nacional', 'plana-cartesiana-tab-partida': 'altura-partida-plana-cartesiana',
  'utm-tab-partida': 'altura-partida-utm', 'gauss-kruger-tab-partida': 'altura-partida-gauss-kruger',
};
const DATUMS = [['MAGNA-SIRGAS', 'MAGNA-SIRGAS'], ['BOGOTÁ', 'BOGOTÁ'], ['BOGOTÁ', 'MAGNA-SIRGAS'], ['MAGNA-SIRGAS', 'BOGOTÁ']];
const f9 = (x) => x.toFixed(9);

// Llena la partida a partir del punto (φ, λ, h en el datum de partida), con las
// funciones de la 7.0.1 para que ambas versiones reciban exactamente el mismo texto.
async function llenarPartida(app, R, partida, p, datum, idOrigen, conAltura) {
  const poner = (id, v) => { app.porId(id).value = v; };
  const cc = new R.CC(p.phi, p.lambda, p.h);
  const alt = conAltura ? f9(p.h) : '';
  if (partida === 'elipsoidal-tab-partida') {
    for (const [ej, v] of [['latitud', p.phi], ['longitud', p.lambda]]) {
      const a = Math.abs(v), g = Math.floor(a), mf = (a - g) * 60, m = Math.floor(mf), s = (mf - m) * 60;
      poner(`${ej}-grados-partida`, String(g)); poner(`${ej}-minutos-partida`, String(m)); poner(`${ej}-segundos-partida`, s.toFixed(9));
      poner(`${ej}-hemisferio-partida`, ej === 'latitud' ? (v < 0 ? 'S' : 'N') : (v < 0 ? 'W' : 'E'));
    }
  } else if (partida === 'elipsoidal-decimal-tab-partida') {
    poner('latitud-decimal-partida', p.phi.toFixed(11)); poner('longitud-decimal-partida', p.lambda.toFixed(11));
  } else if (partida === 'origen-nacional-tab-partida') {
    const r = await R.cc_a_planas(cc, await R.origen_nacional(datum), datum);
    poner('norte-partida', f9(r.norte)); poner('este-partida', f9(r.este));
  } else if (partida === 'geocentrica-tab-partida') {
    const g = await R.cc_a_geoc(cc, datum);
    poner('x-partida', f9(g.X)); poner('y-partida', f9(g.Y)); poner('z-partida', f9(g.Z));
  } else if (partida === 'plana-cartesiana-tab-partida') {
    const r = await R.cc_a_pc(cc, datum, idOrigen);
    poner('detalle-planas-partida', String(idOrigen)); poner('norte-pc-partida', f9(r.norte)); poner('este-pc-partida', f9(r.este));
  } else if (partida === 'utm-tab-partida') {
    const o = await R.origen_UTM(cc);
    const r = await R.cc_a_planas(cc, o, datum);
    poner('huso-partida', String(Math.ceil((p.lambda + 180) / 6))); poner('hemisferio-partida', p.phi >= 0 ? 'N' : 'S');
    poner('norte-utm-partida', f9(r.norte)); poner('este-utm-partida', f9(r.este));
  } else if (partida === 'gauss-kruger-tab-partida') {
    const nombre = R.nombreGK(p.lambda, datum);
    if (!nombre) return false;
    const r = await R.cc_a_planas(cc, await R.gauss_kruger(nombre, datum), datum);
    poner('origen-gauss-partida', nombre); poner('norte-gk-partida', f9(r.norte)); poner('este-gk-partida', f9(r.este));
  }
  if (ALTURA[partida]) poner(ALTURA[partida], alt);
  return true;
}

(async () => {
  const silencio = console.log; console.log = () => {};
  const reqRef = createRequire(path.join(REF, 'view', 'index.ejs'));
  const cc = reqRef('../controller/conversion_coordenadas.js');
  const og = reqRef('../controller/origen.js');
  const { nombreOrigenGauss } = require(path.join(SRC, 'nucleo', 'todos.js'));
  const R = {
    CC: reqRef('../class/coord_curvilineas.js'), cc_a_planas: cc.curvilineas_a_planas, cc_a_geoc: cc.curvilineas_a_geocentricas,
    cc_a_pc: cc.curvilineas_a_planas_cartesianas, origen_nacional: og.origen_nacional, gauss_kruger: og.gauss_kruger,
    origen_UTM: og.origen_UTM, nombreGK: nombreOrigenGauss,
  };
  const datumRef = reqRef('../controller/datum_transformacion_magna5.js');
  const datumNuevo = require(path.join(SRC, 'nucleo', 'datum.js'));
  console.log = silencio;

  // Orígenes cartesianos: los que son idénticos en las dos bases (los corregidos se excluyen).
  const abrir = (src) => new DatabaseSync(path.join(src, 'db', 'coord_planas_cartesianas_igac.db3'), { readOnly: true });
  const q = 'select o.id, o.latitud, o.longitud, o.norte, o.este, o.plano_proyeccion, s.nombre as sistema from origen_cartografico o join sistema_referencia s on s.id = o.fk_sistema order by o.id';
  const oa = Object.fromEntries(abrir(REF).prepare(q).all().map(r => [r.id, { ...r }]));
  const ob = Object.fromEntries(abrir(SRC).prepare(q).all().map(r => [r.id, { ...r }]));
  const iguales = Object.keys(oa).filter(id => ob[id] && ['latitud', 'longitud', 'norte', 'este', 'plano_proyeccion', 'sistema'].every(c => oa[id][c] === ob[id][c]));
  const corregidos = Object.keys(oa).filter(id => !iguales.includes(id));
  const origenesPorDatum = { 'MAGNA-SIRGAS': iguales.filter(id => oa[id].sistema === 'MAGNA-SIRGAS'), 'BOGOTÁ': iguales.filter(id => oa[id].sistema !== 'MAGNA-SIRGAS') };

  const pts = puntos(N_PUNTOS);
  const informe = { comparados: 0, valores: 0, identicos: 0, diferencias: [], excluidos: {}, errores: [], soloEnUna: [] };
  const excluir = (motivo) => { informe.excluidos[motivo] = (informe.excluidos[motivo] || 0) + 1; };
  const TOL = { ang: 1e-9 * 0 + 5e-12, m: 1e-6 }; // lo que muestran: 12 decimales en grados, 8 en segundos, 6 en metros

  let k = 0;
  for (const [datumP, datumD] of DATUMS) {
    for (const partida of PARTIDAS) {
      for (const destino of DESTINOS) {
        if (datumP === datumD && EQUIV[partida] === destino) continue;           // redundante, bloqueado en ambas
        if (PLANAS.has(partida) && destino === 'geocentrica-tab-destino') continue; // bloqueado en ambas
        // Una carga de la app por combinación y versión; entre puntos se vacían los campos.
        const estado = { partida, destino, datumP, datumD };
        console.log = () => {};
        const apps = { ref: cargarApp(REF, estado), nuevo: cargarApp(SRC, estado) };
        console.log = silencio;
        for (const p0 of pts) {
          k++;
          // Origen cartesiano cercano al punto, idéntico en las dos bases
          const elegirOrigen = (datum) => {
            const lista = origenesPorDatum[datum];
            let mejor = null, dmin = Infinity;
            for (const id of lista) { const o = oa[id]; const d = (o.latitud - p0.phi) ** 2 + (o.longitud - p0.lambda) ** 2; if (d < dmin) { dmin = d; mejor = id; } }
            return mejor;
          };
          const idPartida = elegirOrigen(datumP), idDestino = elegirOrigen(datumD);
          // Datum distinto: excluir donde la región difiere (polígono vs rectángulo) o la 7.0.1 no tiene región
          if (datumP !== datumD) {
            const rr = datumRef.buscarRegionTransformacion(p0.phi, p0.lambda);
            const rn = datumNuevo.buscarRegion(p0.phi, p0.lambda, datumP);
            if (!rr) { excluir('datum: la 7.0.1 no tiene región (rectángulo)'); continue; }
            if (!rn.dentroDeRegion || rn.region.nombre !== rr.nombre) { excluir('datum: región por polígono ≠ rectángulo'); continue; }
          }
          // La 7.0.1 solo pide altura con destino geocéntrico; sin ella usa h = 0.
          const conAltura = destino === 'geocentrica-tab-destino';
          const p = { ...p0, h: conAltura ? p0.h : 0 };
          const res = {};
          for (const [nombre, src] of [['ref', REF], ['nuevo', SRC]]) {
            console.log = () => {};
            try {
              const app = apps[nombre];
              app.avisos.length = 0;
              for (const el of app.elementos.values()) if (typeof el.value === 'string') el.value = '';
              app.porId('modo-origen-plana-partida').value = 'igac';
              app.porId('modo-origen-plana-destino').value = 'igac';
              app.porId('detalle-planas-destino').value = String(idDestino);
              const ok = await llenarPartida(app, R, partida, p, datumP, idPartida, conAltura);
              if (!ok) { res[nombre] = { omitido: true }; continue; }
              await app.calcular();
              res[nombre] = { v: resultado(app, destino), avisos: app.avisos };
            } catch (e) {
              res[nombre] = { error: (e && e.stack) || String(e) };
            } finally { console.log = silencio; }
          }
          if (res.ref.omitido || res.nuevo.omitido) { excluir('Gauss-Krüger: longitud fuera de los orígenes'); continue; }
          if (res.ref.error || res.nuevo.error) { informe.errores.push({ partida, destino, datumP, datumD, punto: p0.nombre, ref: res.ref.error, nuevo: res.nuevo.error }); continue; }
          const inversa = datumP === 'MAGNA-SIRGAS' && datumD === 'BOGOTÁ';
          informe.comparados++;
          for (const campo of Object.keys(res.ref.v)) {
            const a = res.ref.v[campo], b = res.nuevo.v[campo];
            // Altura de destino: la 7.0.1 solo la muestra con partida geocéntrica.
            if (/altura|^h$/.test(campo) && partida !== 'geocentrica-tab-partida') continue;
            if (a == null && b == null) continue;
            informe.valores++;
            if (a === b) { informe.identicos++; continue; }
            // Geocéntricas → geográficas: la 7.0.1 muestra el campo h pero lo deja vacío.
            if (a == null && typeof b === 'number' && /altura|^h$/.test(campo) && /^elipsoidal/.test(destino)) {
              excluir('h de geográficas con partida geocéntrica: la 7.0.1 deja el campo vacío'); continue;
            }
            if (a == null || b == null || typeof a === 'string' || typeof b === 'string') {
              informe.soloEnUna.push({ partida, destino, datumP, datumD, punto: p0.nombre, campo, ref: a, nuevo: b, avisosRef: res.ref.avisos.slice(0, 2), avisosNuevo: res.nuevo.avisos.slice(0, 2) });
              continue;
            }
            const esAng = /latitud|longitud|^phi$|^lambda$/.test(campo);
            const d = b - a;
            const dm = esAng ? d * 111320 : d;     // diferencia aproximada en metros
            const tol = esAng ? 1e-11 * 111320 : TOL.m;
            if (inversa && Math.abs(dm) <= 0.013) { excluir('inversa MAGNA → Bogotá dentro de 13 mm (corrección conservada)'); continue; }
            if (Math.abs(dm) <= tol) { informe.identicos++; continue; } // mismo valor al último decimal mostrado
            informe.diferencias.push({ partida, destino, datumP, datumD, punto: p0.nombre, campo, ref: a, nuevo: b, dif_m: dm });
          }
        }
      }
    }
  }
  // ── Campos de altura visibles en cada combinación ───────────────────────
  // 7.0.1: manejadores de clic en las pestañas. Este repo: actualizarAlturasVisibles().
  // Con el mismo datum deben coincidir; con datums distintos este repo agrega la
  // altura de partida como opcional (decisión de Michael, 2026-11-25).
  const DIVS = [...Object.values(ALTURA), 'altura-partida-origen-usuario', ...Object.values(SALIDAS).flat().filter(id => /^altura-destino/.test(id)), 'altura-destino-origen-usuario'].map(id => 'div-' + id);
  informe.campos = { combinaciones: 0, iguales: 0, distintas: [] };
  for (const [datumP, datumD] of DATUMS) {
    for (const partida of [...PARTIDAS, 'origen-usuario-tab-partida']) {
      for (const destino of [...DESTINOS, 'origen-usuario-tab-destino']) {
        if (datumP === datumD && EQUIV[partida] === destino) continue;
        if ((PLANAS.has(partida) || partida === 'origen-usuario-tab-partida') && destino === 'geocentrica-tab-destino') continue;
        const estado = { partida, destino, datumP, datumD };
        const vis = {};
        for (const [nombre, src] of [['ref', REF], ['nuevo', SRC]]) {
          console.log = () => {};
          const app = cargarApp(src, estado);
          for (const id of DIVS) app.porId(id).hidden = true;   // como en la vista al abrir
          if (nombre === 'ref') {
            for (const t of ['myTabPartida', 'myTabDestino']) for (const fn of app.porId(t)._l.click || []) await fn.call(app.porId(t), {});
          } else {
            await vm.runInContext('actualizarAlturasVisibles()', app.ctx);
          }
          console.log = silencio;
          vis[nombre] = DIVS.filter(id => !app.porId(id).hidden).map(id => id.replace('div-altura-', ''));
        }
        informe.campos.combinaciones++;
        // Datums distintos: la altura de partida opcional es la única diferencia admitida.
        const extra = vis.nuevo.filter(x => !vis.ref.includes(x));
        const falta = vis.ref.filter(x => !vis.nuevo.includes(x));
        const idOpcional = (({ ...ALTURA, 'origen-usuario-tab-partida': 'altura-partida-origen-usuario' })[partida] || '').replace('altura-', '');
        const admitida = datumP !== datumD && falta.length === 0 && extra.length === 1 && extra[0] === idOpcional;
        if ((extra.length || falta.length) && !admitida) informe.campos.distintas.push({ datumP, datumD, partida, destino, ref: vis.ref, nuevo: vis.nuevo });
        else informe.campos.iguales++;
      }
    }
  }
  informe.origenes = { iguales: iguales.length, corregidos: corregidos.length };
  log(`Conversión y transformación — 7.0.1 frente a ${path.relative(RAIZ, SRC) || SRC}`);
  log(`Puntos: ${pts.length}; casos comparados: ${informe.comparados}; valores: ${informe.valores}; idénticos al último decimal mostrado: ${informe.identicos}`);
  log(`Orígenes cartesianos iguales en ambas bases: ${iguales.length}; corregidos (excluidos): ${corregidos.length}`);
  log('Excluidos a propósito:'); Object.entries(informe.excluidos).forEach(([m, n]) => log(`  ${m}: ${n}`));
  log(`Diferencias numéricas: ${informe.diferencias.length}`);
  const porCombo = {};
  for (const d of informe.diferencias) {
    const c = `${d.datumP}→${d.datumD} ${d.partida.replace('-tab-partida', '')} → ${d.destino.replace('-tab-destino', '')} ${d.campo}`;
    const e = porCombo[c] || (porCombo[c] = { n: 0, max: 0, ej: d }); e.n++; if (Math.abs(d.dif_m) > e.max) { e.max = Math.abs(d.dif_m); e.ej = d; }
  }
  Object.entries(porCombo).sort((a, b) => b[1].max - a[1].max).slice(0, 60)
    .forEach(([c, e]) => log(`  ${c}: ${e.n} casos, máx ${e.max.toExponential(3)} m (p. ej. ${e.ej.punto}: 7.0.1 ${e.ej.ref} / nuevo ${e.ej.nuevo})`));
  log(`Valores presentes solo en una versión o texto distinto: ${informe.soloEnUna.length}`);
  const porCombo2 = {};
  for (const d of informe.soloEnUna) { const c = `${d.datumP}→${d.datumD} ${d.partida.replace('-tab-partida', '')} → ${d.destino.replace('-tab-destino', '')} ${d.campo}`; (porCombo2[c] = porCombo2[c] || []).push(d); }
  Object.entries(porCombo2).slice(0, 40).forEach(([c, l]) => log(`  ${c}: ${l.length} (p. ej. ${l[0].punto}: 7.0.1 ${JSON.stringify(l[0].ref)} / nuevo ${JSON.stringify(l[0].nuevo)}; avisos 7.0.1 ${JSON.stringify(l[0].avisosRef)} nuevo ${JSON.stringify(l[0].avisosNuevo)})`));
  log(`Campos de altura visibles: ${informe.campos.combinaciones} combinaciones, ${informe.campos.iguales} como la 7.0.1 (con datums distintos, más la altura opcional de partida), ${informe.campos.distintas.length} distintas`);
  informe.campos.distintas.slice(0, 20).forEach(c => log(`  ${c.datumP}→${c.datumD} ${c.partida} → ${c.destino}: 7.0.1 ${JSON.stringify(c.ref)} / nuevo ${JSON.stringify(c.nuevo)}`));
  log(`Errores de ejecución: ${informe.errores.length}`);
  informe.errores.slice(0, 5).forEach(e => log(`  ${e.datumP}→${e.datumD} ${e.partida} → ${e.destino} (${e.punto}):\n    7.0.1: ${(e.ref || '').split('\n')[0]}\n    nuevo: ${(e.nuevo || '').split('\n')[0]}`));
  if (SALIDA) fs.writeFileSync(SALIDA, JSON.stringify(informe, null, 1));
  process.exit(informe.diferencias.length || informe.soloEnUna.length || informe.errores.length || informe.campos.distintas.length ? 1 : 0);
})().catch(e => { console.log = log; console.error(e); process.exit(2); });
