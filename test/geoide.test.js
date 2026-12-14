// node test/geoide.test.js
// La ondulación que muestra «Conversión y transformación» (src/controller/geoide.js)
// debe ser idéntica a la del módulo «Ondulación Geoidal» guardada en referencia.json.
const assert = require('assert');
const path = require('path');
const geoide = require(path.join(__dirname, '..', 'src', 'controller', 'geoide.js'));
const ref = require('./referencia.json').ondulacion;

const PUNTOS = { bogota: [4.5962, -74.0758], antioquia: [6.25184, -75.56359], narino: [1.21361, -77.28111] };
const MODELOS = { geocol2004: 'GEOCOL2004', geocol2023: 'QGeoidCOL2023' };
let n = 0;
for (const [clave, modelo] of Object.entries(MODELOS)) {
  for (const [nom, [lat, lon]] of Object.entries(PUNTOS)) {
    assert.strictEqual(geoide.ondulacion(lat, lon, modelo).valor, ref[`${clave}/${nom}`], `${modelo} ${nom}`);
    n++;
  }
}
assert.strictEqual(geoide.MODELO_DEFECTO, 'QGeoidCOL2023');
assert.strictEqual(geoide.ondulacion(20, -60).fueraDeGrilla, true);
assert.strictEqual(geoide.ondulacion(NaN, -74).fueraDeGrilla, true);
// Borde este de la grilla: antes daba NaN en el módulo de ondulación.
assert.ok(Number.isFinite(geoide.ondulacion(5, -66.71666666666667, 'QGeoidCOL2023').valor));
console.log(`OK: ${n} valores de ondulación idénticos al módulo de ondulación; fuera de grilla y borde correctos.`);
