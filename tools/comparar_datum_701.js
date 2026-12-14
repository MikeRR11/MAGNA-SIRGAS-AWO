#!/usr/bin/env node
'use strict';
// Compara la transformación de datum de la versión 7.0.1 (equipo de geodesia) con la
// de este repositorio (src/nucleo/datum.js). Reproduce las cifras de
// tests/HALLAZGOS.md (D-01 a D-04).
//
//   node tools/comparar_datum_701.js --json <ruta a magna5_regiones_transformacion.json de la 7.0.1>
//
// Mide, en una malla de 0,25° sobre Colombia (puntos dentro de los polígonos del IGAC):
//   - región por rectángulo (7.0.1: primer bbox que contiene el punto) frente a polígono;
//   - diferencia en metros cuando la región cambia; puntos sin rectángulo (la 7.0.1 lanza error);
//   - corrimiento constante deltaGrid frente a la transformación de 7 parámetros;
//   - ida y vuelta Bogotá → MAGNA → Bogotá.
const path = require('path');
const datum = require('../src/nucleo/datum.js');
const CC = require('../src/class/coord_curvilineas.js');
const { curvilineas_a_geocentricas } = require('../src/controller/conversion_coordenadas.js');

const args = process.argv.slice(2);
const i = args.indexOf('--json');
if (i < 0) { console.error('Indique --json <magna5_regiones_transformacion.json de la 7.0.1>'); process.exit(2); }
const bbox = require(path.resolve(args[i + 1]));
const log = console.log; console.log = () => {};   // conversion_coordenadas imprime trazas

(async () => {
  const regs = datum.cargarRegiones();
  let n = 0, distinta = 0, sinBbox = 0, sumD = 0, maxD = 0, maxIv = 0;
  const dg = {};
  for (let lat = -4.25; lat <= 13.5; lat += 0.25) for (let lon = -82; lon <= -66.5; lon += 0.25) {
    const b = datum.buscarRegion(lat, lon, 'BOGOTÁ');
    if (!b.dentroDeRegion) continue;
    n++;
    const p = new CC(lat, lon, 0);
    const t = await datum.transformarCurvilineas(p, 'BOGOTÁ', 'MAGNA-SIRGAS');
    const v = await datum.transformarCurvilineas(t.coord, 'MAGNA-SIRGAS', 'BOGOTÁ');
    maxIv = Math.max(maxIv, Math.hypot((v.coord.phi - lat) * 110574, (v.coord.lambda - lon) * 111320 * Math.cos(lat * Math.PI / 180)));
    const r = b.region;
    const e = Math.hypot((lat + r.deltaGrid.latSeconds / 3600 - t.coord.phi) * 110574, (lon + r.deltaGrid.lonSeconds / 3600 - t.coord.lambda) * 111320 * Math.cos(lat * Math.PI / 180));
    const s = dg[r.nombre] || (dg[r.nombre] = { n: 0, suma: 0, max: 0 }); s.n++; s.suma += e; s.max = Math.max(s.max, e);
    const rb = bbox.find(x => lon >= x.bbox[0] && lon <= x.bbox[2] && lat >= x.bbox[1] && lat <= x.bbox[3]);
    if (!rb) { sinBbox++; continue; }
    if (rb.nombre !== r.nombre) {
      distinta++;
      const geo = await curvilineas_a_geocentricas(p, 'BOGOTÁ');
      const g1 = datum.transformarGeocentricas(geo, r, true), g2 = datum.transformarGeocentricas(geo, regs.find(x => x.nombre === rb.nombre), true);
      const d = Math.hypot(g1.X - g2.X, g1.Y - g2.Y, g1.Z - g2.Z); sumD += d; maxD = Math.max(maxD, d);
    }
  }
  log(`Malla 0,25°: ${n} puntos dentro de los polígonos del IGAC.`);
  log(`Región por rectángulo (7.0.1) distinta de la del polígono: ${distinta} (${(100 * distinta / n).toFixed(1)} %); diferencia media ${(sumD / distinta).toFixed(1)} m, máxima ${maxD.toFixed(1)} m.`);
  log(`Puntos dentro de un polígono pero fuera de todos los rectángulos (la 7.0.1 lanza error): ${sinBbox} (${(100 * sinBbox / n).toFixed(1)} %).`);
  log('deltaGrid (corrimiento constante) frente a 7 parámetros, por región:');
  Object.keys(dg).sort().forEach(k => log(`  ${k}: n ${dg[k].n}, media ${(dg[k].suma / dg[k].n).toFixed(1)} m, máxima ${dg[k].max.toFixed(1)} m`));
  log(`Ida y vuelta Bogotá → MAGNA → Bogotá: máxima ${(maxIv * 1000).toFixed(2)} mm.`);
  for (const [nom, la, lo] of [['San Andrés', 12.527, -81.733], ['Providencia', 13.361, -81.363]]) {
    const rb = bbox.find(x => lo >= x.bbox[0] && lo <= x.bbox[2] && la >= x.bbox[1] && la <= x.bbox[3]);
    log(`${nom} (${la}, ${lo}): polígono ${datum.buscarRegion(la, lo, 'BOGOTÁ').region.nombre}; rectángulo 7.0.1 ${rb ? rb.nombre : 'ninguno (error)'}.`);
  }
})().catch(e => { console.log = log; console.error(e); process.exit(1); });
