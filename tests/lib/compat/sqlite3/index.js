'use strict';
// Adaptador mínimo del módulo «sqlite3» sobre node:sqlite (incluido en Node ≥ 22.5).
//
// La versión publicada 1.0.0 lee la base de parámetros con el módulo nativo
// sqlite3; la rama de mejoras lo sustituyó por node:sqlite y lo quitó de
// node_modules. Este adaptador existe SOLO para que tools/generar_golden.js
// pueda seguir ejecutando el código de la rama base sin instalar nada. Se usa
// únicamente si el sqlite3 real no está instalado (va al final de NODE_PATH).
//
// Cubre lo que usa src/db/conexion.js de la versión base: Database(ruta, modo, cb),
// all, get, run, close, y verbose(). Las lecturas son los mismos REAL de 64 bits
// de la base, de modo que los resultados numéricos no dependen del controlador
// (comprobado: el golden generado con el sqlite3 real y con este adaptador es idéntico).
const { DatabaseSync } = require('node:sqlite');

const fila = (r) => (r ? Object.assign({}, r) : r);
const diferido = (cb, ctx, ...a) => { if (typeof cb === 'function') setImmediate(() => cb.apply(ctx, a)); };

class Database {
  constructor(ruta, modo, cb) {
    if (typeof modo === 'function') { cb = modo; modo = undefined; }
    let err = null;
    try { this._db = new DatabaseSync(ruta, { readOnly: modo === OPEN_READONLY }); } catch (e) { err = e; }
    diferido(cb, this, err);
  }
  _ejecutar(metodo, sql, params, cb) {
    if (typeof params === 'function') { cb = params; params = []; }
    let res, err = null;
    try { res = this._db.prepare(sql)[metodo](...(params || [])); } catch (e) { err = e; }
    return [err, res, cb];
  }
  all(sql, params, cb) { const [e, r, c] = this._ejecutar('all', sql, params, cb); diferido(c, this, e, e ? undefined : r.map(fila)); return this; }
  get(sql, params, cb) { const [e, r, c] = this._ejecutar('get', sql, params, cb); diferido(c, this, e, e ? undefined : fila(r)); return this; }
  run(sql, params, cb) { const [e, r, c] = this._ejecutar('run', sql, params, cb); diferido(c, { lastID: r ? Number(r.lastInsertRowid) : undefined, changes: r ? Number(r.changes) : undefined }, e); return this; }
  close(cb) { let err = null; try { this._db.close(); } catch (e) { err = e; } diferido(cb, this, err); }
}

const OPEN_READONLY = 1, OPEN_READWRITE = 2, OPEN_CREATE = 4;
const api = { Database, OPEN_READONLY, OPEN_READWRITE, OPEN_CREATE, verbose() { return api; }, __adaptador_node_sqlite: true };
module.exports = api;
