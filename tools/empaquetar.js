#!/usr/bin/env node
'use strict';
// Empaqueta MAGNA-SIRGAS AWO para Windows dejando fuera lo que la app no usa.
//
//   node tools/empaquetar.js --comprobar        solo revisa; no construye nada
//   node tools/empaquetar.js                    revisa y construye en ./empaquetado
//   node tools/empaquetar.js --raiz <repo> --salida <carpeta>
//
// La lista de exclusiones está en tools/paquete.json. Antes de construir comprueba:
//   - que ningún archivo que SÍ entra nombre a uno excluido;
//   - que cada <script src> y <link href> local de las vistas exista y entre al paquete;
//   - qué recursos se siguen pidiendo a internet.
// Si la comprobación encuentra un enlace roto, no construye.
// No instala nada: usa electron-packager y la copia de Electron que ya están en el equipo.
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
const opcion = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const RAIZ = path.resolve(opcion('--raiz') || path.join(__dirname, '..'));
const SALIDA = path.resolve(opcion('--salida') || path.join(RAIZ, 'empaquetado'));
const SOLO_COMPROBAR = args.includes('--comprobar');
const u = (p) => p.split(path.sep).join('/');
const MB = (b) => (b / 1048576).toFixed(1) + ' MB';

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'paquete.json'), 'utf8'));
const excluir = config.excluir.map(e => e.normalize('NFC'));
const pkg = JSON.parse(fs.readFileSync(path.join(RAIZ, 'package.json'), 'utf8'));
const produccion = Object.keys(pkg.dependencies || {});

// ruta relativa a la raíz, con «/» y sin barra inicial
function excluido(rel) {
  const r = rel.normalize('NFC');
  if (excluir.some(e => r === e || r.startsWith(e + '/'))) return true;
  if (/^node_modules\/\.[^/]+/.test(r) && !/^node_modules\/\.bin(\/|$)/.test(r)) return true; // restos de desinstalaciones
  if (/^\.git(\/|$)/.test(r)) return true;
  return false;
}

function recorrer(dir, salida = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    const rel = u(path.relative(RAIZ, p));
    if (e.isDirectory()) { if (rel !== 'node_modules' && !rel.startsWith('.git')) recorrer(p, salida); } else salida.push({ rel, bytes: fs.statSync(p).size });
  }
  return salida;
}

// ── Comprobación ──────────────────────────────────────────────────────────
function comprobar() {
  const problemas = [], avisos = [];
  const todos = recorrer(path.join(RAIZ, 'src')).concat([{ rel: 'main.js', bytes: 0 }]);
  const dentro = todos.filter(f => !excluido(f.rel));
  const fuera = todos.filter(f => excluido(f.rel));
  const fuentes = dentro.filter(f => /\.(js|ejs|html|css|scss)$/i.test(f.rel));
  const texto = {};
  for (const f of fuentes) texto[f.rel] = fs.readFileSync(path.join(RAIZ, f.rel), 'utf8');

  for (const e of excluir) if (!fs.existsSync(path.join(RAIZ, e)) && e.startsWith('src/')) avisos.push(`paquete.json excluye «${e}», que ya no existe (se puede quitar de la lista)`);

  // 1. Nadie que entra nombra a un excluido
  const nombresDentro = new Set(dentro.map(f => path.posix.basename(f.rel)));
  for (const f of fuera) {
    const base = path.posix.basename(f.rel);
    if (nombresDentro.has(base)) continue; // mismo nombre que un archivo que sí entra: la referencia es a ese
    if (!/\.[A-Za-z0-9]+$/.test(base)) continue; // nombres sin extensión (LICENSE…) coinciden con texto cualquiera
    const quien = Object.entries(texto).filter(([, t]) => t.includes(base) || t.includes(encodeURI(base))).map(([r]) => r);
    if (quien.length) problemas.push(`«${f.rel}» está excluido pero lo nombra ${quien.slice(0, 3).join(', ')}`);
  }

  // 2. Enlaces locales de las vistas
  const internet = {};
  for (const [rel, t] of Object.entries(texto)) {
    if (!/\.(ejs|html)$/.test(rel)) continue;
    const base = 'src/view'; // las vistas y sus parciales se resuelven desde src/view
    for (const m of t.matchAll(/<(?:script|link|img|source|video)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"'<>]+)["']/g)) {
      const ref = m[1].trim();
      if (/^(https?:)?\/\//.test(ref)) { (internet[ref] = internet[ref] || []).push(rel); continue; }
      if (/^(data:|#|javascript:|mailto:)/.test(ref) || ref.includes('<%') || ref.includes('${')) continue;
      const destino = u(path.posix.normalize(path.posix.join(base, decodeURI(ref.split(/[?#]/)[0]))));
      if (!fs.existsSync(path.join(RAIZ, destino))) { problemas.push(`${rel}: enlaza «${ref}», que no existe`); continue; }
      if (excluido(destino)) problemas.push(`${rel}: enlaza «${ref}», que está excluido del paquete`);
      const nm = /^node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(destino);
      if (nm && !produccion.includes(nm[1])) problemas.push(`${rel}: carga «${nm[1]}» de node_modules, pero no está en dependencies (no entrará al paquete)`);
    }
  }
  // 3. require() de paquetes en el código que entra
  const internos = new Set(['fs', 'path', 'os', 'vm', 'module', 'electron', 'child_process', 'url', 'util', 'crypto', 'events']);
  for (const [rel, t] of Object.entries(texto)) {
    for (const m of t.matchAll(/require\(\s*['"]([^'"./][^'"]*)['"]\s*\)/g)) {
      const nombre = m[1].startsWith('@') ? m[1].split('/').slice(0, 2).join('/') : m[1].split('/')[0];
      if (internos.has(nombre) || nombre.startsWith('node:')) continue;
      if (produccion.includes(nombre)) continue;
      // Herramientas de desarrollo (p. ej. electron-reload): solo deben cargarse cuando la app no está empaquetada.
      if (nombre in (pkg.devDependencies || {})) { avisos.push(`${rel}: require('${m[1]}') es de desarrollo; compruebe que solo se carga cuando la app no está empaquetada`); continue; }
      problemas.push(`${rel}: require('${m[1]}') y «${nombre}» no está en dependencies`);
    }
  }

  const pesoDentro = dentro.reduce((s, f) => s + f.bytes, 0), pesoFuera = fuera.reduce((s, f) => s + f.bytes, 0);
  console.log(`Raíz: ${RAIZ}`);
  console.log(`src/: entran ${dentro.length} archivos (${MB(pesoDentro)}); quedan fuera ${fuera.length} (${MB(pesoFuera)}).`);
  console.log(`Dependencias que entran: ${produccion.join(', ')}`);
  const urls = Object.entries(internet);
  console.log(urls.length ? '\nSe siguen pidiendo a internet:' : '\nNingún script ni estilo se pide a internet.');
  for (const [url, donde] of urls) console.log(`  ${url}  (${donde.length} vistas)`);
  if (avisos.length) { console.log('\nAvisos:'); avisos.forEach(a => console.log('  - ' + a)); }
  if (problemas.length) { console.log('\nPROBLEMAS (no se construye):'); [...new Set(problemas)].forEach(p => console.log('  ✗ ' + p)); } else console.log('\n✓ Enlaces y exclusiones coherentes.');
  return problemas.length === 0;
}

function pesoDir(dir) {
  let t = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    t += e.isDirectory() ? pesoDir(p) : fs.statSync(p).size;
  }
  return t;
}

(async () => {
  const ok = comprobar();
  if (!ok) process.exit(1);
  if (SOLO_COMPROBAR) return;

  let packager;
  // @electron/packager (sucesor mantenido, sin la vulnerabilidad de
  // extract-zip); se acepta electron-packager por compatibilidad.
  // require.resolve desde la raíz del repo: @electron/packager solo declara
  // «exports», no se puede cargar por ruta de carpeta.
  for (const nombre of ['@electron/packager', 'electron-packager']) {
    try { packager = require(require.resolve(nombre, { paths: [RAIZ] })); break; } catch (e) { packager = null; }
  }
  if (!packager) {
    console.error('\nNo se encontró @electron/packager en node_modules del repo. Ejecute «npm install» primero.');
    process.exit(2);
  }
  const fn = typeof packager === 'function' ? packager : (packager.packager || packager.default);
  console.log(`\nConstruyendo en ${SALIDA} …`);
  const rutas = await fn({
    dir: RAIZ,
    name: 'MagnaSirgasAWO',
    platform: 'win32',
    arch: 'x64',
    out: SALIDA,
    overwrite: true,
    prune: true,           // solo las dependencias de producción
    derefSymlinks: true,   // copia real de node_modules: nunca se poda el original
    // Carpeta temporal propia: dos empaquetados a la vez con la carpeta por defecto se pisan
    // y el resultado queda sin archivos de Electron (icudtl.dat, *.pak).
    tmpdir: path.join(require('os').tmpdir(), `magnapro7-empaquetar-${process.pid}`),
    asar: { unpackDir: 'src/db' },
    icon: opcion('--icono') ? path.resolve(opcion('--icono')) : path.join(RAIZ, 'src', 'img', 'logo.ico'),
    appVersion: pkg.version,
    // Propiedades del .exe (Detalles en Windows). Sin esto, CompanyName sale de «author» (el
    // IGAC, titular del código) y el .exe parecería publicado por el IGAC; el copyright sería
    // el genérico de Electron. Esta versión es derivada y no oficial.
    appCopyright: 'Copyright Instituto Geográfico Agustín Codazzi (IGAC); modificaciones (C) 2026 Michael Rojas. GPL-3.0-or-later',
    win32metadata: {
      CompanyName: 'Michael Rojas (versión no oficial, no publicada por el IGAC)',
      FileDescription: 'MAGNA-SIRGAS AWO - basada en MAGNA-SIRGAS PRO 7 del IGAC (no oficial)',
      ProductName: 'MAGNA-SIRGAS AWO',
      InternalName: 'MagnaSirgasAWO',
      OriginalFilename: 'MagnaSirgasAWO.exe',
    },
    ignore: (ruta) => { const rel = ruta.replace(/^[\\/]+/, '').split('\\').join('/'); return rel !== '' && excluido(rel); },
    quiet: true,
  });
  for (const r of rutas) {
    const asar = path.join(r, 'resources', 'app.asar');
    // El paquete debe traer completo el motor de Electron
    const faltan = ['MagnaSirgasAWO.exe', 'icudtl.dat', 'resources.pak', 'chrome_100_percent.pak', 'v8_context_snapshot.bin', 'ffmpeg.dll', 'resources/app.asar']
      .filter(f => !fs.existsSync(path.join(r, f)));
    if (faltan.length) { console.error(`\n✗ PAQUETE INCOMPLETO en ${r}: faltan ${faltan.join(', ')}. No lo distribuya; vuelva a empaquetar.`); process.exitCode = 1; }
    console.log(`\nListo: ${r}`);
    console.log(`  tamaño total: ${MB(pesoDir(r))}` + (fs.existsSync(asar) ? `; app.asar (código y datos de la app): ${MB(fs.statSync(asar).size)}` : ''));
  }
})().catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(2); });
