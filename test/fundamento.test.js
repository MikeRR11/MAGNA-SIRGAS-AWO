// node test/fundamento.test.js
// Contrasta el núcleo con lo que publica el «Fundamento Matemático de
// MAGNA-SIRGAS PRO 7» (portal de la Red Geodésica Nacional). El documento no
// trae ejemplos resueltos de entrada → salida; publica parámetros, orígenes y
// fórmulas. Se comprueba que la app los reproduce:
//   - elipsoides Hayford y GRS80 (pp. 4-5),
//   - 12 orígenes Gauss-Krüger: el origen proyecta en (1 000 000; 1 000 000) (pp. 4-6, 9-10),
//   - Origen Nacional: (4°N, 73°W) → (2 000 000; 5 000 000) y su inversa (pp. 6, 10-11),
//   - UTM: el meridiano central proyecta en E = 500 000 (pp. 6-7, 11),
//   - origen cartesiano de Bogotá en MAGNA-SIRGAS (pp. 14-16),
//   - curvilíneas → geocéntricas con la fórmula del PDF (pp. 17-18),
//   - interpolación bilineal de la p. 20 con los nodos de la grilla,
//   - parámetros ITRF de la Tabla 2 del artículo 7.0.1 (§8) y su ejemplo resuelto.
// Tolerancia: 1e-6 m (las conversiones redondean a 6 decimales).
const assert = require('assert');
const path = require('path');
const nucleo = require(path.join(__dirname, '..', 'src', 'nucleo'));
const conexion = require(path.join(__dirname, '..', 'src', 'db', 'conexion.js'));

const TOL_M = 1e-6;
let n = 0;
const cerca = (a, b, tol, msg) => { assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (Δ ${a - b})`); n++; };

const GK = ['Insular', 'Oeste-oeste', 'Oeste', 'Central', 'Este', 'Este-este'];
const GK_PDF = {
  'BOGOTÁ': { phi0: 4 + 35 / 60 + 56.57 / 3600, lambda0: c => -(c + 4 / 60 + 51.3 / 3600) },
  'MAGNA-SIRGAS': { phi0: 4 + 35 / 60 + 46.3215 / 3600, lambda0: c => -(c + 4 / 60 + 39.0285 / 3600) },
};
const MERIDIANOS = { Insular: 83, 'Oeste-oeste': 80, Oeste: 77, Central: 74, Este: 71, 'Este-este': 68 };

(async () => {
  const silencio = console.log; console.log = () => {};
  try {
    // Elipsoides (pp. 4-5)
    const con = new conexion(); await con.open();
    const elips = await con.getAll('select * from elipsoide', []);
    await con.close();
    const porA = (a) => elips.find(e => Math.abs(e.semieje_mayor - a) < 1e-6);
    cerca(porA(6378388).achatamiento, 297, 1e-12, 'Hayford 1/f');
    cerca(porA(6378137).achatamiento, 298.257222101, 1e-12, 'GRS80 1/f');

    // Gauss-Krüger: φ0, λ0 publicados y proyección del origen
    for (const sist of ['BOGOTÁ', 'MAGNA-SIRGAS']) {
      for (const nombre of GK) {
        const o = await nucleo.origen.gauss_kruger(nombre, sist);
        cerca(o.latitud_real, GK_PDF[sist].phi0, 1e-9, `${sist} ${nombre} φ0`);
        cerca(o.longitud, GK_PDF[sist].lambda0(MERIDIANOS[nombre]), 1e-9, `${sist} ${nombre} λ0`);
        const p = await nucleo.conversion.curvilineas_a_planas(new nucleo.CoordCurvilineas(o.latitud_real, o.longitud, 0), o, sist);
        cerca(p.norte, 1000000, TOL_M, `${sist} GK ${nombre} N del origen`);
        cerca(p.este, 1000000, TOL_M, `${sist} GK ${nombre} E del origen`);
      }
    }

    // Origen Nacional (MAGNA-SIRGAS)
    const on = await nucleo.origen.origen_nacional('MAGNA-SIRGAS');
    cerca(on.k, 0.9992, 1e-12, 'ON K');
    cerca(on.falso_este, 5000000, 1e-9, 'ON E0');
    const pon = await nucleo.conversion.curvilineas_a_planas(new nucleo.CoordCurvilineas(4, -73, 0), on, 'MAGNA-SIRGAS');
    cerca(pon.norte, 2000000, TOL_M, 'ON N del origen'); cerca(pon.este, 5000000, TOL_M, 'ON E del origen');
    const ion = await nucleo.conversion.planas_a_curvilineas(new nucleo.CoordPlanas(2000000, 5000000, 0), on, 'MAGNA-SIRGAS');
    cerca(ion.phi, 4, 1e-9, 'ON φ inversa'); cerca(ion.lambda, -73, 1e-9, 'ON λ inversa');

    // UTM: zona, λ0 = 6·zona − 183 y meridiano central → E = 500 000
    for (const [la, lo, zona, lam0, n0] of [[4.6, -74.08, '18N', -75, 0], [-4.2, -69.94, '19S', -69, 10000000], [1.2, -79.5, '17N', -81, 0]]) {
      const u = await nucleo.origen.origen_UTM(new nucleo.CoordCurvilineas(la, lo, 0));
      assert.strictEqual(u.nombre, zona); n++;
      cerca(u.longitud, lam0, 1e-12, `UTM ${zona} λ0`); cerca(u.falso_norte, n0, 0, `UTM ${zona} N0`);
      cerca(u.k, 0.9996, 1e-12, `UTM ${zona} K`);
      const p = await nucleo.conversion.curvilineas_a_planas(new nucleo.CoordCurvilineas(la, lam0, 0), u, 'MAGNA-SIRGAS');
      cerca(p.este, 500000, TOL_M, `UTM ${zona} E en meridiano central`);
    }

    // Origen cartesiano de Bogotá, MAGNA-SIRGAS (id 1106 en la base)
    const phiB = 4 + 40 / 60 + 49.75 / 3600, lamB = -(74 + 8 / 60 + 47.73 / 3600);
    const pc = await nucleo.conversion.curvilineas_a_planas_cartesianas(new nucleo.CoordCurvilineas(phiB, lamB, 2550), 'MAGNA-SIRGAS', 1106);
    cerca(pc.norte, 109320.965, 1e-3, 'Cartesiano Bogotá N0'); cerca(pc.este, 92334.879, 1e-3, 'Cartesiano Bogotá E0');

    // Curvilíneas → geocéntricas con la fórmula del PDF (GRS80)
    const a = 6378137, f = 1 / 298.257222101, e2 = 2 * f - f * f;
    const rad = Math.PI / 180, phi = 4 * rad, lam = -73 * rad, h = 2550;
    const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
    const g = await nucleo.conversion.curvilineas_a_geocentricas(new nucleo.CoordCurvilineas(4, -73, h), 'MAGNA-SIRGAS');
    cerca(g.X, (N + h) * Math.cos(phi) * Math.cos(lam), TOL_M, 'X'); cerca(g.Y, (N + h) * Math.cos(phi) * Math.sin(lam), TOL_M, 'Y');
    cerca(g.Z, (N * (1 - e2) + h) * Math.sin(phi), TOL_M, 'Z');

    // Bilineal de la p. 20 con los nodos de cada grilla
    for (const modelo of ['GEOCOL2004', 'QGeoidCOL2023']) {
      const r = nucleo.geoide.ondulacion(4.5981, -74.0761, modelo);
      const { NO, NE, SO, SE } = r.nodos, t = r.t, v = r.u;
      const np = (1 - t) * (1 - v) * NO + t * (1 - v) * SO + t * v * SE + (1 - t) * v * NE;
      cerca(r.valor, np, 1e-12, `bilineal ${modelo}`);
    }

    // ITRF, Tabla 2 del artículo 7.0.1 (§8): ITRF2020 → ITRFn en t0 = 2015,0.
    // [Tx, Ty, Tz (mm), D (ppb), Rx, Ry, Rz (mas)] y sus tasas anuales, transcritos del texto.
    const T2 = {
      ITRF2014: [[-1.4, -0.9, 1.4, -0.42, 0, 0, 0], [0.0, -0.1, 0.2, 0.00, 0, 0, 0]],
      ITRF2008: [[0.2, 1.0, 3.3, -0.29, 0, 0, 0], [0.0, -0.1, 0.1, 0.03, 0, 0, 0]],
      ITRF2005: [[2.7, 0.1, -1.4, 0.65, 0, 0, 0], [0.3, -0.1, 0.1, 0.03, 0, 0, 0]],
      ITRF2000: [[-0.2, 0.8, -34.2, 2.25, 0, 0, 0], [0.1, 0.0, -1.7, 0.11, 0, 0, 0]],
      ITRF1997: [[6.5, -3.9, -77.9, 3.98, 0, 0, 0.36], [0.1, -0.6, -3.1, 0.12, 0, 0, 0.02]],
      ITRF1996: [[6.5, -3.9, -77.9, 3.98, 0, 0, 0.36], [0.1, -0.6, -3.1, 0.12, 0, 0, 0.02]],
      ITRF1994: [[6.5, -3.9, -77.9, 3.98, 0, 0, 0.36], [0.1, -0.6, -3.1, 0.12, 0, 0, 0.02]],
      ITRF1993: [[-65.8, 1.9, -71.3, 4.47, -3.36, -4.33, 0.75], [-2.8, -0.2, -2.3, 0.12, -0.11, -0.19, 0.07]],
      ITRF1992: [[14.5, -1.9, -85.9, 3.27, 0, 0, 0.36], [0.1, -0.6, -3.1, 0.12, 0, 0, 0.02]],
      ITRF1991: [[26.5, 12.1, -91.9, 4.67, 0, 0, 0.36], [0.1, -0.6, -3.1, 0.12, 0, 0, 0.02]],
      ITRF1990: [[24.5, 8.1, -107.9, 4.97, 0, 0, 0.36], [0.1, -0.6, -3.1, 0.12, 0, 0, 0.02]],
      ITRF1989: [[29.5, 32.1, -145.9, 8.37, 0, 0, 0.36], [0.1, -0.6, -3.1, 0.12, 0, 0, 0.02]],
      ITRF1988: [[24.5, -3.9, -169.9, 11.47, 0.10, 0, 0.36], [0.1, -0.6, -3.1, 0.12, 0, 0, 0.02]],
    };
    const K = ['t1', 't2', 't3', 'd', 'rx', 'ry', 'rz'];
    for (const [sol, [val, tasa]] of Object.entries(T2)) {
      const p = nucleo.itrf.parameters[sol];
      K.forEach((k, i) => { cerca(p[k], val[i], 1e-12, `${sol} ${k}`); cerca(p['d' + k], tasa[i], 1e-12, `${sol} tasa ${k}`); });
    }
    cerca(nucleo.itrf.EPOCA_REFERENCIA, 2015.0, 0, 'época de referencia t0');
    // Ejemplo resuelto del artículo (§8.1): ITRF2020 → ITRF1993 en t = 2026,25.
    const ej = nucleo.itrf.transformar('ITRF2020', 'ITRF1993', 1737283.342463, -6117657.258695, 517185.541009, 2026.25).resultado;
    [1737283.284659, -6117657.270172, 517185.637675].forEach((v, i) => cerca(ej[i], v, 5e-7, `ejemplo §8.1 [${i}]`));
    cerca(nucleo.itrf.parametrosEnEpoca('ITRF1993', 2026.25).t1, -97.3, 1e-9, 'Tx(2026,25) = −97,300 mm');
  } finally { console.log = silencio; }

  console.log(`OK: ${n} comprobaciones contra el Fundamento Matemático (parámetros, orígenes y fórmulas).`);
  console.log(`Pendientes de decisión (no se cambian sin confirmación del IGAC):
  - Origen cartesiano Bogotá en datum BOGOTÁ (id 1105): la base guarda 4°40'59,322" / 74°08'59,769"; el PDF 4°41'00" / 74°09'00" (+20,8 m N, −7,1 m E).
  - Inversa UTM: ajuste «compatibilidad CALGEO15» de 2,5 mm al oeste, no descrito en el PDF.
  - Haversine (nivelación): R = 6371 km en el código, a = 6 378 137 m en el PDF (no altera la selección de puntos).
  - VEMOS: vigencias de VEMOS2003 y fin de VEMOS2022 distintas de la Tabla 1; núcleo de época con f de WGS84.
  - ITRF: resuelto con la Tabla 2 del artículo 7.0.1 (14 parámetros con época); el resumen del artículo aún dice «7 parámetros».`);
})().catch(e => { console.error(e); process.exit(1); });
