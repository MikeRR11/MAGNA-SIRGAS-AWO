#!/usr/bin/env node
'use strict';
// Formato de la copia a la planilla de Excel (src/js/planilla.js de la rama de mejoras).
//
//   node tests/planilla.test.js --src "<ruta a otra copia>\src"
//
// Carga planilla.js en un contexto vm con un document falso que tiene los ids
// pl-* y los campos de resultado de la página, e inyecta EN MEMORIA una
// exportación dentro del IIFE para alcanzar celda(), fila(), config(), etc.
// No modifica ningún archivo de la app.
//
// Casos tomados de la planilla real de Michael (La Ceja, Antioquia).
// Configuración de planilla.js (leída en el código):
//   geo: 'planilla' | 'gms' | 'decimal'   seg: '8' (por defecto) | '5'   dec: 'completo' (por defecto) | '3'
// Salida: 0 = todo cumple; 1 = algún caso falla; 2 = error de carga.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Module = require('module');

const args = process.argv.slice(2);
const i = args.indexOf('--src');
const SRC = path.resolve(i >= 0 ? args[i + 1] : path.join(__dirname, '..', 'src'));
const ARCHIVO = path.join(SRC, 'js', 'planilla.js');

function elemento(id) {
  return {
    id, value: '', textContent: '', innerHTML: '', hidden: false, dataset: {}, className: '', hijos: [], oyentes: {},
    addEventListener(ev, fn) { (this.oyentes[ev] = this.oyentes[ev] || []).push(fn); },
    appendChild(h) { this.hijos.push(h); return h; },
    querySelector() { return elemento(id + '>hijo'); },
    querySelectorAll() { return []; },
    focus() {}, closest() { return null; },
  };
}

// Crea una «página» con planilla.js cargado. campos: { idDeCampo: texto en pantalla }.
function pagina(nombre, campos = {}) {
  const els = {};
  for (const [id, v] of Object.entries(campos)) { els[id] = elemento(id); els[id].value = v; }
  const almacenar = (datos) => ({
    getItem: (k) => (k in datos ? datos[k] : null), setItem: (k, v) => { datos[k] = String(v); }, removeItem: (k) => { delete datos[k]; },
  });
  const oyentesDoc = {};
  const ctx = {
    console: { log() {}, error() {}, warn() {} },
    setTimeout: (fn) => fn(),
    location: { pathname: `/app/src/view/${nombre}.ejs` },
    localStorage: almacenar({}), sessionStorage: almacenar({}),
    document: {
      // Los controles de la planilla (pl-*) existen siempre; los campos de resultado, solo si la página los tiene.
      getElementById: (id) => els[id] || (/^pl-/.test(id) ? (els[id] = elemento(id)) : null),
      createElement: (t) => elemento('<' + t + '>'),
      querySelectorAll: () => [],
      addEventListener(ev, fn) { (oyentesDoc[ev] = oyentesDoc[ev] || []).push(fn); },
    },
    copiarParaExcel: () => Promise.resolve(),
    confirm: () => true,
  };
  ctx.window = ctx;
  ctx.require = Module.createRequire(path.join(SRC, 'view', 'index.ejs'));
  const codigo = fs.readFileSync(ARCHIVO, 'utf8');
  const fin = codigo.lastIndexOf('})();');
  if (fin < 0) throw new Error('planilla.js ya no termina en un IIFE «})();»: revise el arnés');
  const exportar = ';window.__pl = {' + ['celda', 'fila', 'titulos', 'config', 'activas', 'puntoActual', 'COLUMNAS', 'PLANTILLAS', 'CAMPOS', 'desdePlantilla', 'puntos']
    .map(n => `${n}: (typeof ${n} !== 'undefined' ? ${n} : undefined)`).join(', ') + '};\n';
  vm.runInContext(codigo.slice(0, fin) + exportar + codigo.slice(fin), vm.createContext(ctx), { filename: ARCHIVO });
  if (!ctx.__pl || typeof ctx.__pl.celda !== 'function') throw new Error('No se pudo exponer celda() de planilla.js');
  return { pl: ctx.__pl, els, ctx, evento: (ev) => (oyentesDoc[ev] || []).forEach(f => f({})) };
}

// El nombre del punto se escribe en la tabla de la sesión: se simula un punto ya calculado con ese nombre.
function nombrarPunto(pg, pagina, lat, lon, nombre) {
  pg.ctx.sessionStorage.setItem('msPuntos:' + pagina, JSON.stringify([{ nombre, lat, lon }]));
}

let fallos = 0, total = 0;
const informe = [];
function espera(desc, obtenido, esperado) {
  total++;
  const ok = obtenido === esperado;
  if (!ok) fallos++;
  informe.push(`${ok ? '✓' : '✗'} ${desc}` + (ok ? `  →  ${JSON.stringify(obtenido)}` : `\n      esperado: ${JSON.stringify(esperado)}\n      obtenido: ${JSON.stringify(obtenido)}`));
}
function cumple(desc, cond, detalle) {
  total++;
  if (!cond) fallos++;
  informe.push(`${cond ? '✓' : '✗'} ${desc}` + (detalle ? `  →  ${detalle}` : ''));
}
const dato = (texto) => informe.push('  dato: ' + texto);

try {
  const { pl } = pagina('conver_trans');
  const col = (id) => pl.COLUMNAS.find(c => c.id === id);
  // Por defecto, los casos de la planilla de Michael: segundos a 5 decimales, metros a 3.
  const celda = (id, valor, o = {}) => pl.celda({ [id]: valor }, col(id), { geo: o.geo || 'planilla', seg: o.seg || '5', dec: o.dec || '3' });
  const formato = require(path.join(SRC, 'class', 'formato.js'));
  formato.fijarSeparadorDecimalCopia(',');

  informe.push('── Geográficas «planilla», segundos a 5 decimales (hemisferio delante, O = oeste)');
  espera('lat 6.12139', celda('lat', '6.12139'), 'N6°07\'17,00400"');
  espera('lon -75.54095', celda('lon', '-75.54095'), 'O75°32\'27,42000"');
  espera('lat como la escribe Conversión (6,121390000000)', celda('lat', '6,121390000000'), 'N6°07\'17,00400"');
  espera('lon como la escribe Conversión (-75,540950000000)', celda('lon', '-75,540950000000'), 'O75°32\'27,42000"');
  espera('lat sur', celda('lat', '-4,215300000000'), 'S4°12\'55,08000"');
  espera('lon este', celda('lon', '12,500000000000'), 'E12°30\'00,00000"');
  espera('segundos de una cifra llevan cero delante', celda('lat', '4,501111111111'), 'N4°30\'04,00000"');
  espera('acarreo de segundos: 6°00\'59,9999976" → 6°01\'00"', celda('lat', '6,016666666000'), 'N6°01\'00,00000"');
  espera('acarreo de minutos: 75°59\'59,99999964" → 76°00\'00"', celda('lon', '-75,999999999900'), 'O76°00\'00,00000"');
  espera('minuto exacto 75,55 (0,55·60 no es exacto en binario)', celda('lon', '-75,550000000000'), 'O75°33\'00,00000"');
  espera('latitud 0', celda('lat', '0,000000000000'), 'N0°00\'00,00000"');

  informe.push('── Geográficas «planilla», segundos completos (8 decimales, opción por defecto)');
  espera('lat (sin campo sexagesimal: se rehace desde los grados)', celda('lat', '6,121390000000', { seg: '8' }), 'N6°07\'17,00400000"');
  espera('lon (sin campo sexagesimal)', celda('lon', '-75,540950000000', { seg: '8' }), 'O75°32\'27,42000000"');
  // Con segundos completos se copia el texto exacto del campo sexagesimal de la pantalla; solo se mueve el hemisferio.
  const c8 = (geo) => ({ geo, seg: '8', dec: 'completo' });
  const pDms = { lat: '6,121390000000', latdms: '6°07\'17,00399999"N', lon: '-75,540950000000', londms: '75°32\'27,42000001"W' };
  espera('lat: usa el texto exacto del campo sexagesimal', pl.celda(pDms, col('lat'), c8('planilla')), 'N6°07\'17,00399999"');
  espera('lon: usa el texto exacto y cambia W por O delante', pl.celda(pDms, col('lon'), c8('planilla')), 'O75°32\'27,42000001"');
  espera('gms lat con texto exacto', pl.celda(pDms, col('lat'), c8('gms')), '6°07\'17,00399999"N');
  espera('gms lon con texto exacto (W)', pl.celda(pDms, col('lon'), c8('gms')), '75°32\'27,42000001"W');
  espera('con segundos a 5 no usa el texto exacto: rehace con 5 decimales', pl.celda(pDms, col('lat'), { geo: 'planilla', seg: '5', dec: '3' }), 'N6°07\'17,00400"');
  espera('lat sur con texto exacto', pl.celda({ lat: '-4,215300000000', latdms: '4°12\'55,08000000"S' }, col('lat'), c8('planilla')), 'S4°12\'55,08000000"');
  espera('lon este con texto exacto', pl.celda({ lon: '12,500000000000', londms: '12°30\'00,00000000"E' }, col('lon'), c8('planilla')), 'E12°30\'00,00000000"');
  espera('campo sexagesimal con otro formato: vuelve a rehacer desde los grados', pl.celda({ lat: '6,121390000000', latdms: '6° 7\' 17.004" N' }, col('lat'), c8('planilla')), 'N6°07\'17,00400000"');

  informe.push('── Planilla con punto decimal (selector «Decimal al copiar» en Punto): tabla y copia');
  formato.fijarSeparadorDecimalCopia('.');
  const FINO = ' ';
  espera('metros: valor de pantalla con punto → punto y sin miles', pl.celda({ n: '838' + FINO + '050.391952' }, col('n'), { geo: 'planilla', seg: '8', dec: 'completo' }), '838050.391952');
  espera('metros: valor de pantalla con coma → punto', pl.celda({ n: '838.050,391952' }, col('n'), { geo: 'planilla', seg: '8', dec: 'completo' }), '838050.391952');
  espera('decimal lat con punto', celda('lat', '6.121064421051', { geo: 'decimal' }), '6.121064421051');
  espera('gms con texto exacto de pantalla con punto', pl.celda({ lat: '6.121390000000', latdms: '6°07\'17.00399999"N' }, col('lat'), c8('planilla')), 'N6°07\'17.00399999"');
  espera('segundos a 5 desde texto con punto', pl.celda({ lat: '6.121390000000', latdms: '6°07\'17.00399999"N' }, col('lat'), { geo: 'planilla', seg: '5', dec: '3' }), 'N6°07\'17.00400"');
  formato.fijarSeparadorDecimalCopia(',');

  informe.push('── Geográficas «gms» y «decimal»');
  espera('gms lat', celda('lat', '6.12139', { geo: 'gms' }), '6°07\'17,00400"N');
  espera('gms lon (W)', celda('lon', '-75.54095', { geo: 'gms' }), '75°32\'27,42000"W');
  espera('decimal lat: 10 decimales con coma (campo de Cambio de época, 10 decimales)', celda('lat', '6,1213900000', { geo: 'decimal' }), '6,1213900000');
  espera('decimal lon: 10 decimales con coma (campo de Cambio de época)', celda('lon', '-75,5409500000', { geo: 'decimal' }), '-75,5409500000');
  espera('decimal lat: valor completo del campo de Conversión (12 decimales)', celda('lat', '6,121390000000', { geo: 'decimal' }), '6,121390000000');
  espera('decimal lon: valor completo del campo de Conversión (12 decimales)', celda('lon', '-75,540950000000', { geo: 'decimal' }), '-75,540950000000');

  informe.push('── Metros a 3 decimales');
  espera('1168882.2794', celda('gkn', '1168882.2794'), '1168882,279');
  espera('de pantalla con puntos de miles', celda('gkn', '1.168.882,279400'), '1168882,279');
  espera('negativo de pantalla', celda('y', '-6.143.608,654650'), '-6143608,655');
  espera('altura 2.640,000000', celda('h', '2.640,000000'), '2640,000');
  espera('altura menor que mil', celda('h', '80,000000'), '80,000');
  espera('cero negativo no deja signo', celda('h', '-0,000100'), '0,000');
  espera('con la palabra «metros»', celda('gkn', '1.168.882,279400 metros'), '1168882,279');

  informe.push('── Metros completos (6 decimales, opción por defecto)');
  espera('de pantalla con puntos de miles', celda('gkn', '1.168.882,279400', { dec: 'completo' }), '1168882,279400');
  espera('negativo de pantalla', celda('y', '-6.143.608,654650', { dec: 'completo' }), '-6143608,654650');
  espera('altura 2.640,000000', celda('h', '2.640,000000', { dec: 'completo' }), '2640,000000');
  espera('ondulación N o ζ', celda('n', '24,3417', { dec: 'completo' }), '24,3417');
  // «Completo» copia el texto del campo y solo quita los puntos de miles. Un valor que no venga en
  // formato de pantalla pasa tal cual (hoy no ocurre: todos los campos los escribe formatoNumero).
  dato(`metros completos con valores que no son de pantalla: 1168882.2794 → ${celda('gkn', '1168882.2794', { dec: 'completo' })}; ` +
    `«1.168.882,279400 metros» → ${celda('gkn', '1.168.882,279400 metros', { dec: 'completo' })}`);

  // Ninguna celda de metros puede llevar punto de miles, espacio ni unidades (valores de pantalla).
  const muestras = ['1.168.882,279400', '-6.143.608,654650', '2.640,000000', '80,000000', '4.880.680,624661', '-0,000100', '999,999999', '1.000,000000'];
  const malas = [];
  for (const dec of ['3', 'completo']) for (const v of muestras) for (const id of ['gkn', 'gke', 'h', 'hort', 'x', 'y', 'z', 'onn', 'one', 'utmn', 'utme']) {
    const s = celda(id, v, { dec });
    if (!/^-?\d+,\d+$/.test(s) || s.split(',')[1].length !== (dec === '3' ? 3 : 6)) malas.push(`${id} ${dec} ${v} → ${s}`);
  }
  cumple('metros de pantalla: solo dígitos, signo y una coma (176 combinaciones)', malas.length === 0, malas.slice(0, 4).join(' | '));

  // En pantalla los decimales largos van de a tres con espacio fino («1.168.882,279 400»):
  // la celda copiada no cambia (todos los decimales, sin espacios), con los dos separadores.
  for (const sep of [',', '.']) {
    formato.fijarSeparadorDecimalCopia(sep);
    const malasG = [];
    for (const v of [1168882.2794, -6143608.65465, 2640, 80, 4880680.624661, 999.999999]) {
      const pant = formato.formatoNumero(v, 6);
      const esperado = formato.formatoCopia(v, 6).replace(',', sep);
      const s = celda('gkn', pant, { dec: 'completo' });
      if (s !== esperado) malasG.push(`${pant} → ${s}`);
      if (celda('gkn', pant, { dec: '3' }) !== formato.formatoCopia(v, 3).replace(',', sep)) malasG.push(`3 dec ${pant}`);
    }
    const lat = formato.formatoNumero(6.12139, 12);
    const sLat = celda('lat', lat, { geo: 'decimal' });
    if (sLat !== '6' + sep + '121390000000') malasG.push(`${lat} → ${sLat}`);
    cumple(`decimales agrupados en pantalla (separador «${sep}»): la celda copiada es completa y sin espacios`, malasG.length === 0, malasG.slice(0, 3).join(' | '));
  }
  formato.fijarSeparadorDecimalCopia(',');

  // Redondeo a 3 decimales de un valor que en pantalla termina en …500.
  let s = 7, abajo = 0, ejemplo = '';
  const azar = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let k = 0; k < 2000; k++) {
    const entero = Math.floor(azar() * 5e6), mil = Math.floor(azar() * 1000);
    const texto = `${entero},${String(mil).padStart(3, '0')}500`;
    const sube = `${mil === 999 ? entero + 1 : entero},${String((mil + 1) % 1000).padStart(3, '0')}`;
    const o = celda('gkn', texto);
    if (o !== sube) { abajo++; if (!ejemplo) ejemplo = `${texto} → ${o}`; }
  }
  dato(`metros a 3 decimales: de 2000 valores de pantalla terminados en …500, ${abajo} bajan en vez de subir` + (ejemplo ? ` (p. ej. ${ejemplo})` : ''));

  // Lo copiado con segundos completos debe ser idéntico al sexagesimal que muestra la pantalla.
  for (const [decCampo, pag] of [[12, 'Conversión'], [10, 'Cambio de época']]) {
    let dif8 = 0, dif5 = 0, ej = '', ej5 = '';
    for (let k = 0; k < 5000; k++) {
      const x = -4 + 17 * azar();
      const hemi = x >= 0 ? 'N' : 'S';
      const pantalla8 = formato.formatoDMS(Math.abs(x), 8, hemi); // lo que la app escribe en el campo «…-dms»
      const p = { lat: formato.formatoNumero(x, decCampo), latdms: pantalla8 };
      const copia8 = pl.celda(p, col('lat'), { geo: 'gms', seg: '8', dec: 'completo' });
      if (copia8 !== pantalla8) { dif8++; if (!ej) ej = `pantalla ${pantalla8}, copia ${copia8}`; }
      const copia5 = pl.celda(p, col('lat'), { geo: 'gms', seg: '5', dec: 'completo' });
      const real5 = formato.formatoDMS(Math.abs(x), 5, hemi);
      if (copia5 !== real5) { dif5++; if (!ej5) ej5 = `desde el valor completo ${real5}, copia ${copia5}`; }
    }
    cumple(`${pag}: con segundos completos, lo copiado es idéntico al sexagesimal de la pantalla (5000 latitudes al azar)`, dif8 === 0, dif8 ? `${dif8} difieren; p. ej. ${ej}` : '');
    dato(`${pag} (campo de grados con ${decCampo} decimales): con segundos a 5 decimales, ${dif5} de 5000 difieren en el último dígito de redondear el valor completo` + (ej5 ? ` (p. ej. ${ej5})` : ''));
  }

  informe.push('── Texto');
  espera('nombre con tabulador y salto de línea no rompe la fila', pl.celda({ nombre: 'GPS\t1\r\nB' }, col('nombre'), { geo: 'planilla', seg: '5', dec: '3' }), 'GPS 1 B');
  espera('zona UTM se copia tal cual', celda('utmz', '18N'), '18N');
  espera('origen GK se copia tal cual', celda('gko', 'Central'), 'Central');
  espera('campo vacío → celda vacía', celda('gkn', ''), '');

  const camposCT = {
    'ct-todos-lat': '6,121390000000', 'ct-todos-lon': '-75,540950000000', 'ct-todos-lat-dms': '6°07\'17,00400000"N', 'ct-todos-lon-dms': '75°32\'27,42000000"W', 'ct-todos-h': '2.196,372000',
    'ct-geoide-n': '24,3417', 'ct-geoide-h': '2.172,030300', 'ct-todos-gk-n': '1.168.882,279400', 'ct-todos-gk-e': '838.066,495100',
    'ct-todos-gk-o': 'Central', 'ct-todos-on-n': '2.235.066,512300', 'ct-todos-on-e': '4.718.878,201900',
    'ct-todos-utm-n': '676.688,123400', 'ct-todos-utm-e': '440.157,567800', 'ct-todos-utm-z': '18N',
    'ct-todos-x': '1.583.951,123456', 'ct-todos-y': '-6.143.608,654650', 'ct-todos-z': '675.790,987654',
    'ct-pc-n': '1.168.883,376892', 'ct-pc-e': '838.014,560555', 'ct-pc-o': 'ANTIOQUIA - MEDELLÍN · N0 1.180.809,750 · E0 835.376,440 · PP 1.600 m · id 1468',
  };
  informe.push('── Fila completa en Conversión (lee los campos de pantalla; plantilla Gauss-Krüger)');
  {
    const pg = pagina('conver_trans', camposCT);
    nombrarPunto(pg, 'conver_trans', camposCT['ct-todos-lat'], camposCT['ct-todos-lon'], 'GPS 1');
    espera('window.planillaFila() con la configuración por defecto (valores completos)', pg.ctx.planillaFila(),
      ['GPS 1', 'N6°07\'17,00400000"', 'O75°32\'27,42000000"', '1168882,279400', '838066,495100', '2196,372000', '2172,030300', '1583951,123456', '-6143608,654650', '675790,987654'].join('\t'));
    const c = pg.pl.config(); c.seg = '5'; c.dec = '3';
    espera('misma fila, segundos a 5 y metros a 3 decimales', pg.pl.fila(pg.pl.puntoActual(), c),
      ['GPS 1', 'N6°07\'17,00400"', 'O75°32\'27,42000"', '1168882,279', '838066,495', '2196,372', '2172,030', '1583951,123', '-6143608,655', '675790,988'].join('\t'));
    const m = pg.pl.config(); m.columnas = pg.pl.desdePlantilla('ctm12');
    espera('plantilla CTM-12', pg.pl.fila(pg.pl.puntoActual(), m), ['GPS 1', '2235066,512300', '4718878,201900', '2172,030300'].join('\t'));
    const t = pg.pl.config(); t.columnas = pg.pl.desdePlantilla('todo');
    const f = pg.pl.fila(pg.pl.puntoActual(), t);
    const sinOrigen = f.split('\t').slice(0, -1).join('\t'); // el origen es texto: lleva sus puntos de miles
    cumple('plantilla «Todas»: 20 columnas y ninguna celda numérica con punto de miles', f.split('\t').length === 20 && !/\d\.\d{3}[.,]/.test(sinOrigen), f.replace(/\t/g, ' | '));
    espera('plana cartesiana y su origen al final de «Todas»', f.split('\t').slice(-3).join('\t'), ['1168883,376892', '838014,560555', 'ANTIOQUIA - MEDELLÍN · N0 1.180.809,750 · E0 835.376,440 · PP 1.600 m · id 1468'].join('\t'));
    cumple('títulos y fila tienen el mismo número de columnas', pg.pl.titulos(t).split('\t').length === f.split('\t').length);
  }

  informe.push('── Columna sin campo en la página (Cambio de época, vel_in: no hay ALT)');
  {
    const pg = pagina('vel_in', {
      'resultado-lat': '6,1213900000', 'resultado-lon': '-75,5409500000', 'resultado-lat-dms': '6°07\'17,00400012"N', 'resultado-lon-dms': '75°32\'27,41999988"W', 'resultado-h': '2.196,372000',
      'resultado-gk-norte': '1.168.882,279400', 'resultado-gk-este': '838.066,495100', 'resultado-gk-origen': 'Central',
      'resultado-x': '1.583.951,123456', 'resultado-y': '-6.143.608,654650', 'resultado-z': '675.790,987654',
    });
    nombrarPunto(pg, 'vel_in', '6,1213900000', '-75,5409500000', 'GPS 1');
    const f = pg.ctx.planillaFila();
    const partes = f.split('\t');
    espera('la fila conserva las 10 columnas de la plantilla GK', partes.length, 10);
    espera('la celda ALT (hort) queda vacía', partes[6], '');
    espera('fila completa (geográficas = texto exacto del campo sexagesimal)', f, ['GPS 1', 'N6°07\'17,00400012"', 'O75°32\'27,41999988"', '1168882,279400', '838066,495100', '2196,372000', '', '1583951,123456', '-6143608,654650', '675790,987654'].join('\t'));
    espera('sin ningún cálculo: 9 tabuladores y celdas vacías', pagina('vel_in', {}).ctx.planillaFila(), '\t'.repeat(9));
  }

  informe.push('── Puntos de la sesión');
  {
    const pg = pagina('conver_trans', { 'ct-todos-lat': '6,121390000000', 'ct-todos-lon': '-75,540950000000' });
    pg.evento('ms:punto-calculado');
    pg.evento('ms:punto-calculado');
    espera('el mismo punto calculado dos veces se guarda una sola vez', pg.pl.puntos().length, 1);
    pg.els['ct-todos-lat'].value = '6,121400000000';
    pg.evento('ms:punto-calculado');
    espera('un punto distinto se agrega', pg.pl.puntos().length, 2);
    // Nombre escrito en la tabla: se guarda y entra en la fila copiada.
    const inp = { dataset: { nombre: '1' }, value: ' P2 ' };
    (pg.els['pl-puntos-tabla'].oyentes.input || []).forEach(f => f({ target: { closest: () => inp } }));
    espera('el nombre escrito en la tabla se guarda', pg.pl.puntos()[1].nombre, 'P2');
    espera('la fila copiada empieza con el nombre', pg.pl.fila(pg.pl.puntos()[1], pg.pl.config()).split('	')[0], 'P2');
    espera('el punto actual hereda el nombre de la lista', pg.pl.puntoActual().nombre, 'P2');
    espera('sin nombre, la celda va vacía y no corre las columnas', pg.pl.fila(pg.pl.puntos()[0], pg.pl.config()).split('	')[0], '');
  }
} catch (e) {
  console.log(informe.join('\n'));
  console.error('\nERROR al cargar o ejecutar planilla.js:', e && e.stack ? e.stack.split('\n').slice(0, 5).join('\n') : e);
  process.exit(2);
}

console.log(`Formato de planilla — ${ARCHIVO}\n`);
console.log(informe.join('\n'));
console.log(`\n${total - fallos} de ${total} casos cumplen` + (fallos ? `; ${fallos} FALLAN.` : '.'));
process.exit(fallos ? 1 : 0);
