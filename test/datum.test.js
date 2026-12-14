// Transformación de datum Bogotá ↔ MAGNA-SIRGAS (src/nucleo/datum.js).
//   node test/datum.test.js
// Comprueba: regiones completas y sin solape, región por polígono (San Andrés y
// Providencia en R2), punto fuera de regiones (región más cercana y aviso), ida y
// vuelta milimétrica, valores de referencia fijos y el sentido de los desplazamientos.
const datum = require('../src/nucleo/datum.js');
const CC = require('../src/class/coord_curvilineas.js');

const silencio = console.log; console.log = () => {};   // conversion_coordenadas imprime trazas
let n = 0;
function ok(cond, msg) { if (!cond) { console.log = silencio; console.error('FALLA: ' + msg); process.exit(1); } n++; }
const metros = (a, b, lat) => Math.hypot((a.phi - b.phi) * 110574, (a.lambda - b.lambda) * 111320 * Math.cos(lat * Math.PI / 180));

(async () => {
  // 1. Las 8 regiones, con polígono en los dos datums.
  const regs = datum.cargarRegiones();
  ok(regs.map(r => r.nombre).join() === 'R1,R2,R3,R4,R5,R6,R7,R8', 'regiones R1–R8');
  ok(regs.every(r => r.poligonos['BOGOTÁ'].length && r.poligonos['MAGNA-SIRGAS'].length), 'polígonos en ambos datums');

  // 2. Sin solape: ningún punto de una malla de 0,25° cae en dos regiones.
  for (const sis of ['BOGOTÁ', 'MAGNA-SIRGAS']) for (let lat = -4.5; lat <= 13.5; lat += 0.25) for (let lon = -82; lon <= -66; lon += 0.25) {
    const k = regs.filter(r => r.poligonos[sis].some(p => datum.enPoligono(lon, lat, p)));
    ok(k.length <= 1, `solape ${sis} en ${lat}, ${lon}: ${k.map(r => r.nombre)}`);
  }

  // 3. Región por polígono.
  const casos = [['Bogotá', 4.6, -74.08, 'R8'], ['San Andrés', 12.55, -81.7, 'R2'], ['Providencia', 13.35, -81.37, 'R2'], ['Pasto', 1.21, -77.28, 'R7'], ['Leticia', -4.2, -69.94, 'R8']];
  for (const [nom, la, lo, reg] of casos) {
    const b = datum.buscarRegion(la, lo, 'BOGOTÁ');
    ok(b.dentroDeRegion && b.region.nombre === reg, `${nom}: ${reg} (dio ${b.region && b.region.nombre})`);
  }

  // 4. Fuera de regiones: región más cercana y aviso.
  const fuera = await datum.transformarCurvilineas(new CC(-4.8, -70, 0), 'BOGOTÁ', 'MAGNA-SIRGAS');   // Perú, a ~39 km de R8
  ok(!fuera.dentroDeRegion && fuera.distanciaKm > 20 && fuera.region === 'R8' && /fuera de las regiones/.test(datum.textoRegion(fuera)), 'fuera de regiones avisa');

  // 4 bis. Entradas inválidas y puntos lejos de Colombia: error claro (no un fallo interno).
  for (const [nom, p] of [['NaN', new CC(NaN, -74, 0)], ['latitud 95', new CC(95, -74, 0)], ['Atlántico (20, -60)', new CC(20, -60, 0)]]) {
    let msg = '';
    try { await datum.transformarCurvilineas(p, 'BOGOTÁ', 'MAGNA-SIRGAS'); } catch (e) { msg = e.message; }
    ok(/números|latitud entre|solo aplica en Colombia/.test(msg), `${nom}: error claro (dio «${msg}»)`);
  }

  // 5. Ida y vuelta (Bogotá → MAGNA → Bogotá) por debajo de 0,1 mm (inversa exacta), y desplazamiento ~ 470–500 m.
  for (const [nom, la, lo] of casos) {
    const p = new CC(la, lo, 2500);
    const ida = await datum.transformarCurvilineas(p, 'BOGOTÁ', 'MAGNA-SIRGAS');
    const vuelta = await datum.transformarCurvilineas(ida.coord, 'MAGNA-SIRGAS', 'BOGOTÁ');
    const ivm = metros(vuelta.coord, p, la), des = metros(ida.coord, p, la);
    ok(ivm < 0.0001, `${nom}: ida y vuelta ${(ivm * 1000).toFixed(2)} mm`);
    ok(des > 400 && des < 600, `${nom}: desplazamiento ${des.toFixed(1)} m`);
    ok(vuelta.region === ida.region, `${nom}: misma región en la vuelta`);
  }

  // 6. Valor de referencia fijo (detecta cambios no buscados): Bogotá, h = 2600.
  const ref = await datum.transformarCurvilineas(new CC(4.6, -74.08, 2600), 'BOGOTÁ', 'MAGNA-SIRGAS');
  ok(Math.abs(ref.coord.phi - 4.597154186951) < 1e-11 && Math.abs(ref.coord.lambda - -74.076593065229) < 1e-11, 'referencia Bogotá → MAGNA');

  // 7. Mismo datum: sin cambio.
  const igual = await datum.transformarCurvilineas(new CC(4.6, -74.08, 2600), 'MAGNA-SIRGAS', 'MAGNA-SIRGAS');
  ok(igual.coord.phi === 4.6 && igual.region === null, 'mismo datum no transforma');

  console.log = silencio;
  console.log(`OK: ${n} comprobaciones de la transformación de datum Bogotá ↔ MAGNA-SIRGAS.`);
})().catch(e => { console.log = silencio; console.error(e); process.exit(1); });
