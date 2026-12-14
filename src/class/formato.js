// Formato numérico de la aplicación (pensado para planillas de Excel en
// español de Colombia):
//   - En pantalla: punto como separador de miles y coma decimal; los decimales
//     largos (5 o más cifras) se agrupan de a tres con un espacio fino para que
//     se lean mejor.                         1584218.035896 → "1.584.218,035 896"
//   - Al copiar o exportar: solo la coma decimal (decisión de Michael Rojas,
//     IGAC, nov-2026), que Excel reconoce como número sin depender de la
//     configuración regional de miles.      1584218.035896 → "1584218,035896"
//   - Nunca se agrega la unidad al valor: la unidad va en la etiqueta del
//     campo, p. ej. «Norte (m)».
// El número de decimales es el mismo que antes (toFixed), así que los
// resultados no cambian: solo su presentación.

function partesNumero(valor, decimales) {
    const num = Number(valor);
    const dec = (decimales === undefined || decimales === null) ? 6 : decimales;
    let [entero, decimal] = num.toFixed(dec).split('.');
    let signo = '';
    if (entero.charAt(0) === '-') {
        signo = '-';
        entero = entero.slice(1);
    }
    // toFixed puede dar "-0,000" para valores negativos muy pequeños.
    if (signo && /^0*$/.test(entero) && (!decimal || /^0*$/.test(decimal))) signo = '';
    return { signo, entero, decimal };
}

const ESPACIO_MILES = ' '; // espacio fino de miles con punto decimal
// Mismo espacio fino (U+202F, no separable: el número no se parte en dos líneas)
// entre grupos de tres decimales. Solo en pantalla: al copiar se quita.
const ESPACIO_DECIMALES = ESPACIO_MILES;
// Desde cuántas cifras decimales se agrupan. Con 4 o menos no se agrupa
// («26,6001», «-74,0758»), como recomiendan el SI y la NIST para cuatro cifras.
const MIN_DECIMALES_AGRUPAR = 5;

// "035896" → "035 896"; "45454646535564" → "454 546 465 355 64". Corto: igual.
function agruparDecimales(decimal) {
    if (!decimal || decimal.length < MIN_DECIMALES_AGRUPAR) return decimal;
    return decimal.replace(/\d{3}(?=\d)/g, '$&' + ESPACIO_DECIMALES);
}

function esValorVacio(valor) {
    return valor === null || valor === undefined || valor === '';
}

// Para mostrar en pantalla: "1.584.218,035 896". El tercer argumento (unidad)
// se acepta por compatibilidad pero se ignora: la unidad va en la etiqueta.
function formatoNumero(valor, decimales /*, unidad */) {
    if (esValorVacio(valor)) return valor;
    if (!Number.isFinite(Number(valor))) return valor;
    const { signo, entero, decimal } = partesNumero(valor, decimales);
    // Con punto decimal los miles llevan un espacio fino ("2 235 030.863 477"); al
    // copiar se quita (limpiarTextoCopia). Con coma: "2.235.030,863 477".
    const punto = separadorDecimalCopia() === '.';
    const miles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, punto ? ESPACIO_MILES : '.');
    return signo + miles + (decimal !== undefined ? (punto ? '.' : ',') + agruparDecimales(decimal) : '');
}

// Para copiar o exportar a Excel: "1584218,035896".
function formatoCopia(valor, decimales) {
    if (esValorVacio(valor)) return valor;
    if (!Number.isFinite(Number(valor))) return valor;
    const { signo, entero, decimal } = partesNumero(valor, decimales);
    return signo + entero + (decimal !== undefined ? ',' + decimal : '');
}

// Número mostrado con puntos de miles: "1.584.218,035896", "-74,0758", "2.577".
// Solo se reconoce como número de pantalla si los grupos son exactos de 3
// cifras, para no confundir fechas ("2018.0") ni decimales con punto.
const RE_NUMERO_PANTALLA = /(^|[^\d.,])(-?\d{1,3}(?:\.\d{3})+(?:,\d+)?)(?![\d.,])/g;
// Con separador Punto, un solo grupo «.ddd» es decimal («-75.123», «582.090»), como
// en parseNumero: solo se quitan puntos de miles si hay dos o más grupos o coma
// decimal («1.584.218», «2.577,627»). Antes «809.750» se copiaba como «809750».
const RE_NUMERO_PANTALLA_ESTRICTO = /(^|[^\d.,])(-?\d{1,3}(?:(?:\.\d{3}){2,}(?:,\d+)?|\.\d{3},\d+))(?![\d.,])/g;

// Convierte el texto de pantalla en texto para Excel: quita los puntos de
// miles de cada número con formato de pantalla y recorta espacios al inicio
// y al final. No toca el resto del texto (tabuladores entre columnas, etc.).
// Número de pantalla con punto decimal: miles con espacio fino ("2 235 030.863477").
const RE_NUMERO_PANTALLA_ESP = /(^|[^\d.,])(-?\d{1,3}(?: \d{3})+(?:[.,]\d+)?)(?![\d.,])/g;
const RE_ESPACIO_ENTRE_CIFRAS = /(?<=\d) (?=\d)/g;
const RE_DECIMAL_COMA = /(^|[^\d.,])(-?\d+,\d+)(?![\d.,])/g;

// Separador decimal al copiar/exportar a Excel y al escribir: '.' o ','.
// Modo: '.' (por defecto), ',' o 'auto' (se toma la configuración regional del equipo).
let _sepSistema = null;
function separadorDecimalSistema() {
    if (_sepSistema) return _sepSistema;
    let sep = null;
    // Windows: el «Símbolo decimal» de Configuración regional, que es el que usa Excel.
    try {
        if (process && process.platform === 'win32') {
            const out = require('child_process').execFileSync('reg',
                ['query', 'HKCU\\Control Panel\\International', '/v', 'sDecimal'],
                { encoding: 'utf8', timeout: 2000, windowsHide: true });
            const m = out.match(/sDecimal\s+REG_SZ\s+(\S)/);
            if (m && (m[1] === ',' || m[1] === '.')) sep = m[1];
        }
    } catch (e) { /* se prueba con el idioma */ }
    if (!sep) {
        try {
            const loc = (typeof navigator !== 'undefined' && navigator.language) || undefined;
            sep = new Intl.NumberFormat(loc).format(1.5).indexOf(',') >= 0 ? ',' : '.';
        } catch (e) { sep = '.'; }
    }
    _sepSistema = sep;
    return sep;
}

// '.' (por defecto) | ',' | 'auto'. Solo en memoria: la preferencia del usuario se guarda y
// se restaura en src/js/copia-excel.js (este módulo no toca el DOM).
const MODO_POR_DEFECTO = '.';
let _modoSep = MODO_POR_DEFECTO;
function modoSeparadorDecimal() { return _modoSep; }

function separadorDecimalCopia() {
    const modo = modoSeparadorDecimal();
    return modo === 'auto' ? separadorDecimalSistema() : modo;
}

function fijarSeparadorDecimalCopia(modo) {
    // Sin preferencia guardada (null) o con un valor desconocido: punto.
    _modoSep = (modo === ',' || modo === '.' || modo === 'auto') ? modo : MODO_POR_DEFECTO;
}

// Cambia un valor ya mostrado en pantalla de un separador decimal a otro, para
// que los resultados que quedan a la vista sigan el selector sin recalcular.
//   "2.235.030,863477" ↔ "2 235 030.863477"   6°07'15,8319" ↔ 6°07'15.8319"
// Devuelve el texto igual si no es un número ni un ángulo de pantalla.
function reformatearPantalla(texto, de, a) {
    if (typeof texto !== 'string' || de === a || !texto) return texto;
    if (texto.indexOf('°') >= 0) return texto.replace(/(\d)[,.](\d+)"/, (m, e, d) => e + a + d + '"');
    // Los decimales pueden venir agrupados ("863 477"): se leen sin el espacio.
    const m = de === ','
        ? texto.match(/^(-?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+(?: \d+)*))?$/)
        : texto.match(/^(-?)(\d{1,3}(?: \d{3})+|\d+)(?:\.(\d+(?: \d+)*))?$/);
    if (!m) return texto;
    const entero = m[2].replace(/[. ]/g, '');
    const miles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, a === '.' ? ESPACIO_MILES : '.');
    return m[1] + miles + (m[3] !== undefined ? a + agruparDecimales(m[3].replace(/ /g, '')) : '');
}

// Un número en texto con coma decimal ("4,5962") al separador elegido.
function conSeparador(texto, separador) {
    if (texto === null || texto === undefined) return texto;
    return String(texto).replace(',', separador || separadorDecimalCopia());
}

function limpiarTextoCopia(texto, separador) {
    if (texto === null || texto === undefined) return texto;
    const sep = separador || separadorDecimalCopia();
    // Primero se quita el espacio fino entre cifras (miles con punto decimal y
    // grupos de decimales): "2 235 030.863 477" → "2235030.863477". La app
    // solo pone ese espacio dentro de los números; los espacios normales no se tocan.
    let r = String(texto)
        .replace(RE_ESPACIO_ENTRE_CIFRAS, '')
        .replace(sep === '.' ? RE_NUMERO_PANTALLA_ESTRICTO : RE_NUMERO_PANTALLA, (m, pre, num) => pre + num.replace(/\./g, ''))
        .replace(RE_NUMERO_PANTALLA_ESP, (m, pre, num) => pre + num.replace(/ /g, ''))
        .replace(/^[\s  ]+|[\s  ]+$/g, '');
    // Con punto decimal, "4,5962" pasa a "4.5962": un Excel con punto decimal
    // leería la coma como separador de miles (45962).
    if (sep === '.') r = r.replace(RE_DECIMAL_COMA, (m, pre, num) => pre + num.replace(',', '.'));
    return r;
}

// Lee un número escrito a mano o copiado de pantalla. Acepta coma o punto
// decimal, puntos o espacios de miles y la palabra «metros».
//   "1.584.218,035896" "1584218,035896" "1584218.035896" "1 584 218,03" → Number
// Ambigüedad: "1.584" (un solo punto, tres cifras) se lee como 1,584 (decimal):
// quien escribe a mano suele usar el punto como decimal.
function parseNumero(valor) {
    if (valor === null || valor === undefined) return NaN;
    if (typeof valor === 'number') return valor;
    let s = String(valor).trim().replace(/ /g, ' ').replace(/metros?\b|m\b/gi, '').replace(/\s+/g, '');
    if (!s) return NaN;
    const coma = s.lastIndexOf(',');
    const punto = s.lastIndexOf('.');
    if (coma >= 0 && punto >= 0) {
        if (coma > punto) s = s.replace(/\./g, '').replace(',', '.');
        else s = s.replace(/,/g, '');
    } else if (coma >= 0) {
        s = (s.split(',').length > 2) ? s.replace(/,/g, '') : s.replace(',', '.');
    } else if (punto >= 0 && s.split('.').length > 2) {
        s = s.replace(/\./g, '');
    }
    if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return NaN;
    return Number(s);
}

// Ángulo sexagesimal en una sola cadena, para mostrar y copiar sin que Excel
// lo rompa: sin espacios, con símbolos ASCII (° ' ") y coma decimal en los
// segundos, minutos con dos cifras. Excel lo guarda como texto (no lo convierte
// a fecha ni a número). Para cálculos en la planilla se copian los campos de
// grados, minutos y segundos por separado, o el valor decimal.
//   formatoDMS(4.5962, 6, 'N')  → 4°35'46,320000"N
//   formatoDMS(-74.0758, 6)     → -74°04'32,880000"
// Hace el acarreo cuando el redondeo de los segundos llega a 60.
function formatoDMS(grados, decimalesSeg, hemisferio) {
    const num = Number(grados);
    if (!Number.isFinite(num)) return '';
    const dec = (decimalesSeg === undefined || decimalesSeg === null) ? 6 : decimalesSeg;
    const abs = Math.abs(num);
    let g = Math.floor(abs);
    const mp = (abs - g) * 60;
    let m = Math.floor(mp);
    let s = Number(((mp - m) * 60).toFixed(dec));
    if (s >= 60) { s -= 60; m += 1; }
    if (m >= 60) { m -= 60; g += 1; }
    const signo = (!hemisferio && num < 0) ? '-' : '';
    const seg = formatoCopia(s, dec).split(',');
    seg[0] = seg[0].padStart(2, '0');
    return `${signo}${g}°${String(m).padStart(2, '0')}'${seg.join(separadorDecimalCopia())}"${hemisferio || ''}`;
}

// Texto pegado en un campo numérico → número válido para la app, sin
// espacios, sin separadores de miles ni unidades y con COMA decimal.
// Reglas generales (mismas de parseNumero):
//   - con punto y coma a la vez, el que va último es el decimal;
//   - un solo tipo repetido («1.584.218» / «1,584,218») son miles;
//   - un solo separador una vez es decimal («2577.627» → «2577,627»).
// Conserva todos los decimales escritos. Devuelve null si no es un número.
//   " 1.584.218,035896 m " → "1584218,035896"    "-74.0758" → "-74,0758"
function normalizarIngreso(texto) {
    if (texto === null || texto === undefined) return null;
    let s = String(texto).replace(/[   ]/g, ' ').trim()
        .replace(/\s*(metros?|m)\s*$/i, '').replace(/\s+/g, '');
    if (!s) return null;
    let signo = '';
    if (/^[+-]/.test(s)) { signo = s[0] === '-' ? '-' : ''; s = s.slice(1); }
    if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
    const coma = s.lastIndexOf(','), punto = s.lastIndexOf('.');
    let entero = s, decimal = '';
    if (coma >= 0 && punto >= 0) {
        const i = Math.max(coma, punto);
        entero = s.slice(0, i); decimal = s.slice(i + 1);
    } else if (coma >= 0 || punto >= 0) {
        const sep = coma >= 0 ? ',' : '.';
        if (s.split(sep).length === 2) { const i = s.indexOf(sep); entero = s.slice(0, i); decimal = s.slice(i + 1); }
    }
    entero = entero.replace(/[.,]/g, '');
    if (/[.,]/.test(decimal)) return null;
    if (!entero) entero = '0';
    return signo + entero + (decimal ? ',' + decimal : '');
}

// Ángulo sexagesimal pegado como texto («N6°07'17.00346"», «75 32 27,81 W»,
// «-74°04'32.88"») → { grados, minutos, segundos (texto con coma), hemisferio }
// o null si no es un ángulo sexagesimal. O = oeste (como en la planilla).
function parseGMS(texto) {
    const t = String(texto == null ? '' : texto).trim().replace(/[′’']/g, "'").replace(/[″”"]/g, '"').replace(/º/g, '°');
    let hem = '';
    const mh = t.match(/^([NSEWO])\s*|\s*([NSEWO])$/i);
    if (mh) hem = (mh[1] || mh[2]).toUpperCase();
    const negativo = /^-/.test(t.replace(/^[NSEWO]\s*/i, ''));
    const nums = t.replace(/^[NSEWO]\s*|\s*[NSEWO]$/ig, '').replace(/^-/, '').split(/[°'"\s]+/).filter(Boolean);
    if (nums.length < 2 || nums.length > 3 || !/[°'"\s]/.test(t)) return null;
    if (!nums.every(n => /^\d+([.,]\d+)?$/.test(n))) return null;
    const g = Number(nums[0]), m = Number(nums[1]);
    const segTexto = normalizarIngreso(nums[2] || '0');
    if (!Number.isInteger(g) || !Number.isInteger(m) || m >= 60 || parseNumero(segTexto) >= 60) return null;
    if (hem === 'O') hem = 'W';
    return { grados: g, minutos: m, segundos: segTexto, hemisferio: hem || null, negativo };
}

module.exports = { agruparDecimales, reformatearPantalla, conSeparador, separadorDecimalSistema, modoSeparadorDecimal, separadorDecimalCopia, fijarSeparadorDecimalCopia, formatoNumero, formatoCopia, limpiarTextoCopia, parseNumero, formatoDMS, normalizarIngreso, parseGMS };
