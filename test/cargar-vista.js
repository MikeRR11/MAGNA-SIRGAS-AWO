// Carga un script de vista (renderer) en Node con un DOM ficticio, para poder
// llamar sus funciones de cálculo sin abrir Electron. Las rutas relativas de
// require() y fetch() se resuelven como en la app: desde src/view/.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createRequire } = require('module');

const VIEW_DIR = path.join(__dirname, '..', 'src', 'view');

// Objeto "comodín": cualquier propiedad devuelve otro comodín y se puede llamar.
function comodin() {
  const fn = function () { return comodin(); };
  return new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'value' || k === 'textContent' || k === 'innerHTML') return '';
      if (k === 'checked' || k === 'disabled' || k === 'hidden') return false;
      if (k === 'then') return undefined;
      if (k === 'length') return 0;
      if (k === Symbol.iterator) return function* () {};
      return comodin();
    },
    set() { return true; },
  });
}

function crearContexto() {
  const documento = comodin();
  const ctx = {
    console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
    document: documento,
    alert() {},
    setTimeout, clearTimeout, setInterval, clearInterval,
    Promise, Date, Math, Number, String, JSON, Map, Set, Array, Object, Error,
    isNaN, isFinite, parseFloat, parseInt, Intl, Symbol, RegExp,
    fetch: async (ruta) => {
      const p = path.join(VIEW_DIR, decodeURIComponent(String(ruta)));
      const texto = fs.readFileSync(p, 'utf8');
      return { ok: true, statusText: 'OK', text: async () => texto, json: async () => JSON.parse(texto) };
    },
    L: comodin(),
    bootstrap: comodin(),
    localStorage: { getItem() { return null; }, setItem() {} },
  };
  ctx.window = ctx;
  ctx.require = createRequire(path.join(VIEW_DIR, 'index.ejs'));
  ctx.module = { exports: {} };
  return vm.createContext(ctx);
}

function cargarVista(archivos, nombres) {
  const ctx = crearContexto();
  for (const rel of [].concat(archivos)) {
    const codigo = fs.readFileSync(path.join(VIEW_DIR, rel), 'utf8');
    vm.runInContext(codigo, ctx, { filename: rel });
  }
  const out = {};
  for (const n of nombres) out[n] = vm.runInContext(`typeof ${n} !== 'undefined' ? ${n} : undefined`, ctx);
  out.__ctx = ctx;
  return out;
}

module.exports = { cargarVista };
