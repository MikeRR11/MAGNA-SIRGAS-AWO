// Acceso de solo lectura a la base de parámetros (elipsoides, orígenes,
// departamentos y municipios). Usa el módulo node:sqlite que trae Node
// (Electron 45 incluye Node 24), en lugar del módulo nativo sqlite3, que
// necesitaba binarios precompilados o Visual Studio para instalarse.
// La interfaz (open/getAll/getOne/run/close, asíncrona) no cambia.
//
// Rendimiento: la base es de solo lectura y no cambia mientras la app está
// abierta, así que
//   - se abre UNA sola vez por proceso y la comparten todas las instancias
//     (open() y close() ya no abren ni cierran el archivo en cada cálculo);
//   - cada consulta se prepara una sola vez;
//   - el resultado de cada consulta (texto + parámetros) se guarda en memoria.
// Cada llamada devuelve copias nuevas de las filas, de modo que quien las
// reciba puede modificarlas sin afectar a nadie más. Los valores son los
// mismos REAL de 64 bits leídos de la base: los resultados no cambian.
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

function resolveDbPath() {
    const sourceDbPath = path.resolve(__dirname, '../db/coord_planas_cartesianas_igac.db3');

    if (sourceDbPath.includes(`${path.sep}app.asar${path.sep}`)) {
        return sourceDbPath.replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`);
    }

    return sourceDbPath;
}

// node:sqlite devuelve filas con prototipo nulo; se copian a objetos normales
// para que el resto del código las trate igual que antes.
const fila = (r) => (r ? Object.assign({}, r) : r);

// Estado compartido por proceso.
let baseCompartida = null;
const sentencias = new Map();   // texto SQL → sentencia preparada
const resultados = new Map();   // modo + SQL + parámetros → filas
const MAX_RESULTADOS = 5000;    // tope de seguridad de la memoria

function base(ruta) {
    if (!baseCompartida) baseCompartida = new DatabaseSync(ruta, { readOnly: true });
    return baseCompartida;
}

function sentencia(db, query) {
    let s = sentencias.get(query);
    if (!s) { s = db.prepare(query); sentencias.set(query, s); }
    return s;
}

function consultar(db, modo, query, params) {
    const clave = modo + '\n' + query + '\n' + JSON.stringify(params);
    if (resultados.has(clave)) return resultados.get(clave);
    const s = sentencia(db, query);
    const r = modo === 'all' ? s.all(...params) : s.get(...params);
    if (resultados.size >= MAX_RESULTADOS) resultados.clear();
    resultados.set(clave, r);
    return r;
}

class conexion {
    constructor() {
        this.dbFilePath = resolveDbPath();
        this.db = null;
    }

    // «Abre» la base en solo lectura (reutiliza la conexión del proceso).
    async open() {
        this.db = base(this.dbFilePath);
        return this.db;
    }

    // Consulta sin retorno de datos. La base es de solo lectura: cualquier
    // escritura falla igual que antes (OPEN_READONLY).
    async run(query, params = []) {
        return this.db.prepare(query).run(...params).lastInsertRowid;
    }

    // Todas las filas de una consulta (SELECT).
    async getAll(query, params = []) {
        return consultar(this.db, 'all', query, params).map(fila);
    }

    // Una sola fila (o undefined si no hay).
    async getOne(query, params = []) {
        return fila(consultar(this.db, 'get', query, params));
    }

    // Suelta la conexión de esta instancia. El archivo queda abierto para el
    // resto de la app (se puede llamar más de una vez).
    async close() {
        this.db = null;
        return true;
    }
}

module.exports = conexion;
