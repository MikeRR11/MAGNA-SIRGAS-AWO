#!/usr/bin/env node
'use strict';
// Captura manual de la 7.0.1 del 1-dic-2026:
//   - entrada rápida sexagesimal (src/view/controller/entrada_rapida_dms.js);
//   - filtro de un solo separador decimal (normalizarEntradaDecimal).
// Lo que se escribe aquí llena los campos de grados, minutos y segundos que
// usa el cálculo, así que un error de lectura entra al cálculo sin que falle
// ninguna fórmula.
//
//   node test/entrada_rapida.test.js [--ref <src de la 7.0.1>]
// Con --ref, además, compara caso por caso con el código de la 7.0.1.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const args = process.argv.slice(2);
const iRef = args.indexOf('--ref');
const SRC = path.join(__dirname, '..', 'src');
const REF = iRef >= 0 ? path.resolve(args[iRef + 1]) : null;

function cargarDms(src) {
  const ventana = {};
  vm.runInNewContext(fs.readFileSync(path.join(src, 'view', 'controller', 'entrada_rapida_dms.js'), 'utf8'), { window: ventana });
  return ventana.MagnaDmsQuick.parse;
}
const parse = cargarDms(SRC);
const { normalizarEntradaDecimal } = require(path.join(SRC, 'view', 'controller', 'numero_utils.js'));

let fallos = 0, total = 0;
function espera(desc, obtenido, esperado) {
  total++;
  const a = JSON.stringify(obtenido), b = JSON.stringify(esperado);
  if (a === b) return;
  fallos++;
  console.log(`✗ ${desc}\n    esperado: ${b}\n    obtenido: ${a}`);
}
const gms = (r) => r.error ? { error: true } : r.empty ? { empty: true } :
  { g: r.degrees, m: r.minutes, s: r.seconds, h: r.hemisphere, n: r.components, neg: r.negative };

const CASOS = [
  ['43556,7 N', { g: 4, m: 35, s: 56.7, h: 'N', n: 3, neg: false }],
  ['743556.25 W', { g: 74, m: 35, s: 56.25, h: 'O', n: 3, neg: false }],
  ['-0743556.25', { g: 74, m: 35, s: 56.25, h: null, n: 3, neg: true }],
  ['4 35 56,7 N', { g: 4, m: 35, s: 56.7, h: 'N', n: 3, neg: false }],
  ['4°35′56,7″S', { g: 4, m: 35, s: 56.7, h: 'S', n: 3, neg: false }],
  ["4°35'56.7\"N", { g: 4, m: 35, s: 56.7, h: 'N', n: 3, neg: false }],
  ['4:35:56.7 N', { g: 4, m: 35, s: 56.7, h: 'N', n: 3, neg: false }],
  ['74 4 32,88 O', { g: 74, m: 4, s: 32.88, h: 'O', n: 3, neg: false }],
  ['-74 4 32,88', { g: 74, m: 4, s: 32.88, h: null, n: 3, neg: true }],
  ['4 35', { g: 4, m: 35, s: 0, h: null, n: 2, neg: false }],
  ['4.5 N', { g: 4.5, m: 0, s: 0, h: 'N', n: 1, neg: false }],
  ['', { empty: true }],
  ['4 61 0 N', { error: true }],
  ['46100 N', { error: true }],           // compacto: 4° 61′ 00″
  ['43560 N', { error: true }],           // compacto: 4° 35′ 60″
  ['-4 35 56 S', { error: true }],        // signo y hemisferio a la vez
  ['4 35 56 N S', { error: true }],
  ['1 2 3 4', { error: true }],
  ['N', { error: true }],
];
for (const [t, e] of CASOS) espera(`entrada rápida ${JSON.stringify(t)}`, gms(parse(t)), e);

const DECIMAL = [
  ['1584218,035896', '1584218,035896'], ['-74.0758', '-74.0758'], ['+4,5', '+4,5'],
  ['4,5,6', '4,56'], ['1..2', '1.2'], ['1.584.218,035', '1.584218035'],
  ['12a3', '123'], ['4-5', '45'], ['--4', '-4'], [' 7 ', '7'], ['', ''], [null, ''],
];
for (const [t, e] of DECIMAL) espera(`un solo separador ${JSON.stringify(t)}`, normalizarEntradaDecimal(t), e);

if (REF) {
  const parseRef = cargarDms(REF);
  const refUtils = require(path.join(REF, 'view', 'controller', 'numero_utils.js'));
  for (const [t] of CASOS) espera(`igual a la 7.0.1: entrada rápida ${JSON.stringify(t)}`, parse(t), parseRef(t));
  for (const [t] of DECIMAL) espera(`igual a la 7.0.1: un solo separador ${JSON.stringify(t)}`, normalizarEntradaDecimal(t), refUtils.normalizarEntradaDecimal(t));
}

console.log(`Captura manual (7.0.1 del 1-dic-2026): ${total - fallos}/${total} casos${REF ? ', con cotejo contra la 7.0.1' : ''}.`);
process.exit(fallos ? 1 : 0);
