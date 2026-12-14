// node test/nucleo.test.js
// 1) El núcleo se carga en Node puro (sin document/window) y no usa el DOM.
// 2) Sus resultados son idénticos a los guardados en test/referencia.json.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

assert.strictEqual(typeof globalThis.document, 'undefined');
assert.strictEqual(typeof globalThis.window, 'undefined');
const nucleo = require(path.join(__dirname, '..', 'src', 'nucleo'));
const ref = require('./referencia.json');

// Ningún archivo del núcleo menciona el DOM.
const archivos = [
  'src/class/formato.js', 'src/class/coord_curvilineas.js', 'src/class/coord_planas.js',
  'src/class/coord_geocentricas.js', 'src/class/coord_planas_cartesianas.js', 'src/class/elipsoide_referencia.js',
  'src/class/origen.js', 'src/class/nivelacionPerfil.js',
  'src/controller/conversion_coordenadas.js', 'src/controller/origen.js', 'src/controller/geoide.js',
  'src/controller/calculo_geodesico.js', 'src/nucleo/epoca.js', 'src/nucleo/itrf.js', 'src/nucleo/index.js',
];
for (const a of archivos) {
  const txt = fs.readFileSync(path.join(__dirname, '..', a), 'utf8').replace(/\/\/.*$/gm, '');
  assert.ok(!/\b(document|window|localStorage|alert)\b\s*[.(]/.test(txt), `${a} usa el DOM`);
}

const P = { bogota: [4.5962, -74.0758, 2600], antioquia: [6.25184, -75.56359, 1495], narino: [1.21361, -77.28111, 2527] };
let n = 0;
const igual = (a, b, msg) => { assert.strictEqual(a, b, msg); n++; };

(async () => {
  const silencio = console.log; console.log = () => {};
  try {
    // Conversión (MAGNA-SIRGAS y Bogotá) contra la referencia
    for (const sist of ['MAGNA-SIRGAS', 'BOGOTÁ']) {
      for (const [nom, [la, lo, h]] of Object.entries(P)) {
        const r = ref.conversion[`${sist}/${nom}`];
        const cc = new nucleo.CoordCurvilineas(la, lo, h);
        const on = await nucleo.conversion.curvilineas_a_planas(cc, await nucleo.origen.origen_nacional(sist), sist);
        igual(on.norte, r.on.norte, `${sist} ${nom} ON norte`); igual(on.este, r.on.este, `${sist} ${nom} ON este`);
        const g = await nucleo.conversion.curvilineas_a_geocentricas(cc, sist);
        igual(g.X, r.geoc.X); igual(g.Y, r.geoc.Y); igual(g.Z, r.geoc.Z);
      }
    }
    // Época
    for (const k of Object.keys(ref.cambioEpoca)) {
      const [nom, fechas] = k.split(' '); const [fi, fd] = fechas.split('→'); const [la, lo, h] = P[nom];
      const c = nucleo.epoca.elipsoidalToCartesian(la, lo, h);
      const r = await nucleo.epoca.realizarCambioDeEpocaPorModelos(nucleo.epoca.parseFechaCalendario(fi), nucleo.epoca.parseFechaCalendario(fd), la, lo, c.X, c.Y, c.Z);
      for (const q of ['coordX', 'coordY', 'coordZ', 'lat', 'lon', 'h']) igual(r[q], ref.cambioEpoca[k][q], `${k} ${q}`);
    }
    // Modelo elegido por el usuario (como en la 5.1): VEMOS 2022 en 2024→2018 es lo mismo
    // que el automático (que solo usa ese modelo); VEMOS 2017 forzado usa solo VEMOS 2017.
    {
      const [la, lo, h] = P.bogota; const c = nucleo.epoca.elipsoidalToCartesian(la, lo, h);
      const F = nucleo.epoca.parseFechaCalendario, E = nucleo.epoca.realizarCambioDeEpocaPorModelos;
      const auto = await E(F('2024-06-15'), F('2018-01-01'), la, lo, c.X, c.Y, c.Z);
      const v22 = await E(F('2024-06-15'), F('2018-01-01'), la, lo, c.X, c.Y, c.Z, { modelo: 'VEMOS 2022' });
      for (const q of ['coordX', 'coordY', 'coordZ']) igual(v22[q], auto[q], `VEMOS 2022 forzado = automático (${q})`);
      const [la2, lo2, h2] = P.antioquia; const c2 = nucleo.epoca.elipsoidalToCartesian(la2, lo2, h2);
      const v17 = await E(F('2010-01-01'), F('2018-01-01'), la2, lo2, c2.X, c2.Y, c2.Z, { modelo: 'VEMOS 2017' });
      igual(v17.modelosUsados.join('|'), 'VEMOS 2017', 'VEMOS 2017 forzado usa solo VEMOS 2017');
      const a2 = await E(F('2010-01-01'), F('2018-01-01'), la2, lo2, c2.X, c2.Y, c2.Z);
      igual(a2.modelosUsados.join('|'), 'VEMOS 2015|VEMOS 2017|VEMOS 2022', 'automático encadena los modelos');
    }
    // ITRF
    const g = await nucleo.conversion.curvilineas_a_geocentricas(new nucleo.CoordCurvilineas(...P.bogota), 'MAGNA-SIRGAS');
    for (const par of ['ITRF2014→ITRF2020', 'ITRF2020→ITRF2014', 'ITRF2008→ITRF2020']) {
      const [a, b] = par.split('→');
      const r = nucleo.itrf.getTransformationFunction(a, b, 2018.0)(g.X, g.Y, g.Z);
      ref.itrf[par].forEach((v, i) => igual(r[i], v, `${par}[${i}]`));
    }
    // Ondulación
    igual(nucleo.geoide.ondulacion(4.5962, -74.0758, 'QGeoidCOL2023').valor, ref.ondulacion['geocol2023/bogota']);
    // Geodésico
    const inv = await nucleo.geodesico.problema_inverso_Vicenty(P.bogota[0], P.bogota[1], P.antioquia[0], P.antioquia[1]);
    igual(inv.s, ref.geodesico.inverso.s);
  } finally { console.log = silencio; }
  console.log(`OK: núcleo sin DOM; ${n} valores idénticos a la referencia llamando la biblioteca directamente.`);
})().catch(e => { console.error(e); process.exit(1); });
