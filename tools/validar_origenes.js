#!/usr/bin/env node
'use strict';
// Validación geodésica de los orígenes cartográficos (tabla origen_cartografico).
//
//   node tools/validar_origenes.js                 Informe en pantalla (solo lee)
//   node tools/validar_origenes.js --csv <ruta>    Además escribe el detalle en CSV
//   node tools/validar_origenes.js --aplicar       Corrige la base (hace respaldo antes)
//   node tools/validar_origenes.js --db <ruta>     Usa otra base .db3
//
// Método. Cada origen existe dos veces (BOGOTÁ y MAGNA-SIRGAS) con los MISMOS N/E
// planos; solo cambian latitud/longitud por el cambio de datum (mediana
// ΔLat ≈ −10″, ΔLon ≈ +12″). Se proyecta N/E de vuelta a latitud/longitud con
// Gauss-Krüger inverso (series de Krüger) sobre el elipsoide de cada sistema, en la
// zona de origenes_gauss que corresponda, admitiendo un falso origen desplazado en
// múltiplos de 100 km (las cuadrículas locales, p. ej. N−1 000 000). Un registro es
// «consistente» si reproduce su propio N/E con error < 30 m en esa proyección.
//   · MAGNA consistente y BOGOTÁ no  → BOGOTÁ erróneo (y viceversa).
//   · Se corrige solo si la diferencia con el valor recalculado es ≥ 3″ (≈ 90 m);
//     por debajo se considera redondeo de la fuente.
//   · Ninguno consistente → «no verificable»: se informa, no se toca.
// Detalle y resultados de la corrección de 2026-11-12: docs/origenes-cartograficos.md
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h') || args.includes('--ayuda')) {
  const lineas = fs.readFileSync(__filename, 'utf8').split('\n').map(l => l.replace('\r', ''));
  const ini = lineas.findIndex(l => l.startsWith('//'));
  const fin = lineas.findIndex((l, i) => i > ini && !l.startsWith('//'));
  console.log(lineas.slice(ini, fin).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}

const TOL_REDONDO_M = 30;      // error máximo respecto a un falso origen «redondo»
const DESV_MINIMA_SEG = 3;     // por debajo, se considera redondeo de la fuente
const PASO_FALSO_ORIGEN = 1e5; // los falsos orígenes locales son múltiplos de 100 km
const rad = x => x * Math.PI / 180;
const deg = x => x * 180 / Math.PI;

function elipsoide(a, invf) {
  const f = 1 / invf;
  return { a, f, n: f / (2 - f), b: a * (1 - f), e2: f * (2 - f) };
}

// Longitud de arco de meridiano (misma serie que src/controller/origen.js).
function arco(E, phi) {
  const TN = (E.a - E.b) / (E.a + E.b), T2 = TN ** 2, T3 = TN ** 3, T4 = TN ** 4, T5 = TN ** 5;
  const c0 = 1 - TN + 5 * (T2 - T3) / 4 + 81 * (T4 - T5) / 64;
  const c2 = 3 * (TN - T2 + 7 * (T3 - T4) / 8 + 55 * T5 / 64) / 2;
  const c4 = 15 * ((T2 - T3) / 16 + 3 * (T4 - T5) / 64);
  const c6 = 35 * ((T3 - T4) / 48 + 11 * T5 / 768);
  const c8 = -315 * (T4 - T5) / 512;
  return E.a * (c0 * phi - c2 * Math.sin(2 * phi) + c4 * Math.sin(4 * phi) - c6 * Math.sin(6 * phi) + c8 * Math.sin(8 * phi));
}

// Gauss-Krüger inversa (k = 1): (N, E) planas → latitud/longitud en grados.
function inversa(E, z, N, Este) {
  const n = E.n, A = E.a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64 + n ** 6 / 256);
  const beta = [
    n / 2 - 2 * n * n / 3 + 37 * n ** 3 / 96 - n ** 4 / 360 - 81 * n ** 5 / 512,
    n * n / 48 + n ** 3 / 15 - 437 * n ** 4 / 1440 + 46 * n ** 5 / 105,
    17 * n ** 3 / 480 - 37 * n ** 4 / 840 - 209 * n ** 5 / 4480,
    4397 * n ** 4 / 161280 - 11 * n ** 5 / 504,
    4583 * n ** 5 / 161280];
  const xi = ((N - z.norte) + arco(E, rad(z.latitud))) / A, eta = (Este - z.este) / A;
  let xp = xi, ep = eta;
  beta.forEach((b, i) => { const j = 2 * (i + 1); xp -= b * Math.sin(j * xi) * Math.cosh(j * eta); ep -= b * Math.cos(j * xi) * Math.sinh(j * eta); });
  const chi = Math.asin(Math.sin(xp) / Math.cosh(ep));
  const d1 = 2 * n - 2 * n * n / 3 - 2 * n ** 3, d2 = 7 * n * n / 3 - 8 * n ** 3 / 5, d3 = 56 * n ** 3 / 15;
  const phi = chi + d1 * Math.sin(2 * chi) + d2 * Math.sin(4 * chi) + d3 * Math.sin(6 * chi);
  return { lat: deg(phi), lon: z.longitud + deg(Math.atan2(Math.sinh(ep), Math.cos(xp))) };
}

// Gauss-Krüger directa (Redfearn, k = 1): latitud/longitud → (N, E) planas.
function directa(E, z, lat, lon) {
  const p = rad(lat), dl = rad(lon - z.longitud), s = Math.sin(p), c = Math.cos(p), t = Math.tan(p);
  const ep2 = E.e2 / (1 - E.e2), nu = E.a / Math.sqrt(1 - E.e2 * s * s), eta2 = ep2 * c * c;
  const N = z.norte + arco(E, p) - arco(E, rad(z.latitud)) + nu * t * c * c * dl * dl / 2 *
    (1 + (dl * dl * c * c / 12) * (5 - t * t + 9 * eta2 + 4 * eta2 * eta2) + (dl ** 4 * c ** 4 / 360) * (61 - 58 * t * t + t ** 4));
  const Este = z.este + nu * c * dl * (1 + (dl * dl * c * c / 6) * (1 - t * t + eta2) + (dl ** 4 * c ** 4 / 120) * (5 - 18 * t * t + t ** 4 + 14 * eta2 - 58 * t * t * eta2));
  return { N, E: Este };
}

const cercano = v => { const r = Math.round(v / PASO_FALSO_ORIGEN) * PASO_FALSO_ORIGEN; return { off: r, err: Math.abs(v - r) }; };

// Cargar la base y devolver el análisis de todos los pares.
function analizar(dbRuta) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(dbRuta, { readOnly: true });
  const elip = { 1: elipsoide(6378388, 297), 2: elipsoide(6378137, 298.257222101) };
  const zonas = db.prepare('select * from origenes_gauss').all();
  const zonasDe = s => zonas.filter(z => z.fk_sistema === s);
  const filas = db.prepare(`select o.id, o.fk_sistema s, o.latitud la, o.longitud lo, o.norte n, o.este e,
      trim(o.detalle) d, o.fk_municipio mid, o.fk_corregimiento corr, m.nombre mun
      from origen_cartografico o join municipio m on m.id = o.fk_municipio`).all();
  const porId = {}; filas.forEach(r => { porId[r.id] = r; });
  db.close();

  // Mejor zona y falso origen «redondo» de un registro.
  const ajuste = r => {
    let mejor = null;
    for (const z of zonasDe(r.s)) {
      const f = directa(elip[r.s], z, r.la, r.lo);
      const a = cercano(r.n - f.N), b = cercano(r.e - f.E), err = Math.max(a.err, b.err);
      if (!mejor || err < mejor.err) mejor = { zona: z.nombre, offN: a.off, offE: b.off, err };
    }
    return mejor;
  };
  // Latitud/longitud que le corresponden a r según la zona y el falso origen de otro ajuste.
  const recalcular = (r, aj) => {
    const z = zonasDe(r.s).find(x => x.nombre === aj.zona);
    return inversa(elip[r.s], z, r.n - aj.offN, r.e - aj.offE);
  };

  const pares = [];
  for (const b of filas.filter(r => r.s === 1)) {
    const m = porId[b.id + 1];
    if (!m || m.s !== 2 || m.mid !== b.mid) continue;
    const ab = ajuste(b), am = ajuste(m);
    const okB = ab.err < TOL_REDONDO_M, okM = am.err < TOL_REDONDO_M;
    const dLat = (m.la - b.la) * 3600, dLon = (m.lo - b.lo) * 3600;
    const par = { b, m, dLat, dLon, estado: 'no_verificable', corregir: null };
    const evaluar = (destino, referencia, ajRef) => {
      const nuevo = recalcular(destino, ajRef);
      const desv = Math.hypot((nuevo.lat - destino.la) * 3600, (nuevo.lon - destino.lo) * 3600);
      return { id: destino.id, sistema: destino.s === 1 ? 'BOGOTÁ' : 'MAGNA-SIRGAS', antes: [destino.la, destino.lo], despues: [nuevo.lat, nuevo.lon], desv, zona: ajRef.zona, offN: ajRef.offN, offE: ajRef.offE };
    };
    if (okB && okM) {
      par.estado = 'consistente';
      if (ab.zona === am.zona && ab.offN === am.offN && ab.offE === am.offE) {
        const c = evaluar(b, m, am);
        if (c.desv >= DESV_MINIMA_SEG) { par.estado = 'bogota_erroneo'; par.corregir = c; }
      }
    } else if (okM) {
      const c = evaluar(b, m, am);
      if (c.desv >= DESV_MINIMA_SEG) { par.estado = 'bogota_erroneo'; par.corregir = c; } else par.estado = 'consistente';
    } else if (okB) {
      const c = evaluar(m, b, ab);
      if (c.desv >= DESV_MINIMA_SEG) { par.estado = 'magna_erroneo'; par.corregir = c; } else par.estado = 'consistente';
    }
    // Un par no verificable con diferencia fuera de lo físico (datum ≈ −10″, +12″ ± 15″) queda marcado.
    par.anomalo = par.estado === 'no_verificable' && (Math.abs(dLat + 10) > 15 || Math.abs(dLon - 12) > 15);
    pares.push(par);
  }
  return { pares, filas };
}

if (require.main === module) {
  const iDb = args.indexOf('--db');
  const dbRuta = path.resolve(iDb >= 0 ? args[iDb + 1] : path.join(__dirname, '..', 'src', 'db', 'coord_planas_cartesianas_igac.db3'));
  const { pares } = analizar(dbRuta);
  const cuenta = {}; pares.forEach(p => { cuenta[p.estado] = (cuenta[p.estado] || 0) + 1; });
  const aCorregir = pares.filter(p => p.corregir);
  const anomalos = pares.filter(p => p.anomalo);
  console.log(`Base: ${dbRuta}\nPares BOGOTÁ/MAGNA: ${pares.length}`);
  Object.entries(cuenta).forEach(([k, v]) => console.log(`  ${k.padEnd(18)} ${v}`));
  console.log(`A corregir (desviación ≥ ${DESV_MINIMA_SEG}″): ${aCorregir.length}`);
  aCorregir.slice(0, 15).forEach(p => { const c = p.corregir; console.log(`  id ${c.id} ${p.b.mun} · ${p.b.d} [${c.sistema}] ${c.antes.map(v => v.toFixed(6)).join(', ')} → ${c.despues.map(v => v.toFixed(6)).join(', ')} (${c.desv.toFixed(1)}″)`); });
  if (aCorregir.length > 15) console.log(`  … y ${aCorregir.length - 15} más (use --csv para el detalle)`);
  console.log(`Pares no verificables con diferencia anómala: ${anomalos.length}`);
  anomalos.forEach(p => console.log(`  ${p.b.id} / ${p.m.id} ${p.b.mun} · ${p.b.d}  ΔLat ${p.dLat.toFixed(1)}″ ΔLon ${p.dLon.toFixed(1)}″`));

  const iCsv = args.indexOf('--csv');
  if (iCsv >= 0) {
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lineas = ['Sistema;ID;Municipio;Detalle;Lat antes;Lon antes;Lat despues;Lon despues;Desviacion (")'].concat(
      aCorregir.map(p => { const c = p.corregir; return [c.sistema, c.id, q(p.b.mun), q(p.b.d), ...c.antes, ...c.despues, c.desv.toFixed(2)].join(';').replace(/\./g, ','); }));
    fs.writeFileSync(path.resolve(args[iCsv + 1]), '﻿' + lineas.join('\r\n'));
    console.log(`CSV escrito: ${args[iCsv + 1]}`);
  }

  if (args.includes('--aplicar')) {
    if (!aCorregir.length) { console.log('Nada que corregir.'); process.exit(0); }
    const sello = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const respaldo = `${dbRuta}.antes_${sello}`;
    fs.copyFileSync(dbRuta, respaldo);
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(dbRuta);
    const upd = db.prepare('update origen_cartografico set latitud = ?, longitud = ? where id = ? and latitud = ? and longitud = ?');
    db.exec('BEGIN');
    try {
      for (const p of aCorregir) {
        const c = p.corregir;
        const r = upd.run(Math.round(c.despues[0] * 1e10) / 1e10, Math.round(c.despues[1] * 1e10) / 1e10, c.id, c.antes[0], c.antes[1]);
        if (r.changes !== 1) throw new Error(`No se pudo actualizar el id ${c.id}`);
      }
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); console.error('Abortado, sin cambios:', e.message); process.exit(2); }
    db.close();
    console.log(`Corregidos ${aCorregir.length} orígenes. Respaldo: ${respaldo}`);
  }
}

module.exports = { analizar, inversa, directa, elipsoide, DESV_MINIMA_SEG, TOL_REDONDO_M };
