#!/usr/bin/env node
'use strict';
// Red de seguridad numérica de MAGNA-SIRGAS PRO 7.
//
//   node tests/run.js                    recalcula con src/ y compara con tests/golden/
//   node tests/run.js --solo conversion  solo un módulo (conversion, ondulacion, nivelacion,
//                                        geodesico, velocidades, cambio_epoca, itrf)
//   node tests/run.js --sin-literatura   omite la verificación independiente (parte B)
//   node tests/run.js --todo             lista también los valores que difieren dentro de tolerancia
//   node tests/run.js --guardar --src <dir>   (uso interno de tools/generar_golden.js)
//
// Código de salida: 0 = todo dentro de tolerancia; 1 = hay diferencias; 2 = error de ejecución.
// La parte B (literatura) informa hallazgos pero no cambia el código de salida,
// salvo con --estricto.
const fs = require('fs');
const path = require('path');
const { RAIZ, habilitarNodeModulesDelRepo, controladorSqlite, silenciarConsola, restaurarConsola, decir, erroresCapturados } = require('./lib/cargar');
const { MODULOS, toleranciaPara, TOLERANCIAS } = require('./lib/casos');

const args = process.argv.slice(2);
const opcion = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const SRC = path.resolve(opcion('--src') || path.join(RAIZ, 'src'));
const GOLDEN = path.join(__dirname, 'golden');
const guardar = args.includes('--guardar');
const solo = opcion('--solo');
// Correcciones aprobadas: «--registrar-correcciones "<motivo>"» anota como corregidos los valores
// que hoy difieren del golden. Úselo SOLO con una decisión expresa de Michael y tras comprobar
// los valores nuevos contra una referencia independiente (parte B).
const CORRECCIONES = path.join(GOLDEN, 'correcciones.json');
const registrar = args.includes('--registrar-correcciones');
const correcciones = fs.existsSync(CORRECCIONES) ? JSON.parse(fs.readFileSync(CORRECCIONES, 'utf8'))
  : { meta: { nota: 'Valores corregidos por decisión de Michael Rojas. El golden conserva lo publicado; aquí está el valor nuevo de cada resultado corregido.' }, valores: {} };
let correccionesCambiadas = false;

function contarNumeros(o) {
  let n = 0;
  (function rec(x) {
    if (typeof x === 'number') n++;
    else if (x && typeof x === 'object') Object.values(x).forEach(rec);
  })(o);
  return n;
}

// Compara recursivamente. Devuelve { fuera: [...], dentro: [...], identicos: n }.
function comparar(ref, act, ruta, res) {
  if (typeof ref === 'number' && typeof act === 'number') {
    const d = act - ref;
    if (d === 0) { res.identicos++; return; }
    const t = toleranciaPara(ruta);
    (Math.abs(d) <= t.tol ? res.dentro : res.fuera).push({ ruta, ref, act, d, tol: t.tol, unidad: t.unidad });
    return;
  }
  if (ref && act && typeof ref === 'object' && typeof act === 'object') {
    for (const k of new Set([...Object.keys(ref), ...Object.keys(act)])) {
      comparar(ref[k], act[k], ruta ? `${ruta}.${k}` : k, res);
    }
    return;
  }
  if (JSON.stringify(ref) === JSON.stringify(act)) { res.iguales_no_numericos++; return; }
  res.fuera.push({ ruta, ref, act, d: null });
}

function fmt(x) {
  if (typeof x === 'number') return Number.isInteger(x) ? String(x) : x.toPrecision(17).replace(/\.?0+$/, '');
  const s = JSON.stringify(x);
  return s === undefined ? '(ausente)' : (s.length > 90 ? s.slice(0, 87) + '...' : s);
}

(async () => {
  habilitarNodeModulesDelRepo();
  const nombres = Object.keys(MODULOS).filter(m => !solo || m === solo);
  if (!nombres.length) { decir(`Módulo desconocido: ${solo}. Opciones: ${Object.keys(MODULOS).join(', ')}`); process.exit(2); }

  decir(`MAGNA-SIRGAS AWO — red de seguridad numérica`);
  decir(`Código bajo prueba: ${SRC}`);
  decir(`Node ${process.version} · base de parámetros leída con ${controladorSqlite(SRC)}\n`);

  let hayDiferencias = false, hayErrores = false;
  if (guardar) fs.mkdirSync(GOLDEN, { recursive: true });
  else decir('PARTE A — Regresión contra el conjunto dorado (tests/golden)\n' +
    'Tolerancias: ' + TOLERANCIAS.map(t => `${t.tol} ${t.unidad || '(adim.)'}`).filter((v, i, a) => a.indexOf(v) === i).join(' · ') + '\n');

  for (const nombre of nombres) {
    let actual;
    const t0 = process.hrtime.bigint();
    silenciarConsola();
    try {
      actual = JSON.parse(JSON.stringify(await MODULOS[nombre](SRC)));
    } catch (e) {
      restaurarConsola();
      decir(`✗ ${nombre}: ERROR al calcular — ${e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n    ') : e}`);
      hayErrores = true;
      continue;
    }
    restaurarConsola();
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    const archivo = path.join(GOLDEN, `${nombre}.json`);

    if (guardar) {
      const meta = {
        modulo: nombre,
        origen: opcion('--etiqueta') || SRC,
        generado: new Date().toISOString(),
        node: process.version,
        sqlite: controladorSqlite(SRC),
        valores_numericos: contarNumeros(actual),
        nota: 'Salidas del código tal como está publicado. No se corrige ningún valor aunque difiera de la literatura.',
      };
      fs.writeFileSync(archivo, JSON.stringify({ meta, casos: actual }, null, 1) + '\n');
      decir(`  guardado ${path.relative(RAIZ, archivo)}  (${meta.valores_numericos} valores numéricos, ${ms.toFixed(0)} ms)`);
      continue;
    }

    if (!fs.existsSync(archivo)) { decir(`✗ ${nombre}: falta ${path.relative(RAIZ, archivo)}`); hayErrores = true; continue; }
    const ref = JSON.parse(fs.readFileSync(archivo, 'utf8'));
    const res = { fuera: [], dentro: [], identicos: 0, iguales_no_numericos: 0 };
    comparar(ref.casos, actual, '', res);
    const total = res.identicos + res.dentro.length + res.fuera.filter(f => f.d !== null).length;

    // Correcciones aprobadas (tests/golden/correcciones.json): valores que Michael decidió
    // corregir. Se aceptan los dos estados: el publicado (golden) y el corregido.
    const aprobadas = (correcciones.valores[nombre] = correcciones.valores[nombre] || {});
    if (registrar) {
      for (const f of res.fuera) if (typeof f.act === 'number') aprobadas[f.ruta] = f.act;
      correccionesCambiadas = true;
    }
    res.corregidos = res.fuera.filter(f => typeof f.act === 'number' && typeof aprobadas[f.ruta] === 'number' && Math.abs(f.act - aprobadas[f.ruta]) <= f.tol);
    res.fuera = res.fuera.filter(f => !res.corregidos.includes(f));
    const pendientes = Object.keys(aprobadas).length - res.corregidos.length;
    const notaCorr = (res.corregidos.length ? `, ${res.corregidos.length} con la corrección aprobada` : '') +
      (pendientes > 0 && !res.corregidos.length ? ` (${pendientes} correcciones aprobadas aún sin aplicar en este código)` : '');

    if (res.fuera.length === 0) {
      decir(`✓ ${nombre.padEnd(13)} ${String(total).padStart(5)} valores: ${res.identicos} idénticos bit a bit` +
        (res.dentro.length ? `, ${res.dentro.length} con diferencia dentro de tolerancia` : '') + notaCorr + `  (${ms.toFixed(0)} ms)`);
    } else {
      hayDiferencias = true;
      decir(`✗ ${nombre.padEnd(13)} ${res.fuera.length} FUERA DE TOLERANCIA de ${total} (${res.identicos} idénticos, ${res.dentro.length} dentro)`);
      for (const f of res.fuera.slice(0, 40)) {
        if (f.d === null) decir(`    ${f.ruta}\n        golden: ${fmt(f.ref)}\n        actual: ${fmt(f.act)}`);
        else decir(`    ${f.ruta}\n        golden: ${fmt(f.ref)}\n        actual: ${fmt(f.act)}\n        Δ = ${f.d.toExponential(3)} ${f.unidad}  (tolerancia ${f.tol} ${f.unidad})`);
      }
      if (res.fuera.length > 40) decir(`    ... y ${res.fuera.length - 40} más`);
    }
    if (res.dentro.length && (args.includes('--todo') || res.fuera.length === 0)) {
      const peor = res.dentro.reduce((a, b) => (Math.abs(b.d) / b.tol > Math.abs(a.d) / a.tol ? b : a));
      decir(`    aviso: mayor diferencia dentro de tolerancia: ${peor.ruta}  Δ = ${peor.d.toExponential(3)} ${peor.unidad}`);
      if (args.includes('--todo')) for (const f of res.dentro) decir(`      ${f.ruta}  Δ = ${f.d.toExponential(3)} ${f.unidad}`);
    }
  }

  if (guardar) { process.exit(hayErrores ? 2 : 0); }
  if (registrar && correccionesCambiadas) {
    correcciones.meta.historial = (correcciones.meta.historial || []).concat([{ fecha: new Date().toISOString(), motivo: opcion('--registrar-correcciones'), codigo: SRC }]);
    fs.writeFileSync(CORRECCIONES, JSON.stringify(correcciones, null, 1) + '\n');
    decir(`\nCorrecciones registradas en ${path.relative(RAIZ, CORRECCIONES)}`);
  }

  decir('');
  decir(hayErrores ? 'PARTE A: ERROR DE EJECUCIÓN en algún módulo.'
    : hayDiferencias ? 'PARTE A: HAY DIFERENCIAS NUMÉRICAS respecto a la versión publicada.'
      : 'PARTE A: sin diferencias numéricas respecto a la versión publicada.');

  let hallazgosNuevos = 0;
  if (!args.includes('--sin-literatura') && !solo) {
    const { verificar } = require('./lib/literatura');
    silenciarConsola();
    let r;
    try { r = await verificar(SRC); } finally { restaurarConsola(); }
    decir('\nPARTE B — Verificación independiente (fundamento matemático y cierres)\n');
    for (const linea of r.lineas) decir(linea);
    hallazgosNuevos = r.inesperados;
    decir(`\nPARTE B: ${r.ok} comprobaciones conformes, ${r.conocidos} hallazgos ya documentados (tests/HALLAZGOS.md)` +
      (r.corregidos ? `, ${r.corregidos} hallazgos corregidos` : '') + (r.inesperados ? `, ${r.inesperados} RESULTADOS INESPERADOS` : '') + '.');
  }
  if (erroresCapturados.length && args.includes('--todo')) {
    decir(`\n(${erroresCapturados.length} mensajes console.error del código de la app durante la ejecución; primeros 5:)`);
    erroresCapturados.slice(0, 5).forEach(e => decir('   ' + e.slice(0, 160)));
  }
  process.exit(hayErrores ? 2 : (hayDiferencias || (args.includes('--estricto') && hallazgosNuevos)) ? 1 : 0);
})().catch((e) => { restaurarConsola(); console.error(e); process.exit(2); });
