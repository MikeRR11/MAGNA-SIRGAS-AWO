// node test/origenes.test.js
// Consistencia de los orígenes cartográficos (src/db/coord_planas_cartesianas_igac.db3):
//  1. Ningún origen BOGOTÁ o MAGNA-SIRGAS difiere ≥ 3″ de lo que le corresponde por su
//     propio N/E (Gauss-Krüger inverso); es el error corregido el 2026-11-12 (120 filas:
//     Medellín con 23 km de corrimiento, Algeciras con longitud +75,3, etc.).
//  2. Los únicos pares que no se pueden verificar y tienen una diferencia BOGOTÁ/MAGNA
//     fuera de lo físico son los 13 pendientes de contraste con el IGAC (lista abajo).
//  3. La etiqueta que ven los usuarios en las listas de orígenes es única por
//     municipio/sistema/corregimiento (antes había orígenes distintos con el mismo texto).
// Detalle: docs/origenes-cartograficos.md · herramienta: tools/validar_origenes.js
const assert = require('assert');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { analizar } = require(path.join(__dirname, '..', 'tools', 'validar_origenes.js'));
const { ETIQUETA_ORIGEN_SQL } = require(path.join(__dirname, '..', 'src', 'db', 'etiqueta_origen.js'));

const DB = path.join(__dirname, '..', 'src', 'db', 'coord_planas_cartesianas_igac.db3');

// Pares (id BOGOTÁ) sin verificar con diferencia anómala: pendientes de la fuente del IGAC.
// Si se corrigen, bórrelos de aquí; si aparece uno nuevo, esta prueba falla.
const PENDIENTES_IGAC = [109, 403, 1487, 1493, 1497, 1695, 1819, 1875, 1973, 2473, 2557, 2631, 2655];

const { pares } = analizar(DB);

const erroneos = pares.filter(p => p.corregir);
assert.deepStrictEqual(
  erroneos.map(p => `${p.corregir.id} ${p.b.d} [${p.corregir.sistema}] Δ=${p.corregir.desv.toFixed(1)}″`), [],
  'Orígenes cuyo lat/lon no corresponde a su propio N/E');

const anomalos = pares.filter(p => p.anomalo).map(p => p.b.id).sort((a, b) => a - b);
assert.deepStrictEqual(anomalos, PENDIENTES_IGAC, 'Pares anómalos distintos de los 13 pendientes del IGAC');

const db = new DatabaseSync(DB, { readOnly: true });
const filas = db.prepare(`select o.id, o.fk_municipio mun, o.fk_sistema sis, ifnull(o.fk_corregimiento, 0) corr,
  ${ETIQUETA_ORIGEN_SQL} as etiqueta from origen_cartografico o`).all();
const vistas = new Map();
for (const f of filas) {
  const clave = `${f.mun}|${f.sis}|${f.corr}|${f.etiqueta}`;
  assert.ok(!vistas.has(clave), `Etiqueta repetida: ids ${vistas.get(clave)} y ${f.id} («${f.etiqueta}»)`);
  vistas.set(clave, f.id);
}
// Medellín: los dos orígenes sin año y los dos de 2010 deben distinguirse en la lista.
const medellin = filas.filter(f => f.mun === '05001' && f.sis === 2).map(f => f.etiqueta);
assert.ok(medellin.filter(e => e.startsWith('ANTIOQUIA - MEDELLÍN [N ')).length === 2, 'Medellín sin año: dos etiquetas distintas');
assert.ok(medellin.filter(e => e.startsWith('ANTIOQUIA - MEDELLÍN - 2010 [N ')).length === 2, 'Medellín 2010: dos etiquetas distintas');
db.close();

console.log(`OK: ${pares.length} pares BOGOTÁ/MAGNA consistentes con su N/E (13 pendientes del IGAC conocidos); ${filas.length} etiquetas de origen únicas.`);
