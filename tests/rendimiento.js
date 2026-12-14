#!/usr/bin/env node
'use strict';
// Tiempos de los cálculos masivos de MAGNA-SIRGAS PRO 7 (por defecto 10 000 puntos).
//
//   node tests/rendimiento.js               mide src/ y lo compara con la línea base guardada
//   node tests/rendimiento.js --escribir    además reescribe tests/rendimiento.md
//   node tests/rendimiento.js --n 2000      otro número de puntos
//   node tests/rendimiento.js --guardar-base --src <dir> --etiqueta <txt>   (uso de tools/generar_golden.js)
//
// Mide solo el motor de cálculo en Node (sin DOM, sin pintar tablas, sin escribir
// archivos). Los tiempos dependen de la máquina: sirven para comparar antes y
// después EN EL MISMO EQUIPO, no como cifra absoluta.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { RAIZ, habilitarNodeModulesDelRepo, controladorSqlite, silenciarConsola, restaurarConsola, decir, cargarVista } = require('./lib/cargar');

const args = process.argv.slice(2);
const opcion = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const SRC = path.resolve(opcion('--src') || path.join(RAIZ, 'src'));
const N = parseInt(opcion('--n') || '10000', 10);
const BASE = path.join(__dirname, 'golden', 'rendimiento_base.json');
const MD = path.join(__dirname, 'rendimiento.md');

// Puntos pseudoaleatorios reproducibles dentro de Colombia continental.
function puntos(n) {
  let s = 20260712;
  const r = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  return Array.from({ length: n }, () => ({ phi: 0.5 + 10.5 * r(), lambda: -77.5 + 9 * r(), h: 3000 * r() }));
}

async function medir(nombre, n, fn, notas = '') {
  const pts = puntos(n);
  for (let i = 0; i < Math.min(20, n); i++) await fn(pts[i], i); // calentamiento
  const t0 = process.hrtime.bigint();
  let errores = 0;
  for (let i = 0; i < n; i++) {
    try { await fn(pts[i], i); } catch (_) { errores++; }
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  return { nombre, n, ms: Math.round(ms), us_por_punto: Math.round(ms / n * 1000), errores, notas };
}

async function ejecutar(srcDir) {
  const req = (p) => require(path.join(srcDir, p));
  const CC = req('class/coord_curvilineas.js'), CP = req('class/coord_planas.js'), CG = req('class/coord_geocentricas.js');
  const conv = req('controller/conversion_coordenadas.js'), org = req('controller/origen.js'), geod = req('controller/calculo_geodesico.js');
  const on = await org.origen_nacional('MAGNA-SIRGAS');
  const out = [];
  const nLento = Math.max(20, Math.round(N / 50));

  out.push(await medir('Conversión φ,λ → Origen Nacional', N, p => conv.curvilineas_a_planas(new CC(p.phi, p.lambda, p.h), on, 'MAGNA-SIRGAS')));
  out.push(await medir('Conversión Origen Nacional → φ,λ', N, p => conv.planas_a_curvilineas(new CP(1500000 + 1e6 * (p.phi / 11), 4600000 + 8e5 * ((p.lambda + 77.5) / 9), p.h), on, 'MAGNA-SIRGAS')));
  out.push(await medir('Conversión φ,λ,h → X,Y,Z', N, p => conv.curvilineas_a_geocentricas(new CC(p.phi, p.lambda, p.h), 'MAGNA-SIRGAS')));
  const xyz = puntos(N).map(p => { const a = 6378137 + p.h, f = p.phi * Math.PI / 180, l = p.lambda * Math.PI / 180; return [a * Math.cos(f) * Math.cos(l), a * Math.cos(f) * Math.sin(l), a * 0.9933 * Math.sin(f)]; });
  out.push(await medir('Conversión X,Y,Z → φ,λ,h', N, (p, i) => conv.geocentricas_a_curvilineas(new CG(xyz[i][0], xyz[i][1], xyz[i][2]), 'MAGNA-SIRGAS')));
  out.push(await medir('Conversión φ,λ → plana cartesiana (Bogotá, id 1106)', N, p => conv.curvilineas_a_planas_cartesianas(new CC(4.6 + (p.phi - 5) / 100, -74.1 + (p.lambda + 73) / 100, p.h), 'MAGNA-SIRGAS', 1106)));
  out.push(await medir('Problema inverso (Vincenty)', N, p => geod.problema_inverso_Vicenty(4.5981, -74.0761, p.phi, p.lambda)));
  out.push(await medir('Problema directo (Vincenty)', N, p => geod.problema_directo_Vicenty(p.phi, p.lambda, 360 * (p.h / 3000), 1000 + 100 * p.h)));

  let geoide = null;
  try { geoide = req('controller/geoide.js'); } catch (_) { /* posterior a 1.0.0 */ }
  if (geoide) out.push(await medir('Ondulación en conversión (controller/geoide.js, QGeoidCOL2023)', N, p => geoide.ondulacion(p.phi, p.lambda)));

  const valores = { 'modelo-grilla': 'geocol2004' };
  const ondInd = cargarVista(srcDir, 'view/controller/ondulacion.js', ['ondulacion_geoidal'], { valores });
  out.push(await medir('Ondulación individual GEOCOL2004', nLento, p => ondInd.ondulacion_geoidal(p.phi, p.lambda), `medido con ${nLento} puntos`));
  const ondMas = cargarVista(srcDir, 'view/controller/ondulacion_masivo.js', ['calcularOndulacionGeoidal'], { valores, ejecutarDOMContentLoaded: true });
  if (typeof ondMas.calcularOndulacionGeoidal === 'function') {
    out.push(await medir('Ondulación masiva GEOCOL2004', nLento, p => ondMas.calcularOndulacionGeoidal(p.phi, p.lambda), `medido con ${nLento} puntos`));
    valores['modelo-grilla'] = 'geocol2023';
    out.push(await medir('Ondulación masiva QGeoidCOL2023', nLento, p => ondMas.calcularOndulacionGeoidal(p.phi, p.lambda), `medido con ${nLento} puntos`));
  }

  const velMas = cargarVista(srcDir, 'view/controller/velocidades_masivo.js', ['getVelocitiesFromFile'], { ejecutarDOMContentLoaded: true });
  if (typeof velMas.getVelocitiesFromFile === 'function') {
    out.push(await medir('Velocidades masivas VEMOS2022', N, p => velMas.getVelocitiesFromFile(p.phi, p.lambda, 'Velogrid2022.txt')));
  }
  const velInd = cargarVista(srcDir, 'view/controller/velocidades.js', ['getVelocitiesFromFile']);
  out.push(await medir('Velocidades individual VEMOS2022', nLento, p => velInd.getVelocitiesFromFile(p.phi, p.lambda, 'Velogrid2022.txt'), `medido con ${nLento} puntos`));

  const epMas = cargarVista(srcDir, 'view/controller/cambio_epoca_masivo.js', ['realizarCambioDeEpocaPorModelos', 'parseFechaCalendario', 'elipsoidalToCartesian'], { ejecutarDOMContentLoaded: true });
  if (typeof epMas.realizarCambioDeEpocaPorModelos === 'function') {
    const f1 = epMas.parseFechaCalendario('2010-01-01'), f2 = epMas.parseFechaCalendario('2018-01-01'), f3 = epMas.parseFechaCalendario('2024-06-15');
    const paso = async (p, a, b) => { const c = epMas.elipsoidalToCartesian(p.phi, p.lambda, p.h); return epMas.realizarCambioDeEpocaPorModelos(a, b, p.phi, p.lambda, c.X, c.Y, c.Z); };
    const nEp = Math.max(20, Math.round(N / 10));
    out.push(await medir('Cambio de época masivo 2024-06-15 → 2018-01-01 (1 modelo)', nEp, p => paso(p, f3, f2), `medido con ${nEp} puntos`));
    out.push(await medir('Cambio de época masivo 2010-01-01 → 2018-01-01 (5 tramos)', nEp, p => paso(p, f1, f2), `medido con ${nEp} puntos`));
  }

  const itrf = cargarVista(srcDir, ['view/controller/itrf_transformations.js', 'view/controller/INDIVIDUAL_ITRF.js'], ['applyTransformation']);
  out.push(await medir('ITRF2008 → ITRF2020 (cadena de 2 Helmert)', N, (p, i) => itrf.applyTransformation('ITRF2008', 'ITRF2020', xyz[i][0], xyz[i][1], xyz[i][2])));
  return out;
}

(async () => {
  habilitarNodeModulesDelRepo();
  silenciarConsola();
  let filas;
  try { filas = await ejecutar(SRC); } finally { restaurarConsola(); }
  const equipo = `${os.cpus()[0].model.trim()} · ${os.cpus().length} hilos · ${Math.round(os.totalmem() / 2 ** 30)} GB · ${os.platform()} ${os.release()} · Node ${process.version}`;
  const actual = { etiqueta: opcion('--etiqueta') || SRC, fecha: new Date().toISOString(), equipo, sqlite: controladorSqlite(SRC), n: N, filas };

  if (args.includes('--guardar-base')) {
    fs.mkdirSync(path.dirname(BASE), { recursive: true });
    fs.writeFileSync(BASE, JSON.stringify(actual, null, 1) + '\n');
    decir(`Línea base guardada en ${path.relative(RAIZ, BASE)}`);
  }
  const base = fs.existsSync(BASE) ? JSON.parse(fs.readFileSync(BASE, 'utf8')) : null;
  const porNombre = base ? Object.fromEntries(base.filas.map(f => [f.nombre, f])) : {};

  const cab = '| Operación | Puntos | Base 1.0.0: total (ms) | Base: µs/punto | Actual: total (ms) | Actual: µs/punto | Actual / base | Observación |\n|---|---:|---:|---:|---:|---:|---:|---|';
  const lineas = filas.map(f => {
    const b = porNombre[f.nombre];
    const razon = b && b.n === f.n && b.us_por_punto > 0 ? (f.us_por_punto / b.us_por_punto).toFixed(2) + '×' : '—';
    return `| ${f.nombre} | ${f.n} | ${b ? b.ms : '—'} | ${b ? b.us_por_punto : '—'} | ${f.ms} | ${f.us_por_punto} | ${razon} | ${f.notas}${f.errores ? ` (${f.errores} puntos sin dato)` : ''} |`;
  });
  const md = `# Rendimiento de los cálculos masivos — MAGNA-SIRGAS PRO 7

Generado por \`node tests/rendimiento.js --escribir\`. Tiempos del motor de cálculo en Node
(sin DOM, sin pintar tablas ni escribir archivos). **Medido**, no estimado; pero depende del
equipo y de su carga: una variación de ±20 % entre corridas es normal. Sirve para comparar
antes y después en la misma máquina.

- Línea base: ${base ? `${base.etiqueta}, medida el ${base.fecha.slice(0, 10)}` : 'no disponible'}
  — base de parámetros leída con ${base ? base.sqlite || 'sqlite3 (módulo nativo original)' : '—'}
- Actual: ${actual.etiqueta}, medido el ${actual.fecha.slice(0, 10)}
  — base de parámetros leída con ${actual.sqlite}
- Equipo: ${equipo}

${cab}
${lineas.join('\n')}

## Lectura

- «Puntos» menor que ${N} significa que la operación es lenta y se midió con menos puntos;
  el tiempo para 10 000 puntos es µs/punto × 10 000 (extrapolado, no medido).
- **Versión publicada** (leído en el código y coherente con los tiempos): las conversiones y
  los problemas geodésicos abren y cierran la base sqlite en cada punto para leer el
  elipsoide (conversion_coordenadas.js y calculo_geodesico.js, función elipoide); casi todo
  su tiempo es esa consulta, no la matemática. La ondulación (individual y masiva) y el
  cambio de época masivo releen y analizan la grilla completa en cada punto.
- **Controlador de sqlite**: la versión publicada usa el módulo nativo sqlite3, que la rama
  de mejoras sustituyó por node:sqlite y desinstaló. La columna «Base» de las siete
  primeras filas se midió por eso con un adaptador (tests/lib/compat/sqlite3) y **no
  representa el tiempo real de la versión publicada**. Con el sqlite3 original se alcanzó
  a medir en este mismo equipo, con 400 puntos y sobre la rama de trabajo cuando aún lo
  usaba (el código de conversión era idéntico al publicado): 841, 748, 715, 676, 1407, 679
  y 664 µs/punto (mismo orden de filas), es decir ≈ 7 a 14 s por cada 10 000 puntos.
  No se pudo repetir con 10 000 puntos.
- Las filas que no tocan sqlite (ondulación, velocidades, cambio de época, ITRF) sí son
  comparables directamente entre base y actual.
- En la app real hay además costo de interfaz (tabla, mapa, exportación) que aquí no se mide.
`;
  decir(md);
  if (args.includes('--escribir')) { fs.writeFileSync(MD, md); decir(`\nEscrito ${path.relative(RAIZ, MD)}`); }
})().catch((e) => { restaurarConsola(); console.error(e); process.exit(2); });
