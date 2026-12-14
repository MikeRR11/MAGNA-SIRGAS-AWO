#!/usr/bin/env node
'use strict';
// Auditoría de lo que entra al instalador de MAGNA-SIRGAS AWO. Solo lee.
//
//   node tools/auditar_paquete.js [--raiz <carpeta del repo>]
//
// Informa:
//   1. Archivos de src/ que ningún otro archivo nombra (candidatos a no empaquetar).
//   2. Recursos que la app pide a internet (scripts, estilos, teselas).
//   3. Dependencias de package.json: dónde se usan y cuánto pesan instaladas.
//   4. Carpetas sobrantes dentro de node_modules.
// «Sin referencia» significa que el NOMBRE del archivo no aparece en ningún
// .js/.ejs/.html/.css/.scss ni en main.js. Es un indicio fuerte, no una prueba:
// un nombre construido en tiempo de ejecución no se detecta.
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
const i = args.indexOf('--raiz');
const RAIZ = path.resolve(i >= 0 ? args[i + 1] : path.join(__dirname, '..'));
const rel = (p) => path.relative(RAIZ, p).split(path.sep).join('/');
const MB = (b) => (b / 1048576).toFixed(2).padStart(8) + ' MB';

function recorrer(dir, salida = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) recorrer(p, salida);
    else salida.push({ ruta: rel(p), bytes: fs.statSync(p).size });
  }
  return salida;
}
function pesoDir(dir) {
  try { return recorrer(dir).reduce((s, f) => s + f.bytes, 0); } catch (_) { return 0; }
}

const src = recorrer(path.join(RAIZ, 'src'));
const esFuente = (r) => /\.(js|ejs|html|css|scss)$/i.test(r) && !r.startsWith('src/lib/');
const textos = {};
for (const f of src.filter(f => esFuente(f.ruta))) textos[f.ruta] = fs.readFileSync(path.join(RAIZ, f.ruta), 'utf8');
textos['main.js'] = fs.readFileSync(path.join(RAIZ, 'main.js'), 'utf8');
textos['package.json'] = fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8');

// ── 1. Archivos sin referencia ────────────────────────────────────────────
function nombrado(f) {
  const base = path.posix.basename(f.ruta);
  const sinExt = base.replace(/\.[^.]+$/, '');
  const variantes = [base, encodeURI(base), encodeURIComponent(base)];
  // require('../class/origen') sin extensión
  if (/\.js$/.test(base)) variantes.push(`/${sinExt}'`, `/${sinExt}"`, `/${sinExt}\``);
  // carpeta de una librería incluida entera (p. ej. src/lib/leaflet.shapefile/...)
  const partes = f.ruta.split('/');
  if (partes[1] === 'lib' && partes.length > 3) variantes.push(partes[2] + '/');
  return Object.entries(textos).some(([ruta, t]) => ruta !== f.ruta && variantes.some(v => t.includes(v)));
}
const sinRef = src.filter(f => !nombrado(f)).sort((a, b) => b.bytes - a.bytes);
console.log(`1. ARCHIVOS DE src/ QUE NADIE NOMBRA (${sinRef.length} de ${src.length})\n`);
for (const f of sinRef) console.log(`${MB(f.bytes)}  ${f.ruta}`);
console.log(`${MB(sinRef.reduce((s, f) => s + f.bytes, 0))}  TOTAL\n`);

// ── 2. Recursos de internet ───────────────────────────────────────────────
const urls = {};
for (const [ruta, t] of Object.entries(textos)) {
  for (const m of t.matchAll(/(?:src|href)\s*=\s*["'](https?:\/\/[^"']+)["']|["'`](https?:\/\/[^"'`\s]+\.(?:js|css|png|jpg|json)[^"'`\s]*)["'`]/g)) {
    const u = m[1] || m[2];
    if (/w3\.org/.test(u)) continue;
    (urls[u] = urls[u] || new Set()).add(ruta);
  }
}
console.log('2. RECURSOS QUE LA APP PIDE A INTERNET\n');
for (const [u, donde] of Object.entries(urls).sort((a, b) => b[1].size - a[1].size)) {
  const lista = [...donde];
  console.log(`  ${u}\n      en ${lista.length} archivo(s): ${lista.slice(0, 6).join(', ')}${lista.length > 6 ? ', …' : ''}`);
}
console.log('');

// ── 3. Dependencias ───────────────────────────────────────────────────────
const pkg = JSON.parse(textos['package.json']);
console.log('3. DEPENDENCIAS DECLARADAS\n');
const usoDe = (nombre) => Object.entries(textos).filter(([ruta, t]) => ruta !== 'package.json' &&
  (t.includes(`node_modules/${nombre}/`) || t.includes(`require('${nombre}')`) || t.includes(`require("${nombre}")`) || t.includes(`require('${nombre}/`))).map(([ruta]) => ruta);
for (const [grupo, deps] of [['dependencies (van al instalador)', pkg.dependencies || {}], ['devDependencies (no van)', pkg.devDependencies || {}]]) {
  console.log(`  ${grupo}`);
  for (const [nombre, rango] of Object.entries(deps)) {
    let inst = {};
    try { inst = JSON.parse(fs.readFileSync(path.join(RAIZ, 'node_modules', nombre, 'package.json'), 'utf8')); } catch (_) { inst = { version: 'NO INSTALADO' }; }
    const uso = usoDe(nombre);
    console.log(`  ${MB(pesoDir(path.join(RAIZ, 'node_modules', nombre)))}  ${nombre}@${inst.version} (${rango}, ${inst.license || '?'}) — ` +
      (uso.length ? `usado en ${uso.length}: ${uso.slice(0, 4).join(', ')}${uso.length > 4 ? ', …' : ''}` : 'SIN USO DIRECTO en src/ ni main.js'));
  }
}
console.log('');

// ── 4. Restos en node_modules ─────────────────────────────────────────────
const nm = path.join(RAIZ, 'node_modules');
if (fs.existsSync(nm)) {
  const restos = fs.readdirSync(nm).filter(n => n.startsWith('.') && n !== '.bin' && n !== '.package-lock.json' && fs.statSync(path.join(nm, n)).isDirectory());
  console.log('4. CARPETAS SOBRANTES EN node_modules (restos de desinstalaciones; el empaquetador las incluye)\n');
  if (!restos.length) console.log('  ninguna');
  for (const r of restos) console.log(`${MB(pesoDir(path.join(nm, r)))}  node_modules/${r}`);
}
