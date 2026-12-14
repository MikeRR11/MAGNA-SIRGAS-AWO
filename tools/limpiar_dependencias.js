#!/usr/bin/env node
'use strict';
// Limpieza de dependencias de MAGNA-SIRGAS AWO. No toca ninguna fórmula.
//
//   node tools/limpiar_dependencias.js [--raiz <repo>] [--aplicar] [--quitar-particulas]
//
// Sin --aplicar solo informa lo que haría. Es idempotente: se puede correr varias veces.
//
// Qué hace:
//   1. Quita de las vistas las librerías que se cargan y nadie usa: OpenLayers (ol),
//      proj4, proj4leaflet, shpjs, topojson-client y leaflet.shapefile.
//   2. Deja de pedir a internet lo que ya está instalado: bootstrap y bootstrap-icons
//      pasan a cargarse de node_modules (como ya hace el cabecero).
//   3. Sustituye math.js (se bajaba de un CDN solo para invertir una matriz en
//      Nivelación GNSS) por src/js/matriz.js, local. Así ese módulo funciona sin internet.
//   4. Saca de package.json las dependencias que quedan sin uso.
//   5. Con --quitar-particulas, quita también particles.js (fondo animado, CDN).
//      Es un cambio visible; por eso es opcional.
//
// Por qué importa: las ventanas tienen nodeIntegration activado, así que un script
// traído de internet corre con acceso completo al equipo del usuario.
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h') || args.includes('--ayuda')) {
  // La ayuda es el comentario de cabecera de este archivo.
  const lineasAyuda = require('fs').readFileSync(__filename, 'utf8').split('\n').map(l => l.replace('\r', ''));
  const primera = lineasAyuda.findIndex(l => l.startsWith('//'));
  const ultima = lineasAyuda.findIndex((l, i) => i > primera && !l.startsWith('//'));
  const cabecera = lineasAyuda.slice(primera, ultima).map(l => l.replace('// ', '').replace('//', ''));
  console.log(cabecera.join('\n'));
  process.exit(0);
}
const iRaiz = args.indexOf('--raiz');
const RAIZ = path.resolve(iRaiz >= 0 ? args[iRaiz + 1] : path.join(__dirname, '..'));
const APLICAR = args.includes('--aplicar');
const PARTICULAS = args.includes('--quitar-particulas');

const SIN_USO = ['ol', 'proj4', 'proj4leaflet', 'shpjs', 'topojson-client'];
const LOCAL = {
  'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css': '../../node_modules/bootstrap/dist/css/bootstrap.min.css',
  'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js': '../../node_modules/bootstrap/dist/js/bootstrap.bundle.min.js',
  'https://cdn.jsdelivr.net/npm/bootstrap-icons/font/bootstrap-icons.css': '../../node_modules/bootstrap-icons/font/bootstrap-icons.css',
};
const MATRIZ_JS = `// Inversa de una matriz cuadrada por Gauss-Jordan con pivoteo parcial.
// Sustituye a math.js, que se descargaba de un CDN solo para esta operación
// (ajuste por mínimos cuadrados de Nivelación GNSS). Expone math.inv con la
// misma firma, para no tocar el código que la llama.
(function (global) {
  function inv(M) {
    var n = M.length;
    var A = M.map(function (fila, i) {
      var f = fila.map(Number);
      for (var j = 0; j < n; j++) f.push(i === j ? 1 : 0);
      return f;
    });
    for (var c = 0; c < n; c++) {
      var p = c;
      for (var r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-300) throw new Error('La matriz no se puede invertir (es singular).');
      var tmp = A[c]; A[c] = A[p]; A[p] = tmp;
      var piv = A[c][c];
      for (var j2 = 0; j2 < 2 * n; j2++) A[c][j2] /= piv;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === c) continue;
        var f2 = A[r2][c];
        if (f2 === 0) continue;
        for (var j3 = 0; j3 < 2 * n; j3++) A[r2][j3] -= f2 * A[c][j3];
      }
    }
    return A.map(function (fila) { return fila.slice(n); });
  }
  global.math = global.math || {};
  if (typeof global.math.inv !== 'function') global.math.inv = inv;
  if (typeof module !== 'undefined' && module.exports) module.exports = { inv: inv };
})(typeof window !== 'undefined' ? window : globalThis);
`;

const cambios = [];
function vistas(dir, salida = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'grids' && e.name !== 'controller') vistas(p, salida); } else if (/\.(ejs|html)$/.test(e.name)) salida.push(p);
  }
  return salida;
}

const usaInversa = (texto) => /controller\/Nivelacion_gps\.js/.test(texto); // única vista cuyo código llama a math.inv

for (const archivo of vistas(path.join(RAIZ, 'src', 'view'))) {
  const original = fs.readFileSync(archivo, 'utf8');
  const notas = [];
  // Se conserva el fin de línea de cada línea (hay archivos con CRLF y LF mezclados).
  const lineas = original.match(/[^\n]*\n|[^\n]+$/g) || [];
  const salida = [];
  let quitoRegistro = false;
  for (const completa of lineas) {
    const finLinea = (completa.match(/\r?\n$/) || [''])[0];
    let linea = completa.slice(0, completa.length - finLinea.length);
    const guardar = (l) => salida.push(l + finLinea);
    // 1. librerías cargadas y sin uso
    if (new RegExp(`<script[^>]+node_modules/(${SIN_USO.join('|')})/[^>]*>\\s*</script>`).test(linea) && linea.trim().startsWith('<script')) { notas.push('quita ' + linea.trim().slice(0, 90)); continue; }
    if (/<script[^>]+lib\/leaflet\.shapefile\/[^>]*>\s*<\/script>/.test(linea)) { notas.push('quita leaflet.shapefile (sin uso)'); continue; }
    if (/^\s*<script>\s*window\.register\s*=\s*ol\..*<\/script>\s*$/.test(linea)) { notas.push('quita window.register/transform de OpenLayers (sin uso)'); continue; }
    if (/^\s*window\.(register|transform)\s*=\s*ol\./.test(linea)) { notas.push('quita ' + linea.trim().slice(0, 60)); quitoRegistro = true; continue; }
    // El bloque <script> que queda vacío tras quitar esas dos líneas
    if (quitoRegistro && linea.trim() === '</script>' && salida.length && salida[salida.length - 1].trim() === '<script>') { salida.pop(); quitoRegistro = false; continue; }
    if (linea.trim() !== '') quitoRegistro = false;
    // 3. math.js del CDN
    if (/<script[^>]+cdnjs\.cloudflare\.com\/ajax\/libs\/mathjs[^>]*>\s*<\/script>/.test(linea)) {
      if (usaInversa(original)) { guardar(linea.replace(/<script[^>]*><\/script>/, '<script src="../js/matriz.js"></script>')); notas.push('math.js del CDN → ../js/matriz.js (local)'); } else notas.push('quita math.js del CDN (esta vista no lo usa)');
      continue;
    }
    // 5. particles.js (opcional)
    if (PARTICULAS && /<script[^>]+cdn\.jsdelivr\.net\/npm\/particles\.js[^>]*>\s*<\/script>/.test(linea)) { notas.push('quita particles.js del CDN'); continue; }
    // 2. bootstrap del CDN → local
    for (const [url, local] of Object.entries(LOCAL)) {
      if (linea.includes(url)) { linea = linea.split(url).join(local); notas.push('CDN → local: ' + local.replace('../../node_modules/', '')); }
    }
    guardar(linea);
  }
  let nuevo = salida.join('');
  // bootstrap.css duplicado (min del CDN + completo local en el cabecero)
  const min = '<link href="../../node_modules/bootstrap/dist/css/bootstrap.min.css" rel="stylesheet">';
  if (nuevo.includes(min) && /node_modules\/bootstrap\/dist\/css\/bootstrap\.css/.test(nuevo)) {
    nuevo = nuevo.replace(new RegExp('[ \\t]*' + min.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\r?\\n'), '');
    notas.push('quita bootstrap.min.css duplicado (ya se carga bootstrap.css local)');
  }
  if (nuevo !== original) {
    cambios.push({ archivo: path.relative(RAIZ, archivo), notas });
    if (APLICAR) fs.writeFileSync(archivo, nuevo);
  }
}

// src/js/matriz.js
const rutaMatriz = path.join(RAIZ, 'src', 'js', 'matriz.js');
if (!fs.existsSync(rutaMatriz) || fs.readFileSync(rutaMatriz, 'utf8') !== MATRIZ_JS) {
  cambios.push({ archivo: 'src/js/matriz.js', notas: ['archivo nuevo: inversa de matriz local (sustituye a math.js)'] });
  if (APLICAR) fs.writeFileSync(rutaMatriz, MATRIZ_JS);
}

// package.json
const rutaPkg = path.join(RAIZ, 'package.json');
const textoPkg = fs.readFileSync(rutaPkg, 'utf8');
const pkg = JSON.parse(textoPkg);
const quitadas = SIN_USO.filter(d => pkg.dependencies && d in pkg.dependencies);
if (quitadas.length) {
  for (const d of quitadas) delete pkg.dependencies[d];
  cambios.push({ archivo: 'package.json', notas: ['quita dependencias sin uso: ' + quitadas.join(', ')] });
  if (APLICAR) fs.writeFileSync(rutaPkg, JSON.stringify(pkg, null, 2) + (textoPkg.endsWith('\n') ? '\n' : ''));
}

console.log(APLICAR ? 'CAMBIOS APLICADOS' : 'CAMBIOS QUE SE HARÍAN (use --aplicar para escribirlos)');
if (!cambios.length) console.log('  ninguno: ya está limpio.');
for (const c of cambios) {
  console.log(`\n  ${c.archivo.split(path.sep).join('/')}`);
  for (const n of [...new Set(c.notas)]) console.log(`      - ${n}`);
}
if (quitadas.length) console.log('\nDespués de aplicar: ejecute «npm install» para actualizar package-lock.json y node_modules.');
if (!PARTICULAS) console.log('\nparticles.js (fondo animado) sigue cargándose de internet; para quitarlo también: --quitar-particulas.');
