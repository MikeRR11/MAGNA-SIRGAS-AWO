#!/usr/bin/env node
'use strict';
// Compara la tabla de orígenes cartesianos de dos versiones de la base de
// parámetros y mide cuánto cambia el resultado de la plana cartesiana.
//
//   node tools/comparar_origenes.js --antes <src de la versión publicada> --despues <src de la versión nueva>
//
// Solo lee. Para cada origen cuya definición cambió calcula, con las fórmulas
// de la versión nueva, las coordenadas planas de un mismo punto de prueba (a
// 3 km al nordeste del origen nuevo) usando la definición vieja y la nueva.
// La diferencia es lo que se mueve el resultado de un usuario en ese municipio.
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const R = require('../tests/lib/referencia');

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h') || args.includes('--ayuda')) {
  const lineas = require('fs').readFileSync(__filename, 'utf8').split('\n').map(l => l.replace('\r', ''));
  const a = lineas.findIndex(l => l.startsWith('//'));
  const b = lineas.findIndex((l, k) => k > a && !l.startsWith('//'));
  console.log(lineas.slice(a, b).map(l => l.replace('// ', '').replace('//', '')).join('\n'));
  process.exit(0);
}
const opcion = (n) => { const k = args.indexOf(n); return k >= 0 ? args[k + 1] : undefined; };
const ANTES = path.resolve(opcion('--antes') || path.join(__dirname, '..', 'src'));
const DESPUES = path.resolve(opcion('--despues') || '');
const abrir = (src) => new DatabaseSync(path.join(src, 'db', 'coord_planas_cartesianas_igac.db3'), { readOnly: true });
const filas = (db) => Object.fromEntries(db.prepare('select o.*, s.nombre as sistema from origen_cartografico o inner join sistema_referencia s on s.id = o.fk_sistema').all().map(r => [r.id, r]));

const A = filas(abrir(ANTES)), B = filas(abrir(DESPUES));
const CAMPOS = ['latitud', 'longitud', 'norte', 'este', 'plano_proyeccion', 'detalle', 'anio', 'fk_municipio', 'fk_corregimiento', 'fk_sistema', 'descripcion', 'oficial'];

// Misma formulación que el programa (conversion_coordenadas.js, curvilineas_a_planas_cartesianas)
function plana(o, lat, lon) {
  const e = o.sistema === 'MAGNA-SIRGAS' ? R.GRS80 : R.HAYFORD;
  const f0 = o.latitud * R.RAD, f = lat * R.RAD;
  const N = (x) => e.a / Math.sqrt(1 - e.e2 * Math.sin(x) ** 2);
  const M0 = e.a * (1 - e.e2) / Math.pow(1 - e.e2 * Math.sin(f0) ** 2, 1.5);
  const dE = (lon - o.longitud) * R.RAD * N(f) * Math.cos(f) * (1 + o.plano_proyeccion / N(f0));
  return { este: o.este + dE, norte: o.norte + (M0 + o.plano_proyeccion) * (f - f0) + Math.tan(f0) / (2 * (N(f0) + o.plano_proyeccion)) * dE * dE };
}

const nuevos = Object.keys(B).filter(id => !A[id]), quitados = Object.keys(A).filter(id => !B[id]);
const cambiados = [];
const porCampo = {};
for (const id of Object.keys(B)) {
  if (!A[id]) continue;
  const dif = CAMPOS.filter(c => A[id][c] !== B[id][c]);
  if (!dif.length) continue;
  dif.forEach(c => { porCampo[c] = (porCampo[c] || 0) + 1; });
  const a = A[id], b = B[id];
  const lat = b.latitud + 0.02, lon = b.longitud + 0.02; // ≈ 3 km al nordeste del origen
  const pa = plana(a, lat, lon), pb = plana(b, lat, lon);
  const cambiaGeometria = ['latitud', 'longitud', 'norte', 'este', 'plano_proyeccion'].some(c => dif.includes(c));
  cambiados.push({
    id: Number(id), sistema: b.sistema, detalle: b.detalle, campos: dif,
    dLat_m: (b.latitud - a.latitud) * 110574, dLon_m: (b.longitud - a.longitud) * 111320 * Math.cos(b.latitud * R.RAD),
    efecto_m: cambiaGeometria ? Math.hypot(pb.norte - pa.norte, pb.este - pa.este) : 0,
  });
}

console.log(`Antes:   ${ANTES}  (${Object.keys(A).length} orígenes)`);
console.log(`Después: ${DESPUES}  (${Object.keys(B).length} orígenes)`);
console.log(`\nOrígenes nuevos: ${nuevos.length}; quitados: ${quitados.length}; con algún campo distinto: ${cambiados.length}`);
console.log('Campos que cambian: ' + (Object.entries(porCampo).map(([c, n]) => `${c} (${n})`).join(', ') || 'ninguno'));
const geo = cambiados.filter(c => c.efecto_m > 0).sort((x, y) => y.efecto_m - x.efecto_m);
if (geo.length) {
  const ef = geo.map(c => c.efecto_m);
  const cuenta = (lo, hi) => ef.filter(v => v >= lo && v < hi).length;
  console.log(`\nEfecto sobre la plana cartesiana de un punto del municipio (${geo.length} orígenes cuya geometría cambia):`);
  console.log(`  menos de 1 cm: ${cuenta(0, 0.01)} · 1 cm a 1 m: ${cuenta(0.01, 1)} · 1 a 100 m: ${cuenta(1, 100)} · 100 m a 1 km: ${cuenta(100, 1000)} · más de 1 km: ${cuenta(1000, Infinity)}`);
  console.log(`  mínimo ${Math.min(...ef).toFixed(3)} m · mediana ${ef.slice().sort((a, b) => a - b)[Math.floor(ef.length / 2)].toFixed(1)} m · máximo ${Math.max(...ef).toFixed(1)} m`);
  const porSistema = {};
  geo.forEach(c => { porSistema[c.sistema] = (porSistema[c.sistema] || 0) + 1; });
  console.log('  por sistema: ' + Object.entries(porSistema).map(([s, n]) => `${s} ${n}`).join(', '));
  console.log('\nLos 12 de mayor efecto:');
  for (const c of geo.slice(0, 12)) console.log(`  id ${String(c.id).padStart(4)}  ${c.sistema.padEnd(12)} ${c.detalle.slice(0, 44).padEnd(44)} origen movido ${c.dLat_m.toFixed(0)} m N, ${c.dLon_m.toFixed(0)} m E → resultado ${c.efecto_m.toFixed(1)} m`);
  console.log('\nLos 5 de menor efecto:');
  for (const c of geo.slice(-5)) console.log(`  id ${String(c.id).padStart(4)}  ${c.sistema.padEnd(12)} ${c.detalle.slice(0, 44).padEnd(44)} → resultado ${c.efecto_m.toFixed(3)} m`);
}
if (args.includes('--ids')) console.log('\nIds cambiados: ' + cambiados.map(c => c.id).sort((a, b) => a - b).join(', '));
