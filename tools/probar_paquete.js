#!/usr/bin/env node
'use strict';
// Prueba de humo del paquete: abre MagnaSirgasAWO.exe, recorre todas las
// pantallas y recoge errores de JavaScript y recursos locales que no cargan.
//
//   node tools/probar_paquete.js --exe <ruta a MagnaSirgasAWO.exe> [--puerto 9333] [--espera 2500]
//
// Usa un perfil de usuario temporal (--user-data-dir), así no toca los datos de
// la app instalada ni choca con otra instancia abierta. Cierra la app al terminar.
// No pulsa botones ni calcula: solo comprueba que cada pantalla carga limpia.
// Requiere Node 22 o superior (WebSocket y fetch incluidos).
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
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
const opcion = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const EXE = path.resolve(opcion('--exe', ''));
const PUERTO = Number(opcion('--puerto', '9333'));
const ESPERA = Number(opcion('--espera', '2500'));
if (!fs.existsSync(EXE) || !fs.statSync(EXE).isFile()) { console.error('Indique --exe con la ruta a MagnaSirgasAWO.exe'); process.exit(2); }

const VISTAS = ['index', 'conver_trans', 'conver_trans_masivo', 'ondulacion', 'ondulacion_archivo', 'nivelacion_gps', 'nivelacion_perfil',
  'calc_inver_direct', 'velocidades', 'velocidades_masivo', 'vel_in', 'cambio_epoca_masivo', 'IND_ITRF', 'ITRF', 'origenes_cartesianos'];
const dormir = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'magnapro7-prueba-'));
  // Puerto 0: Chromium elige uno libre y lo anota en el perfil. Así nunca se conecta por error
  // al depurador de otra instancia que ya esté abierta (p. ej. la app en desarrollo).
  const app = spawn(EXE, [`--user-data-dir=${perfil}`, '--remote-debugging-port=0'], { stdio: 'ignore' });
  const raizPaquete = path.dirname(EXE).split(path.sep).join('/').toLowerCase();
  let salio = null;
  app.on('exit', (c) => { salio = c; });
  const cerrar = () => { try { app.kill(); } catch (_) {} };

  try {
    // Espera a la ventana principal (después de la pantalla de inicio)
    let pagina = null;
    for (let k = 0; k < 90 && !pagina; k++) {
      await dormir(1000);
      if (salio !== null) throw new Error(`La app se cerró sola al arrancar (código ${salio}).`);
      try {
        const puerto = Number(fs.readFileSync(path.join(perfil, 'DevToolsActivePort'), 'utf8').split('\n')[0]);
        const lista = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json();
        // Solo vale una página que pertenezca a ESTE paquete
        pagina = lista.find(t => t.type === 'page' && /\/view\/[^/]+\.ejs/.test(t.url) && decodeURI(t.url).toLowerCase().includes(raizPaquete.replace(/^[a-z]:/, '')));
      } catch (_) { /* aún no escucha */ }
    }
    if (!pagina) throw new Error('No apareció la ventana principal en 90 s.');
    console.log(`Ventana principal: ${decodeURI(pagina.url).slice(-60)}`);
    const base = pagina.url.replace(/[^/]+\.ejs.*$/, '');

    const ws = new WebSocket(pagina.webSocketDebuggerUrl);
    await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('No se pudo conectar al depurador.')); });
    let id = 0;
    const pendientes = new Map();
    let eventos = [];
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pendientes.has(d.id)) { pendientes.get(d.id)(d); pendientes.delete(d.id); return; }
      if (d.method) eventos.push(d);
    };
    const enviar = (method, params = {}) => new Promise((ok) => { const n = ++id; pendientes.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
    await enviar('Runtime.enable'); await enviar('Log.enable'); await enviar('Network.enable'); await enviar('Page.enable');

    // Con --ancho y --alto se fija el tamaño de la página (p. ej. 683×768, media pantalla de 1366)
    // y se mide en cada pantalla si algo se sale por la derecha o queda bajo el menú.
    const ANCHO = Number(opcion('--ancho', '0')), ALTO = Number(opcion('--alto', '768'));
    if (ANCHO) {
      await enviar('Emulation.setDeviceMetricsOverride', { width: ANCHO, height: ALTO, deviceScaleFactor: 0, mobile: false });
      console.log(`Tamaño de página fijado en ${ANCHO}×${ALTO}`);
    }
    const MEDIR = `(() => {
      const W = window.innerWidth, de = document.documentElement;
      const menu = document.querySelector('#ms-menu') || document.querySelector('#sidebar-wrapper');
      const mr = menu ? menu.getBoundingClientRect() : null;
      const visible = (el) => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && el.offsetWidth > 0 && el.offsetHeight > 0; };
      // Un elemento ancho dentro de un contenedor con desplazamiento propio (tablas) no cuenta como desbordado.
      const recortado = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll|hidden/.test(s.overflowX) && p.getBoundingClientRect().right <= W + 1) return true; } return false; };
      const nombre = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/)[0] : '');
      const fuera = [], tapados = [];
      for (const el of document.querySelectorAll('input, select, button, textarea, table, label, h1, h2, h3, a.btn')) {
        if (!visible(el) || (menu && menu.contains(el))) continue;
        const r = el.getBoundingClientRect();
        if (r.right > W + 1 && r.left < W && !recortado(el)) fuera.push(nombre(el) + ' (+' + Math.round(r.right - W) + ' px)');
        if (mr && mr.width > 0 && r.left < mr.right - 2 && r.right > mr.left + 2 && r.top < mr.bottom - 2 && r.bottom > mr.top + 2) tapados.push(nombre(el));
      }
      return JSON.stringify({ W, anchoDocumento: de.scrollWidth, menu: mr ? Math.round(mr.width) : null, nFuera: fuera.length, fuera: fuera.slice(0, 4), nTapados: tapados.length, tapados: tapados.slice(0, 4) });
    })()`;
    let conDesborde = 0;

    let conProblemas = 0;
    for (const v of VISTAS) {
      eventos = [];
      await enviar('Page.navigate', { url: `${base}${v}.ejs` });
      await dormir(ESPERA);
      const urlDe = {};
      for (const e of eventos) if (e.method === 'Network.requestWillBeSent') urlDe[e.params.requestId] = e.params.request.url;
      const problemas = [];
      for (const e of eventos) {
        if (e.method === 'Runtime.exceptionThrown') {
          const x = e.params.exceptionDetails;
          problemas.push(`excepción: ${(x.exception && x.exception.description || x.text || '').split('\n')[0]}  (${path.posix.basename(x.url || '')}:${x.lineNumber + 1})`);
        }
        if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') {
          problemas.push('console.error: ' + e.params.args.map(a => a.value || a.description || '').join(' ').slice(0, 160));
        }
        if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') problemas.push(`registro: ${e.params.entry.text.slice(0, 120)}  ${decodeURI(e.params.entry.url || '').slice(-70)}`);
        if (e.method === 'Network.loadingFailed' && !e.params.canceled) {
          const u = urlDe[e.params.requestId] || '';
          // Lo que se pide a internet (teselas del mapa) no cuenta: la prueba es de los recursos del paquete.
          if (/^file:|^app:/.test(u) || u === '') problemas.push(`no carga: ${decodeURI(u).slice(-80)} (${e.params.errorText})`);
        }
      }
      const externos = [...new Set(Object.values(urlDe).filter(u => /^https?:/.test(u)).map(u => new URL(u).host))];
      const titulo = (await enviar('Runtime.evaluate', { expression: 'document.title + " | " + document.querySelectorAll("script").length + " scripts"' })).result.result.value;
      const unicos = [...new Set(problemas)];
      if (unicos.length) conProblemas++;
      console.log(`${unicos.length ? '✗' : '✓'} ${v.padEnd(20)} ${titulo}` + (externos.length ? `   [internet: ${externos.join(', ')}]` : ''));
      for (const p of unicos.slice(0, 8)) console.log(`      ${p}`);
      if (ANCHO) {
        const m = JSON.parse((await enviar('Runtime.evaluate', { expression: MEDIR })).result.result.value);
        const mal = m.anchoDocumento > m.W + 1 || m.nFuera > 0 || m.nTapados > 0;
        if (mal) conDesborde++;
        console.log(`      ${mal ? '✗' : '✓'} a ${m.W} px: ancho del documento ${m.anchoDocumento} px; menú ${m.menu === null ? 'no hallado' : m.menu + ' px'}; ` +
          `fuera por la derecha ${m.nFuera}${m.nFuera ? ' [' + m.fuera.join(', ') + ']' : ''}; bajo el menú ${m.nTapados}${m.nTapados ? ' [' + m.tapados.join(', ') + ']' : ''}`);
      }
    }
    if (ANCHO) console.log(`\nA ${ANCHO}×${ALTO}: ${VISTAS.length - conDesborde} de ${VISTAS.length} pantallas sin desborde ni solape con el menú.`);
    const registro = path.join(perfil, 'errores.log');
    if (fs.existsSync(registro)) console.log(`\nerrores.log del proceso principal:\n${fs.readFileSync(registro, 'utf8').slice(0, 1500)}`);
    console.log(`\n${VISTAS.length - conProblemas} de ${VISTAS.length} pantallas cargan sin errores.`);
    ws.close();
    cerrar();
    await dormir(1500);
    try { fs.rmSync(perfil, { recursive: true, force: true }); } catch (_) {}
    process.exit(conProblemas ? 1 : 0);
  } catch (e) {
    console.error('ERROR: ' + (e && e.message ? e.message : e));
    cerrar();
    process.exit(2);
  }
})();
