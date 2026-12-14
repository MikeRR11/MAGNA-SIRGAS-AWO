#!/usr/bin/env node
'use strict';
// Lectura de lo que el usuario escribe o pega: parseNumero, normalizarIngreso y
// parseGMS de src/class/formato.js. Un número mal leído entra mal al cálculo sin
// que ninguna fórmula falle, por eso se prueba aparte.
//
//   node tests/ingreso.test.js [--src <carpeta src>]
//
// Salida: 0 = todo cumple; 1 = algún caso falla; 2 = el código no trae esas funciones.
const path = require('path');
const args = process.argv.slice(2);
const i = args.indexOf('--src');
const SRC = path.resolve(i >= 0 ? args[i + 1] : path.join(__dirname, '..', 'src'));
const f = require(path.join(SRC, 'class', 'formato.js'));
f.fijarSeparadorDecimalCopia(','); // estas comprobaciones son del formato con coma; con punto: test/decimal.test.js
if (typeof f.parseNumero !== 'function') { console.error('formato.js no exporta parseNumero'); process.exit(2); }

let fallos = 0, total = 0;
const lineas = [];
function espera(desc, obtenido, esperado) {
  total++;
  const ok = Object.is(obtenido, esperado) || (typeof obtenido === 'number' && typeof esperado === 'number' && Number.isNaN(obtenido) && Number.isNaN(esperado));
  if (!ok) fallos++;
  lineas.push(`${ok ? '✓' : '✗'} ${desc}` + (ok ? `  →  ${JSON.stringify(obtenido)}` : `\n      esperado: ${JSON.stringify(esperado)}\n      obtenido: ${JSON.stringify(obtenido)}`));
}

lineas.push('── parseNumero: texto → número');
const N = [
  ['1168882.2794', 1168882.2794], ['1168882,2794', 1168882.2794], ['1.168.882,279400', 1168882.2794], ['1,168,882.2794', 1168882.2794],
  ['1 168 882,2794', 1168882.2794], ['-6.143.608,654650', -6143608.65465], ['-75,54095', -75.54095], ['-75.54095', -75.54095],
  ['6,12139', 6.12139], ['2640', 2640], ['2.640,000000', 2640], ['0,000100', 0.0001], ['+4,5981', 4.5981],
  ['1.168.882,279400 metros', 1168882.2794], ['80,5 m', 80.5], [' 4.5981 ', 4.5981], ['1e3', 1000],
  ['', NaN], ['abc', NaN], ['4,59,81', 45981], ['--5', NaN], ['5-', NaN],
];
for (const [t, e] of N) espera(`«${t}»`, f.parseNumero(t), e);
lineas.push('  dato: «1.584» (un punto y tres cifras) se lee como ' + f.parseNumero('1.584') + '; «1,584» como ' + f.parseNumero('1,584') + '; «1.584.218» como ' + f.parseNumero('1.584.218'));

if (typeof f.parseGMS === 'function') {
  lineas.push('── parseGMS: sexagesimal → grados decimales (valor que resulta)');
  const aDecimal = (t) => {
    const r = f.parseGMS(t);
    if (!r) return null;
    const v = r.grados + r.minutos / 60 + f.parseNumero(r.segundos) / 3600;
    const sur = r.negativo || r.hemisferio === 'S' || r.hemisferio === 'W';
    return Number((sur ? -v : v).toFixed(10));
  };
  const lat = Number((6 + 7 / 60 + 17.00346 / 3600).toFixed(10)), lon = -Number((75 + 32 / 60 + 27.81344 / 3600).toFixed(10));
  const G = [
    ['N6°07\'17,00346"', lat], ['6°07\'17,00346"N', lat], ['6°07\'17.00346"N', lat], ['6° 07\' 17,00346" N', lat], ['6 07 17,00346 N', lat],
    ['6°7\'17,00346"', lat], ['6º07′17,00346″N', lat],
    ['O75°32\'27,81344"', lon], ['75°32\'27,81344"W', lon], ['W75°32\'27.81344"', lon], ['-75°32\'27,81344"', lon], ['75°32\'27,81344"O', lon],
    ['S4°12\'55,08"', -Number((4 + 12 / 60 + 55.08 / 3600).toFixed(10))], ['12°30\'00"E', 12.5], ['4°35\'', Number((4 + 35 / 60).toFixed(10))],
    ['6°60\'00"N', null], ['6°07\'60"N', null], ['6,12139', null], ['abc', null], ['', null],
  ];
  for (const [t, e] of G) espera(`«${t}»`, aDecimal(t), e);
} else lineas.push('── parseGMS: no existe en este código (es posterior)');

if (typeof f.normalizarIngreso === 'function') {
  lineas.push('── normalizarIngreso: lo pegado queda en un texto que parseNumero lee igual');
  for (const t of ['1.168.882,279400', '1168882.2794', '1 168 882,2794', '-6.143.608,654650 metros', '6,12139', '-75.54095', '2640 m']) {
    const n = f.normalizarIngreso(t);
    espera(`«${t}» → «${n}» conserva el valor`, f.parseNumero(n), f.parseNumero(t));
  }
}

console.log(`Lectura de datos de entrada — ${path.join(SRC, 'class', 'formato.js')}\n`);
console.log(lineas.join('\n'));
console.log(`\n${total - fallos} de ${total} casos cumplen` + (fallos ? `; ${fallos} FALLAN.` : '.'));
process.exit(fallos ? 1 : 0);
