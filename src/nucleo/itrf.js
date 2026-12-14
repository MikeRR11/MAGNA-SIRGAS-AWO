// Núcleo ITRF (biblioteca pura): Helmert de 14 parámetros con época.
//
// Fuente: Fundamento Matemático del artículo MAGNA-SIRGAS Pro 7.0.1, §8 y Tabla 2
// («Parámetros de transformación de ITRF2020 a soluciones ITRF anteriores (IERS)»),
// verificada parámetro por parámetro contra el texto del artículo; coincide con la
// tabla del IERS para ITRF2020. Sentido canónico ITRF2020 → ITRFn; parámetros y tasas
// en t0 = 2015,0. Traslaciones en mm, escala en ppb, rotaciones en 0,001" (mas).
//
//   p(t) = p(t0) + ṗ·(t − t0)
//   X2 = X1 + T(t) + D(t)·X1 + R(t)·X1,  R = [0 −Rz Ry; Rz 0 −Rx; −Ry Rx 0]
//   (convención de vector de posición del IERS)
//
// Cualquier par ITRFa → ITRFb se calcula vía ITRF2020 (inversa exacta de la matriz
// de a → 2020, luego directa 2020 → b), a la época t de la coordenada.
// Reemplaza la tabla estática anterior (pares hacia ITRF2014, sin tasas ni época):
// a t = 2010,0 coincide con ella; a 2018,0 difiere de 0,2 a 2,8 cm (tests/HALLAZGOS.md, H-11).
const EPOCA_REFERENCIA = 2015.0;
const EPOCA_DEFECTO = 2018.0;   // convenio de la app (época 2018,0 de MAGNA-SIRGAS)
const MAS_A_RAD = Math.PI / (180 * 3600 * 1000);
const NOMBRES = ['t1', 't2', 't3', 'd', 'rx', 'ry', 'rz'];

const PARAMETROS_2020_A = Object.freeze({
    ITRF2014: { t1: -1.4, t2: -0.9, t3:   1.4, d: -0.42, rx:  0.00, ry:  0.00, rz: 0.00, dt1:  0.0, dt2: -0.1, dt3:  0.2, dd: 0.00, drx:  0.00, dry:  0.00, drz: 0.00 },
    ITRF2008: { t1:  0.2, t2:  1.0, t3:   3.3, d: -0.29, rx:  0.00, ry:  0.00, rz: 0.00, dt1:  0.0, dt2: -0.1, dt3:  0.1, dd: 0.03, drx:  0.00, dry:  0.00, drz: 0.00 },
    ITRF2005: { t1:  2.7, t2:  0.1, t3:  -1.4, d:  0.65, rx:  0.00, ry:  0.00, rz: 0.00, dt1:  0.3, dt2: -0.1, dt3:  0.1, dd: 0.03, drx:  0.00, dry:  0.00, drz: 0.00 },
    ITRF2000: { t1: -0.2, t2:  0.8, t3: -34.2, d:  2.25, rx:  0.00, ry:  0.00, rz: 0.00, dt1:  0.1, dt2:  0.0, dt3: -1.7, dd: 0.11, drx:  0.00, dry:  0.00, drz: 0.00 },
    ITRF1997: { t1:  6.5, t2: -3.9, t3: -77.9, d:  3.98, rx:  0.00, ry:  0.00, rz: 0.36, dt1:  0.1, dt2: -0.6, dt3: -3.1, dd: 0.12, drx:  0.00, dry:  0.00, drz: 0.02 },
    ITRF1996: { t1:  6.5, t2: -3.9, t3: -77.9, d:  3.98, rx:  0.00, ry:  0.00, rz: 0.36, dt1:  0.1, dt2: -0.6, dt3: -3.1, dd: 0.12, drx:  0.00, dry:  0.00, drz: 0.02 },
    ITRF1994: { t1:  6.5, t2: -3.9, t3: -77.9, d:  3.98, rx:  0.00, ry:  0.00, rz: 0.36, dt1:  0.1, dt2: -0.6, dt3: -3.1, dd: 0.12, drx:  0.00, dry:  0.00, drz: 0.02 },
    ITRF1993: { t1:-65.8, t2:  1.9, t3: -71.3, d:  4.47, rx: -3.36, ry: -4.33, rz: 0.75, dt1: -2.8, dt2: -0.2, dt3: -2.3, dd: 0.12, drx: -0.11, dry: -0.19, drz: 0.07 },
    ITRF1992: { t1: 14.5, t2: -1.9, t3: -85.9, d:  3.27, rx:  0.00, ry:  0.00, rz: 0.36, dt1:  0.1, dt2: -0.6, dt3: -3.1, dd: 0.12, drx:  0.00, dry:  0.00, drz: 0.02 },
    ITRF1991: { t1: 26.5, t2: 12.1, t3: -91.9, d:  4.67, rx:  0.00, ry:  0.00, rz: 0.36, dt1:  0.1, dt2: -0.6, dt3: -3.1, dd: 0.12, drx:  0.00, dry:  0.00, drz: 0.02 },
    ITRF1990: { t1: 24.5, t2:  8.1, t3:-107.9, d:  4.97, rx:  0.00, ry:  0.00, rz: 0.36, dt1:  0.1, dt2: -0.6, dt3: -3.1, dd: 0.12, drx:  0.00, dry:  0.00, drz: 0.02 },
    ITRF1989: { t1: 29.5, t2: 32.1, t3:-145.9, d:  8.37, rx:  0.00, ry:  0.00, rz: 0.36, dt1:  0.1, dt2: -0.6, dt3: -3.1, dd: 0.12, drx:  0.00, dry:  0.00, drz: 0.02 },
    ITRF1988: { t1: 24.5, t2: -3.9, t3:-169.9, d: 11.47, rx:  0.10, ry:  0.00, rz: 0.36, dt1:  0.1, dt2: -0.6, dt3: -3.1, dd: 0.12, drx:  0.00, dry:  0.00, drz: 0.02 },
});

const SOLUCIONES = Object.freeze(['ITRF1988', 'ITRF1989', 'ITRF1990', 'ITRF1991', 'ITRF1992', 'ITRF1993', 'ITRF1994',
    'ITRF1996', 'ITRF1997', 'ITRF2000', 'ITRF2005', 'ITRF2008', 'ITRF2014', 'ITRF2020']);

function epocaValida(e) { const v = Number(e); return Number.isFinite(v) ? v : null; }

// Parámetros ITRF2020 → destino evaluados en la época t.
function parametrosEnEpoca(destino, epoca) {
    const p = PARAMETROS_2020_A[destino], t = epocaValida(epoca);
    if (!p || t === null) return null;
    const dt = t - EPOCA_REFERENCIA;
    const r = { epocaReferencia: EPOCA_REFERENCIA, epoca: t, dt };
    NOMBRES.forEach(k => { r[k] = p[k] + p['d' + k] * dt; r['d' + k] = p['d' + k]; });
    return r;
}

function matrizYTraslacion(p) {
    const d = p.d * 1e-9, rx = p.rx * MAS_A_RAD, ry = p.ry * MAS_A_RAD, rz = p.rz * MAS_A_RAD;
    return { M: [[1 + d, -rz, ry], [rz, 1 + d, -rx], [-ry, rx, 1 + d]], T: [p.t1 / 1000, p.t2 / 1000, p.t3 / 1000] };
}
const mult = (M, v) => M.map(f => f[0] * v[0] + f[1] * v[1] + f[2] * v[2]);
function directa(p, v) { const { M, T } = matrizYTraslacion(p); const r = mult(M, v); return [r[0] + T[0], r[1] + T[1], r[2] + T[2]]; }
function inversa3(m) {
    const [a, b, c] = m[0], [d, e, f] = m[1], [g, h, i] = m[2];
    const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    const k = 1 / det;
    return [[(e * i - f * h) * k, (c * h - b * i) * k, (b * f - c * e) * k],
            [(f * g - d * i) * k, (a * i - c * g) * k, (c * d - a * f) * k],
            [(d * h - e * g) * k, (b * g - a * h) * k, (a * e - b * d) * k]];
}
function inversaDe(p, v) { const { M, T } = matrizYTraslacion(p); return mult(inversa3(M), [v[0] - T[0], v[1] - T[1], v[2] - T[2]]); }

// ITRFa → ITRFb (vía ITRF2020) en la época t. Devuelve { resultado, pasos, epoca } o null.
function transformar(inicio, fin, x, y, z, epoca = EPOCA_DEFECTO) {
    const t = epocaValida(epoca), v = [Number(x), Number(y), Number(z)];
    if (!SOLUCIONES.includes(inicio) || !SOLUCIONES.includes(fin) || t === null || v.some(n => !Number.isFinite(n))) return null;
    const pasos = [];
    let en2020 = v;
    if (inicio !== 'ITRF2020') {
        const p = parametrosEnEpoca(inicio, t);
        en2020 = inversaDe(p, v);
        pasos.push({ etiqueta: `${inicio} → ITRF2020`, sentido: 'inversa', parametros: p });
    }
    let r = en2020;
    if (fin !== 'ITRF2020') {
        const p = parametrosEnEpoca(fin, t);
        r = directa(p, en2020);
        pasos.push({ etiqueta: `ITRF2020 → ${fin}`, sentido: 'directa', parametros: p });
    }
    if (inicio === fin) r = v.slice();
    return { resultado: r, pasos, epoca: t, epocaReferencia: EPOCA_REFERENCIA };
}

// Compatibilidad con las vistas: función (x, y, z) → [X, Y, Z] para un par y una época.
function getTransformationFunction(inicio, fin, epoca = EPOCA_DEFECTO) {
    if (!SOLUCIONES.includes(inicio) || !SOLUCIONES.includes(fin) || epocaValida(epoca) === null) return null;
    return (x, y, z) => { const m = transformar(inicio, fin, x, y, z, epoca); return m ? m.resultado : null; };
}

// Año decimal de una fecha AAAA-MM-DD (365 o 366 días).
function fechaAEpoca(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return null;
    const [a, m, d] = iso.split('-').map(Number);
    const t = Date.UTC(a, m - 1, d), f = new Date(t);
    if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null;
    return a + (t - Date.UTC(a, 0, 1)) / (Date.UTC(a + 1, 0, 1) - Date.UTC(a, 0, 1));
}

module.exports = {
    EPOCA_REFERENCIA, EPOCA_DEFECTO, SOLUCIONES,
    parameters: PARAMETROS_2020_A, parametros2020A: PARAMETROS_2020_A,
    parametrosEnEpoca, transformar, getTransformationFunction, fechaAEpoca,
};
