// Prueba de copiado y pegado con el separador decimal elegido (Punto por defecto / Coma / Auto).
// Simula cómo lee Excel un texto pegado según su configuración regional y comprueba
// que lo que la app copia se lee como el mismo número, y que lo que se pega o se
// teclea queda bien formado. Sin DOM ni Electron.
const assert = require('assert');
const path = require('path');
const F = require(path.join(__dirname, '..', 'src', 'class', 'formato.js'));

let n = 0;
const igual = (a, b, msg) => { assert.strictEqual(a, b, msg); n++; };

// Excel con símbolo decimal ',' (es-CO) o '.' (en-US): lo que entiende como número.
function excelLee(texto, decimal) {
    const miles = decimal === ',' ? '.' : ',';
    if (!new RegExp('^-?\\d+(\\' + decimal + '\\d+)?$').test(texto)) return null; // se guardaría como texto
    return Number(texto.replace(decimal, '.'));
}

// Valor inicial (nadie ha fijado el modo): punto.
igual(F.modoSeparadorDecimal(), '.', 'por defecto el modo es punto');
igual(F.separadorDecimalCopia(), '.', 'por defecto se copia con punto');

const PANTALLA = '1.584.218,035896';
const VALOR = 1584218.035896;

for (const modo of ['.', ',']) {
    F.fijarSeparadorDecimalCopia(modo);
    igual(F.modoSeparadorDecimal(), modo, 'el modo se guarda');
    igual(F.separadorDecimalCopia(), modo, 'el separador efectivo es el elegido');

    // Copiado: lo copiado se lee como el mismo número en el Excel de ese modo.
    const copiado = F.limpiarTextoCopia(PANTALLA);
    igual(copiado, '1584218' + modo + '035896', `copia con "${modo}"`);
    igual(excelLee(copiado, modo), VALOR, `Excel (${modo}) lee el valor copiado como número`);

    // Fila con varias celdas (tabuladores): todas las cifras conservan sus decimales.
    const fila = F.limpiarTextoCopia('PT1\t' + PANTALLA + '\t-74,0758\t2.577,627000');
    igual(fila, ['PT1', '1584218' + modo + '035896', '-74' + modo + '0758', '2577' + modo + '627000'].join('\t'), 'fila copiada');

    // Pegado: un valor de Excel (con punto o coma) se normaliza al separador elegido.
    for (const pegado of ['1584218.035896', '1584218,035896', ' 1.584.218,035896 m ']) {
        const normal = F.conSeparador(F.normalizarIngreso(pegado));
        igual(normal, '1584218' + modo + '035896', `pegar "${pegado}" con "${modo}"`);
        igual(F.parseNumero(normal), VALOR, 'lo pegado se lee como el mismo número');
    }

    // Teclado: lo escrito con el punto normal o la coma (teclado numérico) se lee igual.
    igual(F.parseNumero('4.5962'), 4.5962, 'punto escrito');
    igual(F.parseNumero('4,5962'), 4.5962, 'coma escrita');
    igual(F.conSeparador('4,5962'), '4' + modo + '5962', 'se forma con el separador elegido');
}

// El error original: texto con coma en un Excel de punto decimal no es un número con decimales.
igual(excelLee('1584218,035896', '.'), null, 'coma en Excel de punto: no es número decimal (el fallo que se corrigió)');

// Pantalla: el formato de los resultados sigue al selector.
F.fijarSeparadorDecimalCopia('.');
const FINO = ' ';
igual(F.formatoNumero(2235030.863477, 6), '2' + FINO + '235' + FINO + '030.863' + FINO + '477', 'pantalla con punto: decimal punto, espacio fino de miles y decimales de a tres');
igual(F.formatoNumero(6.121064421051, 12), ['6.121', '064', '421', '051'].join(FINO), 'pantalla con punto: sin miles, decimales agrupados');
igual(F.formatoNumero(-75.5404556, 6), '-75.540' + FINO + '456', 'negativo con punto');
igual(F.formatoDMS(4.5962, 6, 'N'), "4°35'46.320000\"N", 'DMS con punto');
assert.ok(F.formatoDMS(6.254399, 8, 'N').indexOf(',') < 0, 'DMS con punto no lleva coma'); n++;
// Copiado seleccionando el texto de pantalla: queda sin espacio y con punto.
igual(F.limpiarTextoCopia('2' + FINO + '235' + FINO + '030.863477'), '2235030.863477', 'copiar texto de pantalla (punto) sin espacio');
igual(F.limpiarTextoCopia('PT1\t2' + FINO + '235' + FINO + '030.863477\t-75.540456'), 'PT1\t2235030.863477\t-75.540456', 'fila de pantalla (punto)');
igual(F.parseNumero(F.limpiarTextoCopia('2' + FINO + '235' + FINO + '030.863477')), 2235030.863477, 'lo copiado conserva el valor');
// Tres decimales con punto: el punto es decimal, no de miles (antes «809.750» → «809750»).
igual(F.limpiarTextoCopia('582.090', '.'), '582.090', 'tres decimales con punto se copian igual');
igual(F.limpiarTextoCopia('-75.123', '.'), '-75.123', 'longitud con tres decimales');
igual(F.limpiarTextoCopia('2' + FINO + '582.090', '.'), '2582.090', 'miles con espacio fino y tres decimales');
igual(F.limpiarTextoCopia('N0 1' + FINO + '180' + FINO + '809.750 · PP 1' + FINO + '600 m', '.'), 'N0 1180809.750 · PP 1600 m', 'texto del origen aplicado');
igual(F.limpiarTextoCopia('1.584.218,035896', '.'), '1584218.035896', 'pantalla con coma se sigue limpiando con Punto');
igual(F.parseNumero('2' + FINO + '235' + FINO + '030.863477'), 2235030.863477, 'leer de vuelta el texto de pantalla (punto)');
F.fijarSeparadorDecimalCopia(',');
igual(F.formatoNumero(2235030.863477, 6), '2.235.030,863' + FINO + '477', 'pantalla con coma: miles con punto, decimales de a tres');
igual(F.limpiarTextoCopia('2.235.030,863477'), '2235030,863477', 'copiar con coma');
// Cambio de selector con resultados a la vista.
igual(F.reformatearPantalla('2.235.030,863' + FINO + '477', ',', '.'), '2' + FINO + '235' + FINO + '030.863' + FINO + '477', 'coma → punto');
igual(F.reformatearPantalla('2' + FINO + '235' + FINO + '030.863' + FINO + '477', '.', ','), '2.235.030,863' + FINO + '477', 'punto → coma');
igual(F.reformatearPantalla('6,121064421051', ',', '.'), ['6.121', '064', '421', '051'].join(FINO), 'decimal sin agrupar (texto anterior) → agrupado');
igual(F.reformatearPantalla(['6,121', '064', '421', '051'].join(FINO), ',', '.'), ['6.121', '064', '421', '051'].join(FINO), 'decimal agrupado coma → punto');
igual(F.reformatearPantalla("6°07'15,83191578\"N", ',', '.'), "6°07'15.83191578\"N", 'DMS coma → punto');
igual(F.reformatearPantalla('Fuera de los orígenes', ',', '.'), 'Fuera de los orígenes', 'texto no numérico intacto');

// Modo Auto: sigue al equipo, con valor válido, y cambiar a manual y volver restablece.
F.fijarSeparadorDecimalCopia('auto');
igual(F.modoSeparadorDecimal(), 'auto', 'modo auto');
assert.ok(['.', ','].includes(F.separadorDecimalSistema()), 'el sistema devuelve punto o coma'); n++;
igual(F.separadorDecimalCopia(), F.separadorDecimalSistema(), 'auto = configuración del equipo');
F.fijarSeparadorDecimalCopia('x');
igual(F.modoSeparadorDecimal(), '.', 'un valor inválido vuelve al valor por defecto (punto)');
F.fijarSeparadorDecimalCopia(null);
igual(F.modoSeparadorDecimal(), '.', 'sin preferencia guardada (null) = punto');
igual(F.limpiarTextoCopia(PANTALLA), '1584218.035896', 'por defecto se copia 1584218.035896');
igual(F.parseNumero(F.normalizarIngreso('1584218.035896')), VALOR, 'lo pegado con punto conserva el valor');
igual(F.parseNumero('4,5962'), 4.5962, 'la coma se sigue aceptando al escribir');

// ── Decimales largos agrupados de a tres en pantalla; la copia no cambia ──
// En pantalla «4.45454646535564» se ve «4.454 546 465 355 64» (espacio fino
// U+202F). Al copiar (botón, fila, Ctrl+C o selección manual) sale el dato limpio.
const g = (...partes) => partes.join(FINO);
for (const modo of ['.', ',']) {
    F.fijarSeparadorDecimalCopia(modo);
    const d = modo;
    // Formato de pantalla
    igual(F.formatoNumero(4.45454646535564, 14), g('4' + d + '454', '546', '465', '355', '64'), `pantalla (${d}): ejemplo del requerimiento`);
    igual(F.formatoNumero(26.6001, 4), '26' + d + '6001', `pantalla (${d}): 4 decimales no se agrupan`);
    igual(F.formatoNumero(582.09, 3), '582' + d + '090', `pantalla (${d}): 3 decimales iguales`);
    igual(F.formatoNumero(0.12345, 5), g('0' + d + '123', '45'), `pantalla (${d}): desde 5 decimales se agrupa`);
    igual(F.formatoNumero(-0.000001, 6), g('-0' + d + '000', '001'), `pantalla (${d}): negativo pequeño`);
    igual(F.formatoNumero(12, 0), '12', `pantalla (${d}): sin decimales`);
    const miles = modo === '.' ? g('1', '584', '218' + d + '035', '896') : g('1.584.218' + d + '035', '896');
    igual(F.formatoNumero(1584218.035896, 6), miles, `pantalla (${d}): miles y decimales`);

    // Copia limpia
    const pant = F.formatoNumero(4.45454646535564, 14);
    igual(F.limpiarTextoCopia(pant), '4' + d + '45454646535564', `copia (${d}): sin espacios`);
    igual(excelLee(F.limpiarTextoCopia(pant), modo), 4.45454646535564, `copia (${d}): Excel lo lee como número`);
    igual(F.limpiarTextoCopia(miles), '1584218' + d + '035896', `copia (${d}): miles y decimales`);
    igual(F.limpiarTextoCopia('PT1\t' + miles + '\t' + pant + '\t' + F.formatoNumero(26.6001, 4)),
        ['PT1', '1584218' + d + '035896', '4' + d + '45454646535564', '26' + d + '6001'].join('\t'), `copia (${d}): fila con tabuladores`);
    igual(F.limpiarTextoCopia(' ' + pant + ' \r\n'), '4' + d + '45454646535564', `copia (${d}): recorta bordes`);
    // Selección manual parcial o con texto alrededor.
    igual(F.limpiarTextoCopia(g('546', '465', '355', '64')), '54646535564', `copia (${d}): selección solo de decimales`);
    igual(F.limpiarTextoCopia('Latitud: ' + pant + ' grados'), 'Latitud: 4' + d + '45454646535564 grados', `copia (${d}): selección con texto`);
    igual(F.limpiarTextoCopia('PT 1 2 de 3'), 'PT 1 2 de 3', `copia (${d}): los espacios normales no se tocan`);
    igual(F.limpiarTextoCopia("6°07'15" + d + "83191578\"N"), "6°07'15" + d + "83191578\"N", `copia (${d}): sexagesimal intacto`);

    // Lectura de un valor de pantalla (campos que el usuario edita o pega)
    igual(F.parseNumero(pant), 4.45454646535564, `lectura (${d}): parseNumero ignora el espacio fino`);
    igual(F.parseNumero(miles), 1584218.035896, `lectura (${d}): miles y decimales`);
    igual(F.normalizarIngreso(pant), '4,45454646535564', `lectura (${d}): normalizarIngreso conserva todos los decimales`);
    igual(F.normalizarIngreso(miles), '1584218,035896', `lectura (${d}): normalizarIngreso con miles`);
    igual(F.parseGMS(pant), null, `lectura (${d}): un decimal agrupado no se toma por sexagesimal`);
}
// Cambiar el selector con resultados agrupados a la vista.
igual(F.reformatearPantalla(g('4.454', '546', '465', '355', '64'), '.', ','), g('4,454', '546', '465', '355', '64'), 'selector punto → coma agrupado');
igual(F.reformatearPantalla(g('1.584.218,035', '896'), ',', '.'), g('1', '584', '218.035', '896'), 'selector coma → punto agrupado');
igual(F.agruparDecimales('45454646535564'), g('454', '546', '465', '355', '64'), 'agruparDecimales');
igual(F.agruparDecimales('6001'), '6001', 'agruparDecimales: corto igual');

// Propiedad: para cualquier valor y número de decimales, con los dos separadores,
// lo copiado es exactamente formatoCopia y se lee como el mismo número.
let semilla = 2026;
const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
for (const modo of ['.', ',']) {
    F.fijarSeparadorDecimalCopia(modo);
    for (let i = 0; i < 4000; i++) {
        const v = (azar() - 0.5) * 2 * Math.pow(10, Math.floor(azar() * 9) - 2);
        for (const dec of [2, 3, 4, 5, 6, 8, 10, 12, 14]) {
            const pant = F.formatoNumero(v, dec);
            const copia = F.conSeparador(F.formatoCopia(v, dec), modo);
            igual(F.limpiarTextoCopia(pant), copia, `copia ${v} (${dec}, ${modo})`);
            igual(F.parseNumero(pant), F.parseNumero(copia), `lectura ${v} (${dec}, ${modo})`);
            igual(F.reformatearPantalla(F.reformatearPantalla(pant, modo, modo === '.' ? ',' : '.'), modo === '.' ? ',' : '.', modo), pant, `ida y vuelta del selector ${v}`);
        }
    }
}

console.log(`OK: ${n} comprobaciones de copiado y pegado con separador decimal.`);
