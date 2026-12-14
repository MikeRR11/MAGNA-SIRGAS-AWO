#!/usr/bin/env node
'use strict';
// Regenera el conjunto dorado (tests/golden/*.json) y la línea base de rendimiento
// a partir de una rama o commit de referencia, SIN tocar el árbol de trabajo:
// extrae src/ de esa referencia a una carpeta temporal con `git archive`.
//
//   node tools/generar_golden.js                       usa la etiqueta v1.0.0-publicada
//   node tools/generar_golden.js --ref <rama|commit>   otra referencia
//   node tools/generar_golden.js --sin-rendimiento     no vuelve a medir tiempos (≈ 2 min)
//
// ¡Cuidado! El golden es la fotografía de la versión publicada. Solo se regenera
// si cambian los CASOS (tests/lib/casos.js), nunca para «hacer pasar» una diferencia.
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const args = process.argv.slice(2);
const ref = args.includes('--ref') ? args[args.indexOf('--ref') + 1] : 'v1.0.0-publicada';
const git = (...a) => execFileSync('git', a, { cwd: RAIZ, encoding: 'utf8' }).trim();

let commit;
try { commit = git('rev-parse', '--short', ref); } catch (e) {
  console.error(`No existe la referencia «${ref}». El repositorio público no trae la versión base 1.0.0:\n` +
    'crea un commit con su src/ y pásalo con --ref (ver tests/README.md).');
  process.exit(1);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'magnapro7-base-'));
const tar = path.join(tmp, 'src.tar');
try {
  execFileSync('git', ['archive', '--format=tar', '-o', tar, ref, 'src'], { cwd: RAIZ });
  // Rutas relativas: el tar de Git Bash interpreta «C:» como un equipo remoto.
  execFileSync('tar', ['-xf', 'src.tar'], { cwd: tmp });
  const src = path.join(tmp, 'src');
  const etiqueta = `${ref} (${commit})`;
  console.log(`Referencia: ${etiqueta}\nExtraída en: ${src}\n`);
  execFileSync(process.execPath, [path.join(RAIZ, 'tests', 'run.js'), '--guardar', '--src', src, '--etiqueta', etiqueta], { cwd: RAIZ, stdio: 'inherit' });
  if (!args.includes('--sin-rendimiento')) {
    console.log('\nMidiendo la línea base de rendimiento (puede tardar un par de minutos)...');
    execFileSync(process.execPath, [path.join(RAIZ, 'tests', 'rendimiento.js'), '--guardar-base', '--src', src, '--etiqueta', etiqueta], { cwd: RAIZ, stdio: ['ignore', 'ignore', 'inherit'] });
    console.log('Línea base guardada en tests/golden/rendimiento_base.json');
  }
  console.log('\nListo. Compruebe con:  node tests/run.js');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
