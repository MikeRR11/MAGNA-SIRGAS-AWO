// Auditoría de contraste (WCAG 2.1 AA) de las vistas en tema oscuro y claro.
//   node_modules\electron\dist\electron.exe tools\auditar_contraste.js [--vistas a,b] [--json salida.json]
// Para cada texto visible calcula contraste entre su color y el fondo efectivo (fondos semitransparentes compuestos).
// Mínimos: 4.5:1 texto normal, 3:1 texto grande (>= 24 px, o >= 18.66 px en negrita). Sale con código 1 si hay fallos.
const { app, BrowserWindow } = require('electron');
const path = require('path'); const fs = require('fs'); const url = require('url');
const ejse = require('ejs-electron');
const RAIZ = path.join(__dirname, '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const TODAS = ['index', 'conver_trans', 'conver_trans_masivo', 'ondulacion', 'ondulacion_archivo', 'nivelacion_gps', 'nivelacion_perfil',
  'calc_inver_direct', 'Cambio_epoca', 'cambio_epoca_masivo', 'ITRF', 'IND_ITRF', 'velocidades', 'velocidades_masivo', 'vel_in', 'origenes_cartesianos'];
const VISTAS = arg('--vistas') ? arg('--vistas').split(',') : TODAS;
const TEMAS = ['oscuro', 'institucional'];

const AUDITORIA = `(${function (tema) {
  const parse = (c) => { const m = c.match(/[\d.]+/g); if (!m) return null; return { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] }; };
  const mezcla = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
  const lum = (c) => { const k = [c.r, c.g, c.b].map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * k[0] + .7152 * k[1] + .0722 * k[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const base = tema === 'oscuro' ? { r: 0, g: 24, b: 48, a: 1 } : { r: 238, g: 242, b: 247, a: 1 };
  function fondo(el) {
    const capas = [];
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const cs = getComputedStyle(e), c = parse(cs.backgroundColor);
      if (c && c.a > 0) { capas.push(c); if (c.a >= 1) break; }
    }
    let b = base; for (let i = capas.length - 1; i >= 0; i--) b = mezcla(capas[i], b); return b;
  }
  const visible = (el) => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; } return true; };
  const sel = (el) => { let s = el.tagName.toLowerCase(); if (el.id) s += '#' + el.id; else if (el.className && typeof el.className === 'string') s += '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.'); return s; };
  const fallos = [], vistos = new Set();
  document.querySelectorAll('body *').forEach((el) => {
    if (['SCRIPT', 'STYLE', 'CANVAS', 'SVG', 'PATH'].includes(el.tagName.toUpperCase())) return;
    let texto = '';
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) { if (el.type === 'radio' || el.type === 'checkbox' || el.type === 'hidden' || el.disabled) return; texto = (el.tagName === 'SELECT' ? (el.selectedOptions[0] || {}).text : el.value) || ''; }
    else texto = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    if (!texto || !visible(el)) return;
    const cs = getComputedStyle(el); let fg = parse(cs.color); if (!fg) return;
    const bg = fondo(el); fg = mezcla({ ...fg, a: fg.a * 1 }, bg);
    const px = parseFloat(cs.fontSize), negrita = +cs.fontWeight >= 700, grande = px >= 24 || (px >= 18.66 && negrita);
    const r = ratio(fg, bg), min = grande ? 3 : 4.5;
    if (r < min) { const k = sel(el) + '|' + texto.slice(0, 30); if (vistos.has(k)) return; vistos.add(k);
      fallos.push({ el: sel(el), texto: texto.slice(0, 40), ratio: Math.round(r * 100) / 100, min, fg: cs.color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})` }); }
  });
  return fallos;
}})`;

app.whenReady().then(async () => {
  ejse.listen();
  const w = new BrowserWindow({ width: 1400, height: 900, show: false, webPreferences: { nodeIntegration: true, contextIsolation: false } });
  const informe = []; let total = 0;
  // La preferencia de tema vive en localStorage (origen file://): se guarda ANTES de cargar cada vista para que
  // la propia página aplique su tema al arrancar, igual que en uso real.
  await w.loadURL(url.format({ pathname: path.join(RAIZ, 'src', 'view', 'index.ejs'), protocol: 'file', slashes: true }));
  for (const vista of VISTAS) for (const tema of TEMAS) {
    const f = path.join(RAIZ, 'src', 'view', vista + '.ejs');
    if (!fs.existsSync(f)) continue;
    try {
      await w.webContents.executeJavaScript(`localStorage.setItem('magnasirgas-tema','${tema}')`);
      await w.loadURL(url.format({ pathname: f, protocol: 'file', slashes: true }));
      await w.webContents.insertCSS('*,*::before,*::after{transition:none!important;animation:none!important}');
      await new Promise((r) => setTimeout(r, 700));
      const actual = await w.webContents.executeJavaScript("document.documentElement.getAttribute('data-theme')");
      const fallos = await w.webContents.executeJavaScript(AUDITORIA + `('${tema}')`);
      informe.push({ vista, tema, aplicado: actual, fallos }); total += fallos.length;
    } catch (e) { informe.push({ vista, tema, error: String(e.message || e) }); }
  }
  for (const i of informe) {
    if (i.error) { console.log(`[ERROR] ${i.vista} (${i.tema}): ${i.error}`); continue; }
    console.log(`${i.fallos.length ? 'FALLA' : 'ok   '} ${i.vista} (${i.tema}${i.aplicado !== i.tema ? ', ¡tema aplicado: ' + i.aplicado + '!' : ''}) — ${i.fallos.length} fallos`);
    i.fallos.slice(0, 12).forEach((x) => console.log(`        ${x.ratio}:1 (mín ${x.min})  ${x.el}  «${x.texto}»  ${x.fg} sobre ${x.bg}`));
  }
  console.log(`\nTotal de fallos de contraste: ${total}`);
  if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(informe, null, 2));
  app.exit(total ? 1 : 0);
});
