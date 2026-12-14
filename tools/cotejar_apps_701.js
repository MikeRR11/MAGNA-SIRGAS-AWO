#!/usr/bin/env node
'use strict';
// Coteja en las DOS apps reales, abiertas en Electron, la pantalla «Conversión y
// transformación»: la 7.0.1 instalada del equipo de geodesia y este repositorio.
//
//   node tools/cotejar_apps_701.js --exe701 "<ruta a Magna Sirgas Pro 7.0.1.exe>" [--exe <MagnaSirgasAWO.exe empaquetado>] [--capturas <carpeta>]
//   Sin --exe se abre este repositorio con Electron; con --exe, el paquete construido.
//
// En cada app: elige datum, pestaña de partida y de destino como lo haría el usuario
// (clic en las pestañas), anota qué campos de altura quedan visibles, escribe la
// coordenada, pulsa «Calcular» y lee los campos de destino. Al final compara.
// Usa perfiles temporales (--user-data-dir) y cierra las apps al terminar.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const opcion = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const EXE701 = opcion('--exe701');
const EXE_REPO = opcion('--exe');
const CAPTURAS = opcion('--capturas');
const RAIZ = path.join(__dirname, '..');
const ELECTRON = path.join(RAIZ, 'node_modules', 'electron', 'dist', 'electron.exe');
if (!EXE701 || !fs.existsSync(EXE701)) { console.error('Indique --exe701 con la ruta al .exe de la 7.0.1'); process.exit(2); }
const dormir = (ms) => new Promise(r => setTimeout(r, ms));

async function abrir(exe, extra, etiqueta) {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'magnapro7-cotejo-'));
  const proc = spawn(exe, [...extra, `--user-data-dir=${perfil}`, '--remote-debugging-port=0'], { stdio: 'ignore', cwd: extra.length ? RAIZ : path.dirname(exe) });
  let pagina = null;
  for (let k = 0; k < 90 && !pagina; k++) {
    await dormir(1000);
    try {
      const puerto = Number(fs.readFileSync(path.join(perfil, 'DevToolsActivePort'), 'utf8').split('\n')[0]);
      const lista = await (await fetch(`http://127.0.0.1:${puerto}/json`)).json();
      pagina = lista.find(t => t.type === 'page' && /\/view\/[^/]+\.ejs/.test(t.url) && !/intro/.test(t.url));
    } catch (_) { /* aún no escucha */ }
  }
  if (!pagina) { proc.kill(); throw new Error(`${etiqueta}: no apareció la ventana principal`); }
  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = () => mal(new Error('sin depurador')); });
  let id = 0; const pend = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
  const enviar = (method, params = {}) => new Promise((ok) => { const n = ++id; pend.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluar = async (expr) => {
    const r = await enviar('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result && r.result.exceptionDetails) throw new Error(etiqueta + ': ' + (r.result.exceptionDetails.exception || {}).description);
    return r.result.result.value;
  };
  await enviar('Page.enable'); await enviar('Runtime.enable');
  await enviar('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 0, mobile: false });
  const base = pagina.url.replace(/[^/]+\.ejs.*$/, '');
  return { etiqueta, proc, enviar, evaluar, base, cerrar: () => { try { ws.close(); proc.kill(); } catch (_) {} } };
}

// Código que corre dentro de la página: selecciona, llena, calcula y lee.
const EN_PAGINA = String.raw`
window.__cotejo = {
  esperar: (ms) => new Promise(r => setTimeout(r, ms)),
  pestana(id) { const b = document.getElementById(id); b.click(); return !!b; },
  datum(lado, d) {
    const id = (d === 'MAGNA-SIRGAS' ? 'magnaSIRGAS' : 'datumBogota') + (lado === 'p' ? 'Partida' : 'Llegada');
    const r = document.getElementById(id); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); r.click();
  },
  alturasVisibles() {
    return [...document.querySelectorAll('[id^="div-altura-"]')].filter(e => !e.hidden && e.offsetParent !== null).map(e => e.id.replace('div-altura-', ''));
  },
  poner(id, v) { const e = document.getElementById(id); if (!e) return false; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true; },
  leer(ids) { const o = {}; for (const id of ids) { const e = document.getElementById(id); o[id] = e ? e.value : null; } return o; },
};
true`;

const CASOS = [];
const PUNTOS = [
  ['Bogotá', 4.598056, -74.075833, 2640], ['Medellín', 6.244203, -75.581212, 1495], ['Cartagena', 10.391049, -75.479426, 5],
  ['Pasto', 1.213611, -77.281111, 2527], ['Cúcuta', 7.893907, -72.507820, 320], ['Leticia', -4.215278, -69.940556, 96],
];
const DESTINO_IDS = {
  'elipsoidal-decimal-tab-destino': ['latitud-decimal-destino', 'longitud-decimal-destino', 'altura-destino-elipsoidal-decimal'],
  'origen-nacional-tab-destino': ['norte-destino', 'este-destino'],
  'geocentrica-tab-destino': ['x-destino', 'y-destino', 'z-destino'],
  'utm-tab-destino': ['norte-utm-destino', 'este-utm-destino', 'huso-destino'],
  'gauss-kruger-tab-destino': ['norte-gk-destino', 'este-gk-destino', 'origen-gauss-destino'],
  'elipsoidal-tab-destino': ['latitud-grados-destino', 'latitud-minutos-destino', 'latitud-segundos-destino', 'longitud-grados-destino', 'longitud-minutos-destino', 'longitud-segundos-destino'],
};
for (const [dp, dd] of [['MAGNA-SIRGAS', 'MAGNA-SIRGAS'], ['BOGOTÁ', 'MAGNA-SIRGAS']]) {
  for (const destino of Object.keys(DESTINO_IDS)) {
    if (dp === dd && destino === 'elipsoidal-decimal-tab-destino') continue;
    CASOS.push({ dp, dd, partida: 'elipsoidal-decimal-tab-partida', destino });
  }
}
const num = (t) => { if (t == null || t === '') return null; const s = String(t).replace(/metros|\s| /g, ''); const c = s.lastIndexOf(','), p = s.lastIndexOf('.'); let x = s; if (c >= 0 && p >= 0) x = c > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); else if (c >= 0) x = s.replace(',', '.'); const v = Number(x); return Number.isFinite(v) ? v : t; };

(async () => {
  const apps = [];
  try {
    apps.push(await abrir(EXE701, [], '7.0.1'));
    apps.push(EXE_REPO ? await abrir(path.resolve(EXE_REPO), [], 'repo') : await abrir(ELECTRON, ['.'], 'repo'));
    const res = { '7.0.1': [], repo: [] };
    for (const app of apps) {
      await app.enviar('Page.navigate', { url: app.base + 'conver_trans.ejs' });
      await dormir(4000);
      await app.evaluar(EN_PAGINA);
      for (const caso of CASOS) {
        await app.evaluar(`(async () => { const c = window.__cotejo; c.datum('p', ${JSON.stringify(caso.dp)}); c.datum('l', ${JSON.stringify(caso.dd)});
          c.pestana('${caso.partida}'); await c.esperar(250); c.pestana('${caso.destino}'); await c.esperar(250); return true; })()`);
        const visibles = await app.evaluar('window.__cotejo.alturasVisibles()');
        for (const [nombre, lat, lon, h] of PUNTOS) {
          const conH = caso.destino === 'geocentrica-tab-destino';
          await app.evaluar(`(async () => { const c = window.__cotejo;
            c.poner('latitud-decimal-partida', '${lat.toFixed(9)}'); c.poner('longitud-decimal-partida', '${lon.toFixed(9)}');
            c.poner('altura-partida-elipsoidal-decimal', '${conH ? h.toFixed(3) : ''}');
            ${JSON.stringify(DESTINO_IDS[caso.destino])}.forEach(id => c.poner(id, ''));
            document.getElementById('calcular_trans_cover').click(); await c.esperar(1800); return true; })()`);
          const v = await app.evaluar(`window.__cotejo.leer(${JSON.stringify(DESTINO_IDS[caso.destino])})`);
          res[app.etiqueta].push({ ...caso, punto: nombre, visibles, v });
        }
        if (CAPTURAS && caso.dp === caso.dd && /geocentrica|origen-nacional/.test(caso.destino)) {
          fs.mkdirSync(CAPTURAS, { recursive: true });
          const img = await app.enviar('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(CAPTURAS, `${app.etiqueta}_${caso.destino}.png`), Buffer.from(img.result.data, 'base64'));
        }
      }
    }
    // Comparación
    let iguales = 0, distintos = 0, camposIguales = 0, camposDistintos = 0;
    const vistos = new Set();
    for (let i = 0; i < res['7.0.1'].length; i++) {
      const a = res['7.0.1'][i], b = res.repo[i];
      const clave = `${a.dp}→${a.dd} ${a.destino}`;
      if (!vistos.has(clave)) {
        vistos.add(clave);
        const va = JSON.stringify(a.visibles.sort()), vb = JSON.stringify(b.visibles.sort());
        if (va === vb) camposIguales++; else { camposDistintos++; console.log(`  campos ${clave}: 7.0.1 ${va} / repo ${vb}`); }
      }
      for (const id of Object.keys(a.v)) {
        const x = num(a.v[id]), y = num(b.v[id]);
        if (/altura/.test(id) && (x === null)) continue; // la 7.0.1 deja h vacía con destino geográficas
        const ok = x === y || (typeof x === 'number' && typeof y === 'number' && Math.abs(x - y) < 1e-9);
        if (ok) iguales++; else { distintos++; console.log(`  ✗ ${clave} ${a.punto} ${id}: 7.0.1 «${a.v[id]}» / repo «${b.v[id]}»`); }
      }
    }
    console.log(`Valores en pantalla: ${iguales} iguales, ${distintos} distintos (${res.repo.length} cálculos por app).`);
    console.log(`Campos de altura visibles: ${camposIguales} combinaciones iguales, ${camposDistintos} distintas.`);
    fs.writeFileSync(path.join(os.tmpdir(), 'cotejo_apps_701.json'), JSON.stringify(res, null, 1));
    process.exitCode = distintos ? 1 : 0;
  } finally { apps.forEach(a => a.cerrar()); }
})().catch(e => { console.error(e); process.exit(2); });
