// Prueba del ingreso de números en TODAS las pantallas: pega valores (con punto, con coma, con miles y
// con unidad) en cada campo de entrada numérico y comprueba que quedan bien formados con el separador
// elegido (Punto o Coma), y que la lectura (parseNumero) conserva el valor.
//   node_modules\electron\dist\electron.exe tools\probar_ingreso.js [--vistas a,b]
// Sale con código 1 si algún campo falla.
const { app, BrowserWindow } = require('electron');
const path = require('path'); const fs = require('fs'); const url = require('url');
const ejse = require('ejs-electron');
const RAIZ = path.join(__dirname, '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const TODAS = ['index', 'conver_trans', 'conver_trans_masivo', 'ondulacion', 'ondulacion_archivo', 'nivelacion_gps', 'nivelacion_perfil',
  'calc_inver_direct', 'Cambio_epoca', 'cambio_epoca_masivo', 'ITRF', 'IND_ITRF', 'velocidades', 'velocidades_masivo', 'vel_in', 'origenes_cartesianos'];
const VISTAS = arg('--vistas') ? arg('--vistas').split(',') : TODAS;

const PRUEBA = `(${function (modo) {
  const F = require('../class/formato.js');
  F.fijarSeparadorDecimalCopia(modo);
  const sep = modo;
  const NO = /nombre|detalle|origen-usuario|buscar|fecha|pl-|ms-sep/i;
  const campos = [...document.querySelectorAll('input')].filter(el => !el.readOnly && !el.disabled
    && /^(text|search|number|)$/i.test(el.type || '') && !NO.test(el.id || ''));
  const casos = [
    [' 1.584.218,035896 m ', '1584218' + sep + '035896', 1584218.035896],
    ['1584218.035896', '1584218' + sep + '035896', 1584218.035896],
    ['-75,54095', '-75' + sep + '54095', -75.54095],
    ['4.5962', '4' + sep + '5962', 4.5962],
  ];
  const fallos = []; let n = 0;
  for (const el of campos) {
    for (const [pegado, esperado, valor] of casos) {
      el.value = '';
      const dt = new DataTransfer(); dt.setData('text/plain', pegado);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      const quedo = el.type === 'number' ? el.value.replace('.', sep) : el.value;
      n++;
      if (quedo !== esperado || Math.abs(F.parseNumero(el.value) - valor) > 1e-9) fallos.push((el.id || el.name || '?') + ' [' + el.type + ']: «' + pegado.trim() + '» → «' + el.value + '»');
    }
    el.value = '';
  }
  return { campos: campos.length, pruebas: n, fallos };
}})`;

app.whenReady().then(async () => {
  ejse.listen();
  const w = new BrowserWindow({ width: 1400, height: 900, show: false, webPreferences: { nodeIntegration: true, contextIsolation: false } });
  let total = 0, malos = 0;
  for (const vista of VISTAS) {
    const f = path.join(RAIZ, 'src', 'view', vista + '.ejs');
    if (!fs.existsSync(f)) continue;
    try {
      await w.loadURL(url.format({ pathname: f, protocol: 'file', slashes: true }));
      await new Promise(r => setTimeout(r, 1200));
      for (const modo of ['.', ',']) {
        const r = await w.webContents.executeJavaScript(`${PRUEBA}(${JSON.stringify(modo)})`);
        total += r.pruebas; malos += r.fallos.length;
        console.log(`${r.fallos.length ? '✗' : '✓'} ${vista.padEnd(20)} modo «${modo}»: ${r.campos} campos, ${r.pruebas} pegados${r.fallos.length ? '\n    ' + r.fallos.slice(0, 6).join('\n    ') : ''}`);
      }
    } catch (e) { malos++; console.log('✗', vista, e.message); }
  }
  console.log(`\n${total - malos} de ${total} pegados correctos.`);
  app.exit(malos ? 1 : 0);
});
