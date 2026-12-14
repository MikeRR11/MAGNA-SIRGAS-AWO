#!/usr/bin/env node
'use strict';
// Conversión y transformación POR ARCHIVO (src/view/conver_trans_masivo.ejs).
//
//   node tests/conversion_archivo.test.js --src "<ruta a otra copia>\src"
//
// Prueba de punta a punta sin Electron: extrae el script en línea de la vista,
// lo ejecuta con un DOM falso, «carga» un archivo con un FileReader simulado,
// pulsa «Calcular» y recoge lo que la vista entrega a la tabla de resultados.
// Los valores se comparan con el cálculo individual guardado en tests/golden.
// No modifica ningún archivo de la app.
//
// Salida: 0 = todo cumple; 1 = algún caso falla; 2 = error de carga.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Module = require('module');
const { habilitarNodeModulesDelRepo, silenciarConsola, restaurarConsola } = require('./lib/cargar');
const { PUNTOS } = require('./lib/casos');

const args = process.argv.slice(2);
const iSrc = args.indexOf('--src');
const SRC = path.resolve(iSrc >= 0 ? args[iSrc + 1] : path.join(__dirname, '..', 'src'));
const VISTA = path.join(SRC, 'view', 'conver_trans_masivo.ejs');
const golden = require('./golden/conversion.json').casos.puntos;
const formato = require(path.join(SRC, 'class', 'formato.js'));
formato.fijarSeparadorDecimalCopia(','); // formato con coma; con punto: test/decimal.test.js
const parseNumero = formato.parseNumero || ((v) => parseFloat(String(v).replace(/\./g, '').replace(',', '.')));

habilitarNodeModulesDelRepo();

// ── DOM falso ─────────────────────────────────────────────────────────────
function elemento(id) {
  const e = {
    id, value: '', textContent: '', innerHTML: '', hidden: false, disabled: false, title: '', checked: false,
    style: {}, dataset: {}, options: [], files: [], selectedIndex: -1, oyentes: {},
    classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    addEventListener(ev, fn) { (e.oyentes[ev] = e.oyentes[ev] || []).push(fn); },
    dispatchEvent(ev) { (e.oyentes[ev.type] || []).forEach(f => f.call(e, ev)); return true; },
    appendChild(h) { return h; }, setAttribute() {}, click() {}, focus() {},
    querySelector(sel) { return (e._hijos[sel] = e._hijos[sel] || elemento(id + ' ' + sel)); },
    querySelectorAll() { return []; },
    closest() { return elemento(id + '^'); },
    _hijos: {},
  };
  return e;
}

function extraerScript() {
  const html = fs.readFileSync(VISTA, 'utf8');
  const i = html.indexOf("getElementById('calcular_trans_cover')");
  if (i < 0) throw new Error('No se encontró el script del cálculo masivo en la vista');
  const ini = html.lastIndexOf('<script>', i) + '<script>'.length;
  const fin = html.indexOf('</script>', i);
  return html.slice(ini, fin);
}

// Ejecuta un cálculo por archivo completo. Devuelve { headers, rows, avisos }.
async function calcular(o) {
  const els = {};
  const radios = (nombre, valores, marcado) => valores.map(v => Object.assign(elemento(nombre + ':' + v), { value: v, checked: v === marcado }));
  const TIPOS = ['Geocentrica', 'ElipsoidalSexagesimal', 'ElipsoidalDecimal', 'PlanaCartesiana', 'UTM', 'GaussKruger', 'OrigenNacional', 'OrigenUsuario'];
  const grupos = {
    sistemaRefOrigen: radios('refO', ['MAGNA-SIRGAS', 'BOGOTÁ'], o.refOrigen || 'MAGNA-SIRGAS'),
    sistemaRefDestino: radios('refD', ['MAGNA-SIRGAS', 'BOGOTÁ'], o.refDestino || 'MAGNA-SIRGAS'),
    sistemaCoordOrigen: radios('coordO', TIPOS, o.origen),
    sistemaCoordDestino: radios('coordD', TIPOS, o.destino),
  };
  const avisos = [];
  const documento = {
    documentElement: elemento('html'),
    getElementById: (id) => (els[id] = els[id] || elemento(id)),
    getElementsByName: (n) => grupos[n] || [],
    querySelectorAll: () => [],
    querySelector: (sel) => {
      const m = /input\[name="(\w+)"\]:checked/.exec(sel);
      return m && grupos[m[1]] ? grupos[m[1]].find(r => r.checked) || null : null;
    },
    createElement: (t) => elemento('<' + t + '>'),
    addEventListener(ev, fn) { if (ev === 'DOMContentLoaded') documento._listo = fn; },
  };
  const ctx = {
    console: { log() {}, error() {}, warn() {} },
    document: documento,
    localStorage: { getItem: () => null, setItem() {} },
    alert: (m) => avisos.push(String(m)),
    Event: function (type) { this.type = type; },
    FileReader: function () {
      this.readAsText = (f) => this.onload({ target: { result: f.texto } });
      this.readAsArrayBuffer = (f) => this.onload({ target: { result: f.buffer } });
    },
    URL: { createObjectURL: () => '', revokeObjectURL() {} }, Blob: function () {},
    descargarXlsx() {},
    setTimeout, clearTimeout,
  };
  ctx.window = ctx;
  ctx.require = Module.createRequire(path.join(SRC, 'view', 'index.ejs'));
  // Los módulos que la vista carga con require() ven «document» como global (así es en Electron).
  globalThis.document = documento;
  if (o.origenDestinoId) documento.getElementById('origenes-cartesianos-destino').value = String(o.origenDestinoId);
  if (o.origenGlobalId) documento.getElementById('origenes-cartesianos').value = String(o.origenGlobalId);

  vm.runInContext(extraerScript(), vm.createContext(ctx), { filename: VISTA });
  documento._listo();
  let resultado = null;
  ctx.mostrarResultados = (headers, rows) => { resultado = { headers: Array.from(headers), rows: Array.from(rows, r => Array.from(r)) }; };

  const entrada = documento.getElementById('archivo-coordenadas');
  entrada.files = [o.archivo];
  entrada.oyentes.change[0].call(entrada, {});
  await documento.getElementById('calcular_trans_cover').oyentes.click[0].call(null, {});
  delete globalThis.document;
  return { ...(resultado || { headers: [], rows: [] }), avisos };
}

// ── Utilidades de archivo ─────────────────────────────────────────────────
const texto = (nombre, filas, sep, o = {}) => ({
  name: nombre, size: 1,
  texto: (o.bom ? '\uFEFF' : '') + filas.map(f => (sep === ' ' ? f.join('   ') : f.join(sep))).join(o.crlf === false ? '\n' : '\r\n') + '\r\n',
});
function xlsx(filas) {
  const XLSX = Module.createRequire(path.join(SRC, 'view', 'index.ejs'))('xlsx');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), 'Hoja1');
  return { name: 'puntos.xlsx', size: 1, buffer: XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) };
}

let fallos = 0, total = 0;
const informe = [];
const titulo = (t) => informe.push('── ' + t);
const dato = (t) => informe.push('  dato: ' + t);
function cumple(desc, ok, detalle) {
  total++;
  if (!ok) fallos++;
  informe.push(`${ok ? '✓' : '✗'} ${desc}` + (detalle ? `\n      ${detalle}` : ''));
}
let pendientes = 0;
// Comportamiento que hoy no se cumple y espera decisión de Michael: se informa, no cuenta como fallo.
function pendiente(desc, ok, detalle) {
  if (ok) return cumple(desc, true, detalle);
  pendientes++;
  informe.push('◌ PENDIENTE DE DECISIÓN — ' + desc + (detalle ? `\n      ${detalle}` : ''));
}
const num = (v) => (typeof v === 'number' ? v : parseNumero(v));
const NOMBRES = Object.keys(PUNTOS);
const G = (n) => golden['MAGNA-SIRGAS/' + n];
const M_GRADO = 111320;

// Compara una columna de resultados con valores esperados; devuelve la diferencia máxima.
function difMax(res, col, esperados) {
  let mx = 0;
  res.rows.forEach((r, k) => { const d = Math.abs(num(r[col]) - esperados[k]); mx = Math.max(mx, Number.isFinite(d) ? d : Infinity); });
  return mx;
}
const sinError = (res) => res.rows.length === NOMBRES.length && !res.rows.some(r => r.includes('ERROR'));

(async () => {
  silenciarConsola();
  const geo = [['ID', 'Latitud', 'Longitud', 'Altura']].concat(NOMBRES.map(n => [n, String(PUNTOS[n].phi), String(PUNTOS[n].lambda), String(PUNTOS[n].h)]));
  const base = { origen: 'ElipsoidalDecimal' };

  // ═══ 1. Curvilíneas decimales → cada sistema, frente al cálculo individual ═══
  titulo('Archivo de curvilíneas decimales (ID, Latitud, Longitud, Altura) → cada destino; se compara con el cálculo individual');
  {
    let r = await calcular({ ...base, destino: 'Geocentrica', archivo: texto('p.csv', geo, ',') });
    let d = Math.max(difMax(r, 1, NOMBRES.map(n => G(n).geocentricas.directa.X)), difMax(r, 2, NOMBRES.map(n => G(n).geocentricas.directa.Y)), difMax(r, 3, NOMBRES.map(n => G(n).geocentricas.directa.Z)));
    cumple('→ Geocéntricas X, Y, Z', sinError(r) && d <= 1e-6, `diferencia máxima ${d.toExponential(2)} m; encabezado ${r.headers.join(', ')}`);

    r = await calcular({ ...base, destino: 'OrigenNacional', archivo: texto('p.csv', geo, ',') });
    d = Math.max(difMax(r, 1, NOMBRES.map(n => G(n).origen_nacional.directa.este)), difMax(r, 2, NOMBRES.map(n => G(n).origen_nacional.directa.norte)));
    cumple('→ Origen Nacional (Este, Norte)', sinError(r) && d <= 1e-6, `diferencia máxima ${d.toExponential(2)} m; ejemplo ${r.rows[0].join(' | ')}`);

    r = await calcular({ ...base, destino: 'UTM', archivo: texto('p.csv', geo, ',') });
    d = Math.max(difMax(r, 1, NOMBRES.map(n => G(n).utm.directa.este)), difMax(r, 2, NOMBRES.map(n => G(n).utm.directa.norte)));
    const zonas = r.rows.map(x => x[3]).join(',') === NOMBRES.map(n => G(n).utm.zona).join(',');
    cumple('→ UTM (Este, Norte, Zona)', sinError(r) && d <= 1e-6 && zonas, `diferencia máxima ${d.toExponential(2)} m; zonas ${r.rows.map(x => x[3]).join(', ')}`);

    r = await calcular({ ...base, destino: 'GaussKruger', archivo: texto('p.csv', geo, ',') });
    const origenes = r.rows.map(x => x[3]);
    d = Math.max(difMax(r, 1, NOMBRES.map((n, k) => (G(n).gauss[origenes[k]] || { directa: {} }).directa.este)), difMax(r, 2, NOMBRES.map((n, k) => (G(n).gauss[origenes[k]] || { directa: {} }).directa.norte)));
    const esperados = { bogota: 'Central', antioquia: 'Central', costa: 'Central', sur: 'Este', pasto: 'Oeste' };
    cumple('→ Gauss-Krüger: valores iguales al individual con el origen que el archivo elige', sinError(r) && d <= 1e-6, `diferencia máxima ${d.toExponential(2)} m`);
    cumple('→ Gauss-Krüger: origen elegido por longitud (franjas de 3°)', origenes.join(',') === NOMBRES.map(n => esperados[n]).join(','), NOMBRES.map((n, k) => `${n}: ${origenes[k]}`).join(', '));

    r = await calcular({ ...base, destino: 'PlanaCartesiana', origenDestinoId: 1106, archivo: texto('p.csv', geo.slice(0, 2), ',') });
    d = Math.max(Math.abs(num(r.rows[0][1]) - G('bogota').plana_cartesiana.directa.este), Math.abs(num(r.rows[0][2]) - G('bogota').plana_cartesiana.directa.norte));
    cumple('→ Plana cartesiana (origen Bogotá 1106 elegido en pantalla)', r.rows.length === 1 && d <= 1e-6, `diferencia ${d.toExponential(2)} m; fila ${r.rows[0].join(' | ')}`);

    r = await calcular({ ...base, destino: 'PlanaCartesiana', archivo: texto('p.csv', geo.slice(0, 2), ',') });
    cumple('→ Plana cartesiana sin elegir origen: avisa en la fila en vez de calcular', r.rows[0].includes('ERROR'), r.rows[0].join(' | '));

    r = await calcular({ ...base, destino: 'ElipsoidalSexagesimal', archivo: texto('p.csv', geo, ',') });
    const aGrados = (s) => { const m = /^(\d+)°(\d+)'([\d.,]+)"([NSEW])$/.exec(String(s)); return m ? (Number(m[1]) + Number(m[2]) / 60 + parseNumero(m[3]) / 3600) * (/[SW]/.test(m[4]) ? -1 : 1) : NaN; };
    d = Math.max(...r.rows.map((x, k) => Math.max(Math.abs(aGrados(x[1]) - PUNTOS[NOMBRES[k]].phi), Math.abs(aGrados(x[2]) - PUNTOS[NOMBRES[k]].lambda))));
    cumple('→ Sexagesimal (se vuelve a leer y da los mismos grados)', sinError(r) && d <= 1e-9, `diferencia máxima ${d.toExponential(2)}°; ejemplo ${r.rows[0][1]} · ${r.rows[0][2]}`);
    dato(`formato sexagesimal del archivo: ${r.rows[4][1]} · ${r.rows[4][2]}. La pantalla individual escribe ${formato.formatoDMS ? formato.formatoDMS(Math.abs(PUNTOS.pasto.phi), 8, 'N') : '—'}.`);
  }

  // ═══ 2. Inversas: planas y geocéntricas → curvilíneas decimales ══════════
  titulo('Archivos de planas y geocéntricas → curvilíneas decimales; se compara con la inversa individual');
  {
    const casos = [
      ['Origen Nacional (ID, Este, Norte)', 'OrigenNacional', (n) => [n, G(n).origen_nacional.directa.este, G(n).origen_nacional.directa.norte], (n) => G(n).origen_nacional.inversa],
      ['UTM (ID, Este, Norte, Zona)', 'UTM', (n) => [n, G(n).utm.directa.este, G(n).utm.directa.norte, G(n).utm.zona], (n) => G(n).utm.inversa],
      ['Gauss-Krüger (ID, Este, Norte, Zona = origen Central)', 'GaussKruger', (n) => [n, G(n).gauss.Central.directa.este, G(n).gauss.Central.directa.norte, 'Central'], (n) => G(n).gauss.Central.inversa],
      ['Geocéntricas (ID, X, Y, Z)', 'Geocentrica', (n) => [n, G(n).geocentricas.directa.X, G(n).geocentricas.directa.Y, G(n).geocentricas.directa.Z], (n) => G(n).geocentricas.inversa],
      ['Plana cartesiana (ID, X, Y, Altura, Origen = id)', 'PlanaCartesiana', (n) => [n, G(n).plana_cartesiana.directa.este, G(n).plana_cartesiana.directa.norte, PUNTOS[n].h, G(n).plana_cartesiana.id_origen], (n) => G(n).plana_cartesiana.inversa],
    ];
    let peorResolucion = 0;
    for (const [nombre, tipo, fila, esperado] of casos) {
      const filas = [['ID', 'A', 'B', 'C', 'Origen']].concat(NOMBRES.map(n => fila(n).map(String)));
      const r = await calcular({ origen: tipo, destino: 'ElipsoidalDecimal', archivo: texto('p.txt', filas, '\t') });
      const d = Math.max(difMax(r, 1, NOMBRES.map(n => esperado(n).phi)), difMax(r, 2, NOMBRES.map(n => esperado(n).lambda)));
      peorResolucion = Math.max(peorResolucion, d);
      cumple(`${nombre}: latitud y longitud iguales a las del individual, con sus 12 decimales`, sinError(r) && d <= 1e-12, `diferencia máxima ${d.toExponential(2)}°; ejemplo ${r.rows[0].join(' | ')}`);
    }
    const decimalesLat = (String(((await calcular({ origen: 'Geocentrica', destino: 'ElipsoidalDecimal', archivo: texto('p.txt', [['ID', 'X', 'Y', 'Z'], ['bogota', String(G('bogota').geocentricas.directa.X), String(G('bogota').geocentricas.directa.Y), String(G('bogota').geocentricas.directa.Z)]], '\t') })).rows[0] || [])[1] || '').split(',')[1] || '').replace(/\D/g, ''); // solo cifras: en pantalla van de a tres
    cumple('la latitud y la longitud decimales del archivo se escriben con 12 decimales, como en el individual', decimalesLat.length === 12 && peorResolucion <= 1e-12,
      `decimales escritos: ${decimalesLat.length}; diferencia máxima frente al individual ${peorResolucion.toExponential(2)}° ≈ ${(peorResolucion * M_GRADO).toExponential(1)} m`);

    // Columnas por encabezado, como la 7.0.1: sus plantillas traen Norte antes que Este.
    const porEncabezado = [
      ['Origen Nacional', 'OrigenNacional', ['ID', 'Norte', 'Este'], (n) => [n, G(n).origen_nacional.directa.norte, G(n).origen_nacional.directa.este], (n) => G(n).origen_nacional.inversa],
      ['Gauss-Krüger', 'GaussKruger', ['ID', 'Norte', 'Este', 'Zona'], (n) => [n, G(n).gauss.Central.directa.norte, G(n).gauss.Central.directa.este, 'Central'], (n) => G(n).gauss.Central.inversa],
      ['Plana cartesiana', 'PlanaCartesiana', ['ID', 'Norte', 'Este', 'Altura', 'Origen'], (n) => [n, G(n).plana_cartesiana.directa.norte, G(n).plana_cartesiana.directa.este, PUNTOS[n].h, G(n).plana_cartesiana.id_origen], (n) => G(n).plana_cartesiana.inversa],
    ];
    for (const [nombre, tipo, cab, fila, esperado] of porEncabezado) {
      const r = await calcular({ origen: tipo, destino: 'ElipsoidalDecimal', archivo: texto('p.csv', [cab].concat(NOMBRES.map(n => fila(n).map(String))), ';') });
      const d = Math.max(difMax(r, 1, NOMBRES.map(n => esperado(n).phi)), difMax(r, 2, NOMBRES.map(n => esperado(n).lambda)));
      cumple(`${nombre} con columnas «${cab.join(', ')}» (plantilla de la 7.0.1): se leen por encabezado`, sinError(r) && d <= 1e-12, `diferencia máxima ${d.toExponential(2)}°`);
    }

    // Ida y vuelta por archivo: decimales → ON → decimales
    const ida = await calcular({ ...base, destino: 'OrigenNacional', archivo: texto('p.csv', geo, ';') });
    const vuelta = await calcular({ origen: 'OrigenNacional', destino: 'ElipsoidalSexagesimal', archivo: texto('p.csv', [['ID', 'Este', 'Norte']].concat(ida.rows.map(x => [x[0], x[1], x[2]])), ';') });
    cumple('el resultado de un archivo (con puntos de miles y coma decimal) se puede volver a cargar como entrada', sinError(vuelta) && /^4°35'/.test(String(vuelta.rows[0][1])),
      `entrada ${ida.rows[0][1]} ; ${ida.rows[0][2]} → ${vuelta.rows[0].slice(1, 3).join(' · ')}`);
  }

  // ═══ 3. Formatos de archivo ══════════════════════════════════════════════
  titulo('El mismo archivo en cada formato admitido debe dar el mismo resultado (curvilíneas decimales → Origen Nacional)');
  {
    const ref = await calcular({ ...base, destino: 'OrigenNacional', archivo: texto('p.csv', geo, ',') });
    const igual = (r) => JSON.stringify(r.rows) === JSON.stringify(ref.rows);
    const prueba = async (desc, archivo) => { const r = await calcular({ ...base, destino: 'OrigenNacional', archivo }); cumple(desc, igual(r), igual(r) ? '' : `primera fila: ${(r.rows[0] || []).join(' | ')}  ${r.avisos.join(' ')}`); };
    await prueba('CSV con punto y coma', texto('p.csv', geo, ';'));
    await prueba('TXT con tabuladores', texto('p.txt', geo, '\t'));
    await prueba('DAT / PRN con espacios', texto('p.dat', geo, ' '));
    await prueba('fin de línea LF (Linux/Mac)', texto('p.csv', geo, ',', { crlf: false }));
    await prueba('con marca BOM de UTF-8 al inicio', texto('p.csv', geo, ',', { bom: true }));
    await prueba('Excel .xlsx con números en celdas numéricas', xlsx([geo[0]].concat(NOMBRES.map(n => [n, PUNTOS[n].phi, PUNTOS[n].lambda, PUNTOS[n].h]))));
    await prueba('Excel .xlsx con números como texto', xlsx(geo));
    const coma = geo.map((f, k) => (k === 0 ? f : f.map((c, j) => (j === 0 ? c : c.replace('.', ',')))));
    await prueba('CSV con punto y coma y coma decimal (4,5981)', texto('p.csv', coma, ';'));
    await prueba('TXT con tabuladores y coma decimal', texto('p.txt', coma, '\t'));
    { const r = await calcular({ ...base, destino: 'OrigenNacional', archivo: texto('p.csv', coma, ',') });
      pendiente('CSV separado por comas y con coma decimal (ambiguo): da el resultado correcto o marca todas las filas como ERROR', igual(r) || r.rows.every(x => x.includes('ERROR')), r.rows.map(x => x[0] + ': ' + (x.includes('ERROR') ? 'ERROR' : x.slice(1, 3).join(' | '))).join('  ·  ')); }

    const sex = [['ID', 'Latitud', 'Longitud']].concat([['PT001', '4°35\'53.00"N', '74°04\'33.00"W']]);
    const dec = [['ID', 'Latitud', 'Longitud']].concat([['PT001', String(4 + 35 / 60 + 53 / 3600), String(-(74 + 4 / 60 + 33 / 3600))]]);
    const rs = await calcular({ origen: 'ElipsoidalSexagesimal', destino: 'OrigenNacional', archivo: texto('p.txt', sex, '\t') });
    const rd = await calcular({ ...base, destino: 'OrigenNacional', archivo: texto('p.txt', dec, '\t') });
    cumple('plantilla sexagesimal (4°35\'53.00"N) = su equivalente decimal', JSON.stringify(rs.rows) === JSON.stringify(rd.rows), `${rs.rows[0].join(' | ')}`);
    const rsc = await calcular({ origen: 'ElipsoidalSexagesimal', destino: 'OrigenNacional', archivo: texto('p.txt', [sex[0], ['PT001', '4°35\'53,00"N', '74°04\'33,00"W']], '\t') });
    cumple('sexagesimal con coma en los segundos (4°35\'53,00"N)', JSON.stringify(rsc.rows) === JSON.stringify(rd.rows), `${rsc.rows[0].join(' | ')}`);
    const rsn = await calcular({ origen: 'ElipsoidalSexagesimal', destino: 'OrigenNacional', archivo: texto('p.txt', [sex[0], ['PT001', 'N4°35\'53,00"', 'O74°04\'33,00"']], '\t') });
    cumple('sexagesimal con el formato de la planilla (N4°35\'53,00" · O74°04\'33,00")', JSON.stringify(rsn.rows) === JSON.stringify(rd.rows), `obtenido: ${rsn.rows[0].join(' | ')}   esperado: ${rd.rows[0].join(' | ')}`);
  }

  // ═══ 4. Entradas que el usuario puede traer de la propia aplicación ══════
  titulo('Entradas dudosas: ¿avisa o calcula mal en silencio?');
  {
    const g = G('bogota');
    const bien = await calcular({ origen: 'OrigenNacional', destino: 'ElipsoidalDecimal', archivo: texto('p.csv', [['ID', 'Este', 'Norte'], ['bogota', String(g.origen_nacional.directa.este), String(g.origen_nacional.directa.norte)]], ';') });
    const miles = await calcular({ origen: 'OrigenNacional', destino: 'ElipsoidalDecimal', archivo: texto('p.csv', [['ID', 'Este', 'Norte'], ['bogota', formato.formatoNumero(g.origen_nacional.directa.este, 6), formato.formatoNumero(g.origen_nacional.directa.norte, 6)]], ';') });
    cumple('planas con puntos de miles como las muestra la pantalla (4.880.680,624661) se leen bien o se rechazan',
      JSON.stringify(miles.rows) === JSON.stringify(bien.rows) || miles.rows[0].includes('ERROR'),
      `obtenido: ${miles.rows[0].join(' | ')}   correcto: ${bien.rows[0].join(' | ')}`);

    const sinH = await calcular({ ...base, destino: 'Geocentrica', archivo: texto('p.csv', geo.map(f => f.slice(0, 3)), ',') });
    const dh = Math.hypot(num(sinH.rows[0][1]) - g.geocentricas.directa.X, num(sinH.rows[0][2]) - g.geocentricas.directa.Y, num(sinH.rows[0][3]) - g.geocentricas.directa.Z);
    pendiente('curvilíneas → geocéntricas con la plantilla tal cual (ID, Latitud, Longitud, sin altura): avisa que falta la altura', sinH.avisos.length > 0 || sinH.rows[0].includes('ERROR'),
      `sin aviso: calcula con h = 0; para Bogotá (h = 2640 m) X,Y,Z quedan a ${dh.toFixed(3)} m del punto real`);

    const cruz = await calcular({ ...base, destino: 'OrigenNacional', archivo: texto('p.csv', [geo[0], ['bogota', String(PUNTOS.bogota.lambda), String(PUNTOS.bogota.phi), '2640']], ',') });
    pendiente('latitud y longitud intercambiadas pero dentro de rango (lat = −74,08): avisa', cruz.rows[0].includes('ERROR') || cruz.avisos.length > 0, `obtenido: ${cruz.rows[0].join(' | ')}`);
    const fuera = await calcular({ ...base, destino: 'OrigenNacional', archivo: texto('p.csv', [geo[0], ['x', '95', '-74', '0']], ',') });
    cumple('latitud imposible (95°): avisa', fuera.rows[0].includes('ERROR') || fuera.avisos.length > 0, `obtenido: ${fuera.rows[0].join(' | ')}`);
    const letras = await calcular({ ...base, destino: 'OrigenNacional', archivo: texto('p.csv', [geo[0], ['x', 'abc', '-74', '0']], ',') });
    cumple('texto donde va un número: la fila queda marcada como ERROR', letras.rows[0].includes('ERROR'), letras.rows[0].join(' | '));
    const sinCab = await calcular({ ...base, destino: 'OrigenNacional', archivo: texto('p.csv', geo.slice(1), ',') });
    pendiente('archivo sin fila de encabezado: no pierde el primer punto', sinCab.rows.length === NOMBRES.length, `puntos en el archivo: ${NOMBRES.length}; filas calculadas: ${sinCab.rows.length} (el primero, «${geo[1][0]}», se toma como encabezado)`);
    const utmSinZona = await calcular({ origen: 'UTM', destino: 'ElipsoidalDecimal', archivo: texto('p.csv', [['ID', 'Este', 'Norte', 'Zona'], ['bogota', String(g.utm.directa.este), String(g.utm.directa.norte), '']], ';') });
    cumple('UTM sin zona: la fila queda marcada como ERROR', utmSinZona.rows[0].includes('ERROR'), utmSinZona.rows[0].join(' | '));
    const utmSur = await calcular({ origen: 'UTM', destino: 'ElipsoidalDecimal', archivo: texto('p.csv', [['ID', 'Este', 'Norte', 'Zona'], ['sur', String(G('sur').utm.directa.este), String(G('sur').utm.directa.norte), '19S']], ';') });
    cumple('UTM hemisferio sur (zona 19S, Leticia)', Math.abs(num(utmSur.rows[0][1]) - PUNTOS.sur.phi) < 1e-6, utmSur.rows[0].join(' | '));
    const utm18 = await calcular({ origen: 'UTM', destino: 'ElipsoidalDecimal', archivo: texto('p.csv', [['ID', 'Este', 'Norte', 'Zona'], ['bogota', String(g.utm.directa.este), String(g.utm.directa.norte), '18']], ';') });
    cumple('UTM con zona «18» sin letra de hemisferio: se entiende como norte o avisa', utm18.rows[0].includes('ERROR') || Math.abs(num(utm18.rows[0][1]) - PUNTOS.bogota.phi) < 1e-6, utm18.rows[0].join(' | '));
    const gkMal = await calcular({ origen: 'GaussKruger', destino: 'ElipsoidalDecimal', archivo: texto('p.csv', [['ID', 'Este', 'Norte', 'Zona'], ['bogota', String(g.gauss.Central.directa.este), String(g.gauss.Central.directa.norte), 'central']], ';') });
    cumple('Gauss-Krüger con el origen en minúsculas («central»)', !gkMal.rows[0].includes('ERROR') && Math.abs(num(gkMal.rows[0][1]) - PUNTOS.bogota.phi) < 1e-6, gkMal.rows[0].join(' | '));
  }

  // ═══ 5. Transformación entre datum ═══════════════════════════════════════
  titulo('«Transformación»: sistema de referencia de origen distinto del de destino');
  {
    const r = await calcular({ ...base, refOrigen: 'BOGOTÁ', refDestino: 'MAGNA-SIRGAS', destino: 'ElipsoidalSexagesimal', archivo: texto('p.csv', geo.slice(0, 2), ',') });
    const mismo = await calcular({ ...base, destino: 'ElipsoidalSexagesimal', archivo: texto('p.csv', geo.slice(0, 2), ',') });
    pendiente('Bogotá → MAGNA-SIRGAS en curvilíneas: la latitud y la longitud cambian (hay transformación de datum)', JSON.stringify(r.rows) !== JSON.stringify(mismo.rows),
      `obtenido ${r.rows[0].slice(1, 3).join(' · ')}: idéntico a la entrada. No se aplica ninguna transformación; solo se cambia el elipsoide con el que se proyecta.`);
    const on = await calcular({ ...base, refOrigen: 'BOGOTÁ', refDestino: 'MAGNA-SIRGAS', destino: 'OrigenNacional', archivo: texto('p.csv', geo.slice(0, 2), ',') });
    const onM = await calcular({ ...base, destino: 'OrigenNacional', archivo: texto('p.csv', geo.slice(0, 2), ',') });
    dato(`Bogotá → MAGNA-SIRGAS, destino Origen Nacional: ${on.rows[0].slice(1, 3).join(' | ')}; MAGNA → MAGNA: ${onM.rows[0].slice(1, 3).join(' | ')} (${JSON.stringify(on.rows) === JSON.stringify(onM.rows) ? 'idénticos' : 'distintos'}).`);
  }

  // ═══ 6. Volumen ══════════════════════════════════════════════════════════
  titulo('Volumen');
  {
    let s = 99;
    const azar = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
    const filas = [['ID', 'Latitud', 'Longitud', 'Altura']];
    for (let k = 0; k < 10000; k++) filas.push(['P' + k, (0.5 + 10.5 * azar()).toFixed(8), (-77.5 + 9 * azar()).toFixed(8), (3000 * azar()).toFixed(3)]);
    const t0 = Date.now();
    const r = await calcular({ ...base, destino: 'OrigenNacional', archivo: texto('p.csv', filas, ';') });
    const ms = Date.now() - t0;
    cumple('10 000 puntos de curvilíneas a Origen Nacional: todas las filas calculadas', r.rows.length === 10000 && !r.rows.some(x => x.includes('ERROR')), `${ms} ms en total (${(ms / 10).toFixed(0)} µs por punto, solo cálculo)`);
  }

  restaurarConsola();
  console.log(`Conversión por archivo — ${VISTA}\n`);
  console.log(informe.join('\n'));
  console.log(`\n${total - fallos} de ${total} casos cumplen` + (fallos ? `; ${fallos} FALLAN.` : '.') + (pendientes ? ` ${pendientes} pendientes de decisión (no cuentan como fallo).` : ''));
  process.exit(fallos ? 1 : 0);
})().catch((e) => {
  restaurarConsola();
  console.log(informe.join('\n'));
  console.error('\nERROR al ejecutar la prueba:', e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n') : e);
  process.exit(2);
});
