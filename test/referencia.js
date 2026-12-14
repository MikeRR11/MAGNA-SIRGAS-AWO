// Puntos de referencia numéricos de MAGNA-SIRGAS PRO 7.
//
//   node test/referencia.js --guardar   → escribe test/referencia.json
//   node test/referencia.js             → recalcula y compara con referencia.json
//
// Guarda valores CRUDOS (Number) del motor de cálculo de cada módulo, para
// comprobar que los cambios de formato o de interfaz no alteran resultados.
const fs = require('fs');
const path = require('path');
const { cargarVista } = require('./cargar-vista');

const SRC = path.join(__dirname, '..', 'src');
const req = (p) => require(path.join(SRC, p));

const coord_curvilineas = req('class/coord_curvilineas.js');
const coord_planas = req('class/coord_planas.js');
const coord_geocentricas = req('class/coord_geocentricas.js');
const conv = req('controller/conversion_coordenadas.js');
const org = req('controller/origen.js');
const geod = req('controller/calculo_geodesico.js');
const nivel = req('class/nivelacionPerfil.js');

const PUNTOS = {
  bogota: { phi: 4.596200, lambda: -74.075800, h: 2600.000 },     // Bogotá D.C.
  antioquia: { phi: 6.251840, lambda: -75.563590, h: 1495.000 },  // Medellín
  narino: { phi: 1.213610, lambda: -77.281110, h: 2527.000 },     // Pasto (origen GK Oeste)
};

function plano(o) {
  if (o == null) return o;
  const r = {};
  for (const k of ['phi', 'lambda', 'h', 'norte', 'este', 'X', 'Y', 'Z']) {
    if (o[k] !== undefined) r[k] = o[k];
  }
  return r;
}

async function conversion() {
  const out = {};
  for (const sist of ['MAGNA-SIRGAS', 'BOGOTÁ']) {
    for (const [nom, p] of Object.entries(PUNTOS)) {
      const cc = new coord_curvilineas(p.phi, p.lambda, p.h);
      const r = {};
      const on = await org.origen_nacional(sist);
      r.on = plano(await conv.curvilineas_a_planas(cc, on, sist));
      r.on_inv = plano(await conv.planas_a_curvilineas(new coord_planas(r.on.norte, r.on.este, p.h), on, sist));
      const utm = await org.origen_UTM(cc);
      r.utm = plano(await conv.curvilineas_a_planas(cc, utm, sist));
      r.utm.zona = utm.nombre;
      for (const gk of ['Oeste', 'Central', 'Este']) {
        const o = await org.gauss_kruger(gk, sist);
        r['gk_' + gk] = plano(await conv.curvilineas_a_planas(cc, o, sist));
      }
      r.geoc = plano(await conv.curvilineas_a_geocentricas(cc, sist));
      r.geoc_inv = plano(await conv.geocentricas_a_curvilineas(new coord_geocentricas(r.geoc.X, r.geoc.Y, r.geoc.Z), sist));
      out[`${sist}/${nom}`] = r;
    }
  }
  return out;
}

async function ondulacion() {
  const v = cargarVista(['controller/ondulacion.js'], ['ondulacion_geoidal']);
  const out = {};
  for (const modelo of ['geocol2004', 'geocol2023']) {
    // cabecero() lee el selector #modelo-grilla; se simula su valor.
    v.__ctx.document = { getElementById: (id) => (id === 'modelo-grilla' ? { value: modelo } : null) };
    for (const [nom, p] of Object.entries(PUNTOS)) {
      try {
        const r = await v.ondulacion_geoidal(p.phi, p.lambda);
        out[`${modelo}/${nom}`] = r.resultado;
      } catch (e) {
        out[`${modelo}/${nom}`] = 'FUERA: ' + e;
      }
    }
  }
  return out;
}

async function cambioEpoca() {
  const v = cargarVista(['controller/Cambio_epoca.js'],
    ['elipsoidalToCartesian', 'realizarCambioDeEpocaPorModelos', 'parseFechaCalendario']);
  const casos = [
    ['bogota', '2024-06-15', '2018-01-01'],
    ['antioquia', '2010-01-01', '2018-01-01'],
    ['narino', '1998-05-01', '2018-01-01'],
    ['bogota', '2018-01-01', '2025-07-01'],
  ];
  const out = {};
  for (const [nom, fi, fd] of casos) {
    const p = PUNTOS[nom];
    const { X, Y, Z } = v.elipsoidalToCartesian(p.phi, p.lambda, p.h);
    const r = await v.realizarCambioDeEpocaPorModelos(v.parseFechaCalendario(fi), v.parseFechaCalendario(fd), p.phi, p.lambda, X, Y, Z);
    // modelosUsados es informativo (qué modelos VEMOS se aplicaron): la referencia compara las cifras.
    const { modelosUsados, ...cifras } = r || {};
    out[`${nom} ${fi}→${fd}`] = r ? cifras : r;
  }
  return out;
}

async function velocidades() {
  const v = cargarVista(['controller/velocidades.js'], ['getVelocitiesFromFile']);
  const out = {};
  for (const m of ['Velogrid2022.txt', 'Velogrid2017.txt', 'Velogrid2015.txt', 'Velogrid2010.txt', 'Velogrid2003.txt']) {
    for (const [nom, p] of Object.entries(PUNTOS)) {
      const r = await v.getVelocitiesFromFile(p.phi, p.lambda, m);
      out[`${m}/${nom}`] = r && r.velocities ? {
        SN: r.velocities.velocitySN, WE: r.velocities.velocityWE,
        X: r.velocities.velocityX, Y: r.velocities.velocityY, Z: r.velocities.velocityZ,
      } : r;
    }
  }
  return out;
}

async function itrf() {
  const v = cargarVista(['controller/itrf_transformations.js', 'controller/INDIVIDUAL_ITRF.js'], ['applyTransformation']);
  const out = {};
  const p = PUNTOS.bogota;
  const cc = new coord_curvilineas(p.phi, p.lambda, p.h);
  const g = await conv.curvilineas_a_geocentricas(cc, 'MAGNA-SIRGAS');
  for (const [a, b] of [['ITRF2014', 'ITRF2020'], ['ITRF2020', 'ITRF2014'], ['ITRF2008', 'ITRF2020'], ['ITRF1994', 'ITRF2014']]) {
    const r = v.applyTransformation(a, b, g.X, g.Y, g.Z, 2018.0);   // época de la coordenada (14 parámetros)
    out[`${a}→${b}`] = r && (r.result || r);
    if (out[`${a}→${b}`] && out[`${a}→${b}`].steps) delete out[`${a}→${b}`].steps;
  }
  return JSON.parse(JSON.stringify(out));
}

async function geodesico() {
  const out = {};
  const a = PUNTOS.bogota, b = PUNTOS.antioquia;
  out.inverso = await geod.problema_inverso_Vicenty(a.phi, a.lambda, b.phi, b.lambda);
  out.directo = await geod.problema_directo_Vicenty(a.phi, a.lambda, 315.5, 250000);
  out.haversine = nivel.haversineKm(a.phi, a.lambda, b.phi, b.lambda);
  return JSON.parse(JSON.stringify(out));
}

async function calcularTodo() {
  return {
    conversion: await conversion(),
    ondulacion: await ondulacion(),
    cambioEpoca: await cambioEpoca(),
    velocidades: await velocidades(),
    itrf: await itrf(),
    geodesico: await geodesico(),
  };
}

function comparar(a, b, ruta, difs) {
  if (typeof a === 'number' && typeof b === 'number') {
    if (!(a === b || (Number.isNaN(a) && Number.isNaN(b)))) difs.push(`${ruta}: ${a} → ${b} (Δ ${b - a})`);
    return;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) comparar(a[k], b[k], `${ruta}.${k}`, difs);
    return;
  }
  if (JSON.stringify(a) !== JSON.stringify(b)) difs.push(`${ruta}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
}

(async () => {
  const archivo = path.join(__dirname, 'referencia.json');
  const actual = JSON.parse(JSON.stringify(await calcularTodo()));
  if (process.argv.includes('--guardar')) {
    fs.writeFileSync(archivo, JSON.stringify(actual, null, 2) + '\n');
    console.log('Referencia guardada en', archivo);
    return;
  }
  const ref = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  const difs = [];
  comparar(ref, actual, 'ref', difs);
  let n = 0;
  (function contar(o) { for (const v of Object.values(o)) { if (typeof v === 'number') n++; else if (v && typeof v === 'object') contar(v); } })(ref);
  if (difs.length) {
    console.log(`DIFERENCIAS (${difs.length}):\n` + difs.join('\n'));
    process.exit(1);
  }
  console.log(`OK: ${n} valores numéricos idénticos a la referencia (igualdad exacta).`);
})().catch((e) => { console.error(e); process.exit(2); });
