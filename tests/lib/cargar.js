'use strict';
// Carga el código de MAGNA-SIRGAS PRO 7 en Node, sin Electron ni DOM.
//
// - Los módulos CommonJS de src/class y src/controller se cargan con require().
// - Los scripts de vista (src/view/controller/*.js, src/js/*.js) son scripts de
//   navegador: se ejecutan en un contexto vm con un DOM ficticio («comodín»).
//   Si las funciones de cálculo están encerradas en un cierre
//   (document.addEventListener('DOMContentLoaded', () => { ... })), se inyecta
//   una línea de exportación dentro del cierre para poder llamarlas. Eso NO
//   modifica el archivo en disco: solo el texto que se ejecuta en memoria.
//
// El directorio src es un parámetro para poder cargar tanto el árbol de trabajo
// como una copia de la versión base (etiqueta v1.0.0-publicada).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Module = require('module');

const RAIZ = path.join(__dirname, '..', '..');

// Permite que una copia de src/ fuera del repo encuentre node_modules del repo.
function habilitarNodeModulesDelRepo() {
  const nm = path.join(RAIZ, 'node_modules');
  // Al final va tests/lib/compat: un adaptador de «sqlite3» sobre node:sqlite que
  // solo se usa si el sqlite3 real no está instalado (lo necesita la rama base).
  const compat = path.join(__dirname, 'compat');
  const actual = (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean);
  if (!actual.includes(nm)) {
    process.env.NODE_PATH = [nm, ...actual, compat].join(path.delimiter);
    Module._initPaths();
  }
  // node:sqlite todavía avisa de que es experimental en Node 22; no aporta nada aquí.
  const emitir = process.emitWarning;
  process.emitWarning = function (aviso, ...resto) {
    const texto = typeof aviso === 'string' ? aviso : (aviso && aviso.message) || '';
    if (/SQLite is an experimental feature/.test(texto)) return;
    return emitir.call(process, aviso, ...resto);
  };
}

// ¿Qué controlador de sqlite se está usando? (para dejarlo anotado en los informes)
function controladorSqlite(srcDir) {
  try {
    const texto = fs.readFileSync(path.join(srcDir, 'db', 'conexion.js'), 'utf8');
    if (/node:sqlite/.test(texto)) return 'node:sqlite (incluido en Node)';
    const m = require('sqlite3');
    return m.__adaptador_node_sqlite ? 'adaptador de pruebas sqlite3→node:sqlite (el módulo sqlite3 original no está instalado)' : 'sqlite3 (módulo nativo original)';
  } catch (_) { return 'desconocido'; }
}

// ── Silenciador de consola ────────────────────────────────────────────────
// El código de la app escribe mucho en consola (conexiones sqlite, etc.).
const consolaReal = { log: console.log, error: console.error, warn: console.warn, info: console.info, debug: console.debug };
const erroresCapturados = [];
function silenciarConsola() {
  console.log = console.info = console.debug = console.warn = () => {};
  console.error = (...a) => { erroresCapturados.push(a.map(String).join(' ')); };
}
function restaurarConsola() { Object.assign(console, consolaReal); }
function decir(...a) { consolaReal.log(...a); }

// ── DOM ficticio ──────────────────────────────────────────────────────────
function comodin() {
  const fn = function () { return comodin(); };
  return new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'value' || k === 'textContent' || k === 'innerHTML' || k === 'id') return '';
      if (k === 'checked' || k === 'disabled' || k === 'hidden') return false;
      // Evita bucles infinitos del tipo while (el.firstChild) el.removeChild(...)
      if (k === 'firstChild' || k === 'lastChild' || k === 'nextSibling' || k === 'parentNode') return null;
      if (k === 'then') return undefined;
      if (k === 'length') return 0;
      if (k === Symbol.iterator) return function* () {};
      return comodin();
    },
    set() { return true; },
    construct() { return comodin(); },
  });
}

// Inversa de matriz (Gauss-Jordan con pivoteo parcial). Sustituye a math.inv de
// math.js, que la app carga desde un CDN y no está disponible sin red.
function invertirMatriz(M) {
  const n = M.length;
  const A = M.map((f, i) => [...f.map(Number), ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-300) throw new Error('Matriz singular');
    [A[c], A[p]] = [A[p], A[c]];
    const piv = A[c][c];
    for (let j = 0; j < 2 * n; j++) A[c][j] /= piv;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = A[r][c];
      if (f === 0) continue;
      for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j];
    }
  }
  return A.map(f => f.slice(n));
}

function crearContexto(srcDir, opciones) {
  const viewDir = path.join(srcDir, 'view');
  const selectores = opciones.valores || {};
  const documento = new Proxy(comodin(), {
    get(t, k) {
      if (k === 'getElementById') {
        return (id) => (id in selectores ? { value: selectores[id], addEventListener() {} } : comodin());
      }
      if (k === 'addEventListener') {
        return (evento, cb) => {
          if (evento === 'DOMContentLoaded' && opciones.ejecutarDOMContentLoaded) cb();
        };
      }
      return t[k];
    },
  });
  const ctx = {
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {}, table() {} },
    document: documento,
    alert() {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    fetch: async (ruta) => {
      const p = path.join(viewDir, decodeURIComponent(String(ruta)));
      if (!fs.existsSync(p)) return { ok: false, statusText: 'No encontrado', text: async () => '', json: async () => ({}) };
      const texto = fs.readFileSync(p, 'utf8');
      return { ok: true, statusText: 'OK', text: async () => texto, json: async () => JSON.parse(texto) };
    },
    L: comodin(),
    bootstrap: comodin(),
    XLSX: comodin(),
    math: { inv: invertirMatriz },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    navigator: { clipboard: comodin() },
    selectores,
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.require = Module.createRequire(path.join(viewDir, 'index.ejs'));
  ctx.module = { exports: {} };
  ctx.exports = ctx.module.exports;
  return vm.createContext(ctx);
}

// Carga uno o varios scripts de vista (rutas relativas a src/) y devuelve las
// funciones pedidas. Las que no existan vuelven como undefined.
function cargarVista(srcDir, archivos, nombres, opciones = {}) {
  const ctx = crearContexto(srcDir, opciones);
  const exportar = `;(function(){var e=(window.__exp=window.__exp||{});` +
    nombres.map(n => `try{if(typeof ${n}!=='undefined'&&e.${n}===undefined)e.${n}=${n};}catch(_){}`).join('') + `})();`;
  for (const rel of [].concat(archivos)) {
    const ruta = path.join(srcDir, rel);
    if (!fs.existsSync(ruta)) throw new Error(`No existe ${rel} en ${srcDir}`);
    let codigo = fs.readFileSync(ruta, 'utf8').replace(/^﻿/, '');
    if (codigo.charCodeAt(0) === 0xFEFF) codigo = codigo.slice(1); // BOM
    if (opciones.ejecutarDOMContentLoaded) {
      // Inyecta la exportación antes de cada «});» en columna 0 (cierre de un bloque de
      // primer nivel, p. ej. el del DOMContentLoaded). Dentro de un bloque que no se
      // ejecuta no tiene efecto.
      // Primero se prueba también con cierres sangrados hasta 4 espacios (hay vistas
      // cuyo DOMContentLoaded termina así); si eso no compila, solo columna 0.
      const original = codigo;
      for (const patron of [/^ {0,4}\}\);?[ \t]*\r?$/gm, /^\}\);/gm]) {
        codigo = original.replace(patron, (m) => exportar + '\n' + m);
        try { new vm.Script(codigo, { filename: ruta }); break; } catch (e) {
          if (!(e instanceof SyntaxError)) throw e;
          codigo = original;
        }
      }
    }
    codigo += '\n' + exportar + '\n';
    vm.runInContext(codigo, ctx, { filename: ruta });
  }
  const out = {};
  for (const n of nombres) out[n] = ctx.__exp ? ctx.__exp[n] : undefined;
  out.__ctx = ctx;
  return out;
}

// Convierte cualquier resultado (objetos de otro realm, clases con getters) en
// datos planos comparables.
function aplanar(o) {
  if (o === undefined) return null;
  if (o === null || typeof o !== 'object') {
    if (typeof o === 'number' && !Number.isFinite(o)) return String(o);
    return o;
  }
  if (Array.isArray(o) || (typeof o.length === 'number' && typeof o !== 'function' && Symbol.iterator in Object(o))) {
    return Array.from(o, aplanar);
  }
  if (o instanceof Date || Object.prototype.toString.call(o) === '[object Date]') return o.toISOString();
  const r = {};
  for (const k of Object.keys(o)) r[k.replace(/^_/, '')] = aplanar(o[k]);
  return r;
}

module.exports = {
  RAIZ, cargarVista, aplanar, invertirMatriz, habilitarNodeModulesDelRepo, controladorSqlite,
  silenciarConsola, restaurarConsola, decir, erroresCapturados,
};
