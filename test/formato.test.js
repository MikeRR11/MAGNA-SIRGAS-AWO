// node test/formato.test.js
// Comprueba el formateador nuevo y que, para cualquier valor, el número que
// representa es exactamente el mismo que mostraba el formateador anterior.
const assert = require('assert');
const path = require('path');
const { separadorDecimalSistema, formatoNumero, formatoCopia, limpiarTextoCopia, parseNumero, normalizarIngreso, parseGMS } = require(path.join(__dirname, '..', 'src', 'class', 'formato.js'));
const { fijarSeparadorDecimalCopia } = require(path.join(__dirname, '..', 'src', 'class', 'formato.js'));
// Las comprobaciones de este archivo son del formato en coma decimal; el formato con punto se prueba en decimal.test.js.
fijarSeparadorDecimalCopia(',');

// Copia fiel del formateador publicado en 1.0.0 (agrupaba con espacios).
function formatoAnterior(valor, decimales, unidad) {
  if (valor === null || valor === undefined || valor === '') return valor;
  const num = Number(valor);
  if (isNaN(num)) return valor;
  const dec = (decimales === undefined || decimales === null) ? 6 : decimales;
  const partes = num.toFixed(dec).split('.');
  let entero = partes[0];
  let signo = '';
  if (entero.charAt(0) === '-') { signo = '-'; entero = entero.slice(1); }
  entero = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  let resultado = signo + entero;
  if (dec > 0) resultado += ',' + partes[1].replace(/(\d{3})(?=\d)/g, '$1 ');
  if (unidad) resultado += ' ' + unidad;
  return resultado;
}

// Espacio fino (U+202F) que agrupa de a tres los decimales largos en pantalla.
const NB = ' ';

let n = 0;
function caso(real, esperado) { assert.strictEqual(real, esperado); n++; }

// Ejemplos del requerimiento
caso(formatoNumero(1584218.035896, 6), '1.584.218,035' + NB + '896');
caso(formatoNumero(1584218.035896, 6, 'metros'), '1.584.218,035' + NB + '896');
caso(formatoNumero(2577.627, 6, 'metros'), '2.577,627' + NB + '000');
caso(formatoCopia(1584218.035896, 6), '1584218,035896');
caso(formatoNumero(-74.0758, 12), '-74,075' + NB + '800' + NB + '000' + NB + '000');
caso(formatoNumero(4, 0), '4');
caso(formatoNumero(999, 3), '999,000');
caso(formatoNumero(-1234567.5, 1), '-1.234.567,5');
caso(formatoNumero(-0.0000001, 3), '0,000');
caso(formatoNumero('', 3), '');
caso(formatoNumero(null, 3), null);
caso(formatoNumero('abc', 3), 'abc');
// Sin espacios normales: solo el espacio fino entre grupos de decimales.
caso(formatoNumero(123456789.123456789, 9).split(NB).join('_'), '123.456.789,123_456_791');
caso(/[ \t]/.test(formatoNumero(123456789.123456789, 9)), false);

// Limpieza de lo que se copia
caso(limpiarTextoCopia('1.584.218,035896', ','), '1584218,035896');
caso(limpiarTextoCopia(' 2.577,627 ', ','), '2577,627');
caso(limpiarTextoCopia('PT001\t1.584.218,035896\t-6.116.279,098595\t26,6001', ','), 'PT001\t1584218,035896\t-6116279,098595\t26,6001');
caso(limpiarTextoCopia('Época 2018.0', ','), 'Época 2018.0');
caso(limpiarTextoCopia('4,596200000000', ','), '4,596200000000');
caso(limpiarTextoCopia('1.5', ','), '1.5');

// Con punto decimal
caso(limpiarTextoCopia('1.584.218,035896', '.'), '1584218.035896');
caso(limpiarTextoCopia('PT001	1.584.218,035896	-74,0758	26,6001', '.'), 'PT001	1584218.035896	-74.0758	26.6001');
caso(limpiarTextoCopia('Época 2018.0', '.'), 'Época 2018.0');
caso(limpiarTextoCopia('4,596200000000', '.'), '4.596200000000');

// Lectura de lo que se escribe o se pega
caso(parseNumero('1.584.218,035896'), 1584218.035896);
caso(parseNumero('1584218,035896'), 1584218.035896);
caso(parseNumero('1584218.035896'), 1584218.035896);
caso(parseNumero('1,584,218.035896'), 1584218.035896);
caso(parseNumero(' -74,0758 '), -74.0758);
caso(parseNumero('2577,627 metros'), 2577.627);
caso(parseNumero('1 584 218,035896'), 1584218.035896);
caso(parseNumero('1.584'), 1.584);
caso(Number.isNaN(parseNumero('')), true);
caso(Number.isNaN(parseNumero('abc')), true);

// Equivalencia numérica con el formateador anterior (valores aleatorios y
// todos los decimales que usa la app): mismo número, solo otra presentación.
let semilla = 12345;
const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
for (let i = 0; i < 20000; i++) {
  const escala = Math.pow(10, Math.floor(azar() * 8) - 1);
  const v = (azar() - 0.5) * 2 * escala;
  for (const d of [0, 2, 3, 4, 6, 8, 10, 12]) {
    const viejo = formatoAnterior(v, d, 'metros').replace(/ metros$/, '').replace(/ /g, '');
    const nuevo = formatoNumero(v, d);
    const copia = formatoCopia(v, d);
    const viejoNorm = viejo.replace(/^-(?=0(,0*)?$)/, '');
    caso(nuevo.replace(/[. ]/g, ''), viejoNorm);
    caso(copia, viejoNorm);
    caso(limpiarTextoCopia(nuevo, ','), copia);
    // Con 0 decimales "3.904" es ambiguo (se lee como decimal); la app solo usa
    // 0 decimales para grados y minutos, que no llevan miles.
    if (d > 0) caso(parseNumero(nuevo), Number(viejoNorm.replace(",", ".")));
  }
}


// Normalización de lo que se pega en los campos de entrada
caso(normalizarIngreso(' 1.584.218,035896 m '), '1584218,035896');
caso(normalizarIngreso('1584218.035896'), '1584218,035896');
caso(normalizarIngreso('1,584,218.035896'), '1584218,035896');
caso(normalizarIngreso('2 065 965,111917 metros'), '2065965,111917');
caso(normalizarIngreso('-74.0758'), '-74,0758');
caso(normalizarIngreso('1.584.218'), '1584218');
caso(normalizarIngreso('abc'), null);
caso(JSON.stringify(parseGMS(`N6°07'17.00346"`)), JSON.stringify({ grados: 6, minutos: 7, segundos: '17,00346', hemisferio: 'N', negativo: false }));
caso(parseGMS(`O75°32'27.81344"`).hemisferio, 'W');
caso(parseGMS(`-74°04'32.88"`).negativo, true);
caso(parseGMS('4.596'), null);
caso(parseGMS(`6°61'0"`), null);

console.log(`OK: ${n} comprobaciones del formato numérico.`);
