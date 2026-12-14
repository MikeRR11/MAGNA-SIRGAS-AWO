// Los módulos no comparten datos de cálculo entre sí (decisión de Michael Rojas,
// nov-2026): cada pantalla arranca vacía y no lee lo que otra haya calculado.
// Lo que sí se comparte son las preferencias del usuario (tema, separador
// decimal, columnas de la planilla, menú y mapa plegados).
//
// Prueba estática: recorre las vistas y los scripts de pantalla y comprueba que
//   - sessionStorage (datos de la sesión) solo se usa en atajos.js y planilla.js,
//     siempre con claves que llevan el nombre de la página;
//   - localStorage solo guarda claves de preferencias conocidas.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', 'src');
const CARPETAS = ['js', 'view', path.join('view', 'partials'), path.join('view', 'controller'), 'class', 'nucleo'];
const archivos = CARPETAS.flatMap(c => {
  const dir = path.join(RAIZ, c);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => /\.(js|ejs|html)$/.test(f)).map(f => path.join(dir, f));
});

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// ── sessionStorage: solo claves por página ─────────────────────────────
const conSesion = archivos.filter(f => /sessionStorage/.test(fs.readFileSync(f, 'utf8')));
const permitidos = ['atajos.js', 'planilla.js'];
for (const f of conSesion) {
  ok(permitidos.includes(path.basename(f)), `${path.relative(RAIZ, f)} usa sessionStorage: los módulos no deben compartir datos`);
}
for (const nombre of permitidos) {
  const texto = fs.readFileSync(path.join(RAIZ, 'js', nombre), 'utf8');
  // Toda clave de sesión es una constante «'msXxx:' + pagina».
  const usos = [...texto.matchAll(/sessionStorage\s*,\s*([A-Z_]+)|sessionStorage\.(?:getItem|setItem|removeItem)\(\s*([^,)]+)/g)]
    .map(m => (m[1] || m[2]).trim());
  ok(usos.length > 0, `${nombre}: se esperaba algún uso de sessionStorage`);
  for (const clave of usos) {
    ok(/^[A-Z_]+$/.test(clave), `${nombre}: clave de sesión literal (${clave}); debe ser una constante por página`);
    const def = texto.match(new RegExp(`const ${clave} = ([^;]+);`));
    ok(def && /\+\s*pagina\b/.test(def[1]), `${nombre}: la clave ${clave} debe llevar el nombre de la página`);
  }
}

// ── localStorage: solo preferencias ────────────────────────────────────
const PREFERENCIAS = new Set([
  'magnasirgas-tema', 'msSepDecimal', 'msDecimalAbierto', 'msMenuPlegado', 'sidebar-collapsed',
  'msMapaPlegado', 'msPlanilla',
]);
for (const f of archivos) {
  const texto = fs.readFileSync(f, 'utf8');
  for (const m of texto.matchAll(/localStorage\.(?:getItem|setItem|removeItem)\(\s*'([^']+)'/g)) {
    ok(PREFERENCIAS.has(m[1]), `${path.relative(RAIZ, f)}: clave localStorage '${m[1]}' no es una preferencia conocida`);
  }
}
// Las pestañas recordadas (atajos.js) son por página.
const atajos = fs.readFileSync(path.join(RAIZ, 'js', 'atajos.js'), 'utf8');
ok(/const CLAVE_PESTANAS = 'msPestanas:' \+ pagina;/.test(atajos), 'atajos.js: las pestañas se recuerdan por página');

// El punto de Conversión ya no viaja a Ondulación geoidal.
for (const f of archivos) {
  ok(!/msUltimoPunto/.test(fs.readFileSync(f, 'utf8')), `${path.relative(RAIZ, f)}: no debe quedar el traspaso msUltimoPunto`);
}

console.log(`aislamiento.test.js: ${n} comprobaciones correctas`);
