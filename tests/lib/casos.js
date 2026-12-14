'use strict';
// Casos de referencia de MAGNA-SIRGAS PRO 7. Cada función recalcula un módulo
// con el código que haya en `srcDir` y devuelve números CRUDOS (sin formato).
const path = require('path');
const fs = require('fs');
const { cargarVista, aplanar } = require('./cargar');

// Puntos reales (φ, λ en grados decimales; h elipsoidal en metros).
const PUNTOS = {
  bogota:    { phi: 4.5981,  lambda: -74.0761, h: 2640.0, nota: 'Bogotá D.C., Plaza de Bolívar' },
  antioquia: { phi: 6.12,    lambda: -75.54,   h: 1780.0, nota: 'Antioquia, sur del Valle de Aburrá' },
  costa:     { phi: 10.4236, lambda: -75.5253, h: 5.0,    nota: 'Cartagena de Indias (costa Caribe)' },
  sur:       { phi: -4.2153, lambda: -69.9406, h: 80.0,   nota: 'Leticia, Amazonas (hemisferio sur)' },
  pasto:     { phi: 1.2136,  lambda: -77.2811, h: 2527.0, nota: 'Pasto, Nariño (origen GK Oeste)' },
};

const SISTEMAS = ['MAGNA-SIRGAS', 'BOGOTÁ'];
const ORIGENES_GK = ['Insular', 'Oeste-oeste', 'Oeste', 'Central', 'Este', 'Este-este'];

// Origen plano cartesiano más cercano a cada punto (id de origen_cartografico).
const ORIGEN_CARTESIANO = {
  'MAGNA-SIRGAS': { bogota: 1106, antioquia: 1052, costa: 2646, sur: 2840, pasto: 3204 },
  'BOGOTÁ':       { bogota: 1105, antioquia: 1051, costa: 2645, sur: 2839, pasto: 3203 },
};

const MODELOS_VELOCIDAD = ['Velogrid2022.txt', 'Velogrid2017.txt', 'Velogrid2015.txt', 'Velogrid2010.txt', 'Velogrid2003.txt'];

const CASOS_EPOCA = [
  ['2024-06-15', '2018-01-01'],
  ['2010-01-01', '2018-01-01'],
  ['1998-05-01', '2018-01-01'],
  ['2018-01-01', '2025-07-01'],
  ['2018-01-01', '2012-03-01'],
];

const ITRF_ANTIGUOS = ['ITRF1988', 'ITRF1989', 'ITRF1990', 'ITRF1991', 'ITRF1992', 'ITRF1993', 'ITRF1994', 'ITRF1996', 'ITRF1997', 'ITRF2000', 'ITRF2005', 'ITRF2008'];

const DIRECTOS = [ // [punto, azimut°, distancia m]
  ['bogota', 45, 1000], ['bogota', 135, 50000], ['bogota', 225, 250000], ['bogota', 315.5, 250000],
  ['bogota', 0, 1000000], ['bogota', 90, 1000000], ['bogota', 180, 1000000], ['bogota', 270, 1000000],
  ['sur', 10, 500000], ['sur', 200, 500000], ['costa', 300, 750000], ['pasto', 60, 100],
];

async function intentar(fn) {
  try { return await fn(); } catch (e) { return 'ERROR: ' + (e && e.message ? e.message : e); }
}

function api(srcDir) {
  const req = (p) => require(path.join(srcDir, p));
  return {
    req,
    coord_curvilineas: req('class/coord_curvilineas.js'),
    coord_planas: req('class/coord_planas.js'),
    coord_geocentricas: req('class/coord_geocentricas.js'),
    conv: req('controller/conversion_coordenadas.js'),
    org: req('controller/origen.js'),
    geod: req('controller/calculo_geodesico.js'),
    nivel: req('class/nivelacionPerfil.js'),
  };
}

// ── 1. Conversión de coordenadas ──────────────────────────────────────────
async function conversion(srcDir) {
  const { coord_curvilineas: CC, coord_planas: CP, coord_geocentricas: CG, conv, org } = api(srcDir);
  const out = { origenes: {}, puntos: {} };
  for (const sist of SISTEMAS) {
    const on = await org.origen_nacional(sist);
    out.origenes[`${sist}/origen_nacional`] = aplanar(on);
    const gks = {};
    for (const g of ORIGENES_GK) {
      gks[g] = await org.gauss_kruger(g, sist);
      out.origenes[`${sist}/gauss/${g}`] = aplanar(gks[g]);
    }
    for (const [nom, p] of Object.entries(PUNTOS)) {
      const cc = new CC(p.phi, p.lambda, p.h);
      const r = {};
      const idaVuelta = async (origen) => {
        const directa = aplanar(await conv.curvilineas_a_planas(cc, origen, sist));
        const inversa = aplanar(await conv.planas_a_curvilineas(new CP(directa.norte, directa.este, directa.h), origen, sist));
        return { directa, inversa };
      };
      r.origen_nacional = await idaVuelta(on);
      const utm = await org.origen_UTM(cc);
      r.utm = { zona: utm.nombre, meridiano_central: utm.longitud, falso_norte: utm.falso_norte, ...(await idaVuelta(utm)) };
      const zona = parseInt(utm.nombre, 10), hem = utm.nombre.slice(-1);
      const utmInv = await org.origen_UTM_planas_a_curvilienas(zona, hem);
      r.utm.inversa_por_zona = aplanar(await conv.planas_a_curvilineas(new CP(r.utm.directa.norte, r.utm.directa.este, p.h), utmInv, sist));
      r.gauss = {};
      for (const g of ORIGENES_GK) r.gauss[g] = await idaVuelta(gks[g]);
      const geoc = aplanar(await conv.curvilineas_a_geocentricas(cc, sist));
      r.geocentricas = {
        directa: geoc,
        inversa: aplanar(await conv.geocentricas_a_curvilineas(new CG(geoc.X, geoc.Y, geoc.Z), sist)),
      };
      const id = ORIGEN_CARTESIANO[sist][nom];
      const pc = aplanar(await conv.curvilineas_a_planas_cartesianas(cc, sist, id));
      r.plana_cartesiana = {
        id_origen: id,
        directa: pc,
        inversa: pc ? aplanar(await conv.planas_cartesianas_a_curvilineas(new CP(pc.norte, pc.este, pc.h), id)) : null,
      };
      out.puntos[`${sist}/${nom}`] = r;
    }
  }
  return out;
}

// ── 2. Ondulación geoidal (módulo individual) ─────────────────────────────
async function ondulacion(srcDir) {
  const valores = { 'modelo-grilla': 'geocol2004' };
  const v = cargarVista(srcDir, 'view/controller/ondulacion.js', ['ondulacion_geoidal'], { valores });
  const out = {};
  const extra = { fuera_de_grilla: { phi: 20, lambda: -60 }, nodo_exacto: { phi: 4.983333, lambda: -74.016667 } };
  for (const [modelo, etiqueta] of [['geocol2004', 'GEOCOL2004'], ['geocol2023', 'QGeoidCOL2023']]) {
    valores['modelo-grilla'] = modelo;
    for (const [nom, p] of Object.entries({ ...PUNTOS, ...extra })) {
      out[`${etiqueta}/${nom}`] = await intentar(async () => {
        const r = await v.ondulacion_geoidal(p.phi, p.lambda);
        return aplanar({ resultado: r.resultado, t: r.t, u: r.u, NO: r.NO, NE: r.NE, SO: r.SO, SE: r.SE,
          latNorte: r.latNorte, latSur: r.latSur, lonOeste: r.lonOeste, lonEste: r.lonEste });
      });
    }
  }
  return out;
}

// ── 3. Nivelación GNSS ────────────────────────────────────────────────────
async function nivelacion(srcDir) {
  const out = { individual: {}, perfil: {} };
  const { nivel } = api(srcDir);
  const v = cargarVista(srcDir, 'view/controller/Nivelacion_gps.js',
    ['haversine', 'loadAndFilterPoints', 'cabeceroGEOCOL', 'interpolarPunto', 'calculateDifferences', 'calculateLeastSquares'],
    { ejecutarDOMContentLoaded: true });
  const faltan = Object.entries(v).filter(([k, f]) => k !== '__ctx' && typeof f !== 'function').map(([k]) => k);
  if (faltan.length) {
    out.individual = 'ERROR: no se pudieron extraer de Nivelacion_gps.js: ' + faltan.join(', ');
  } else {
    for (const [nom, p] of Object.entries(PUNTOS)) {
      const cercanos = aplanar(await v.loadAndFilterPoints(p.phi, p.lambda, 'grids/nivelados.json'));
      const bases = cercanos.slice(0, 5);
      const r = {
        n_cercanos: cercanos.length,
        distancia_km_1: cercanos[0].distance,
        distancia_km_40: cercanos[cercanos.length - 1].distance,
        bases: bases.map(b => ({ nombre: b.name, lat: b.lat, lon: b.lon, hNivelada: b.hNivelada, hElipsoidal: b.hElipsoidal, distancia_km: b.distance })),
      };
      for (const modelo of ['GEOCOL2004', 'GEOCOL2023']) {
        r[modelo] = await intentar(async () => {
          const grid = await v.cabeceroGEOCOL(modelo);
          const N_P = v.interpolarPunto(grid, p.phi, p.lambda);
          const pts = bases.map(b => ({ ...b, ondulacion: v.interpolarPunto(grid, b.lat, b.lon) }));
          const dif = v.calculateDifferences({ hElipsoidal: p.h, ondulacion: N_P }, pts);
          const lsq = v.calculateLeastSquares(dif.deltaHGPSi, pts);
          const hCorr = pts.map((b, i) => b.hNivelada + lsq.L_corr[i]);
          const altura = hCorr.reduce((s, x) => s + x, 0) / hCorr.length;
          return aplanar({
            N_P, N_bases: pts.map(b => b.ondulacion),
            deltaHi: dif.deltaHi, deltaNi: dif.deltaNi, deltaHGPSi: dif.deltaHGPSi,
            C: Array.from(lsq.C, Number), W: lsq.W, V: lsq.V, L_corr: lsq.L_corr,
            altura_ortometrica: altura, altura_mostrada: Math.round(altura * 10) / 10,
          });
        });
      }
      out.individual[nom] = r;
    }
  }

  // Perfil: las dos bases niveladas más cercanas y tres objetivos entre ellas.
  const nivelados = JSON.parse(fs.readFileSync(path.join(srcDir, 'view/grids/nivelados.json'), 'utf8')).features;
  const valores = { 'modelo-grilla': 'geocol2004' };
  const ond = cargarVista(srcDir, 'view/controller/ondulacion.js', ['ondulacion_geoidal'], { valores });
  for (const [nom, p] of Object.entries(PUNTOS)) {
    out.perfil[nom] = await intentar(async () => {
      const ord = nivelados.map(f => ({
        name: f.properties.Nomenclatu, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
        hNivelada: f.properties.Altura_m_s, hElipsoidal: f.properties.Alt_Elipso,
      })).filter(b => [b.lat, b.lon, b.hNivelada, b.hElipsoidal].every(Number.isFinite))
        .map(b => ({ ...b, ondulacion: b.hElipsoidal - b.hNivelada, d: nivel.haversineKm(p.phi, p.lambda, b.lat, b.lon) }))
        .sort((a, b) => a.d - b.d || (a.name < b.name ? -1 : 1));
      const p1 = ord[0];
      const p2 = ord.find(b => nivel.haversineKm(p1.lat, p1.lon, b.lat, b.lon) > 0.5);
      for (const b of [p1, p2]) b.ondulacionModelo = (await ond.ondulacion_geoidal(b.lat, b.lon)).resultado;
      const objetivos = [];
      for (const [i, f] of [0.25, 0.5, 0.75].entries()) {
        const lat = p1.lat + f * (p2.lat - p1.lat), lon = p1.lon + f * (p2.lon - p1.lon);
        objetivos.push({
          id: `OBJ-${i + 1}`, latitud: lat, longitud: lon,
          alturaElipsoidal: p1.hElipsoidal + f * (p2.hElipsoidal - p1.hElipsoidal) + [1.234, -0.567, 2.345][i],
          alturaGeoidal: (await ond.ondulacion_geoidal(lat, lon)).resultado,
        });
      }
      const limpio = (r) => { const c = aplanar(r); if (c.memoria) delete c.memoria.metodologia; return c; };
      return {
        base_origen: p1.name, base_cierre: p2.name,
        proporcional: limpio(nivel.calcularPerfilNivelacion(p1, p2, objetivos)),
        proporcional_modelo_en_bases: limpio(nivel.calcularPerfilNivelacion(p1, p2, objetivos, { usarOndulacionModeloBases: true })),
        magna5: limpio(nivel.calcularPerfilNivelacionMagna5(p1, p2, objetivos)),
      };
    });
  }
  return out;
}

// ── 4. Problemas geodésicos directo e inverso ─────────────────────────────
async function geodesico(srcDir) {
  const { geod } = api(srcDir);
  const out = { inverso: {}, directo: {} };
  const noms = Object.keys(PUNTOS);
  for (let i = 0; i < noms.length; i++) {
    for (let j = 0; j < noms.length; j++) {
      if (i === j) continue;
      const a = PUNTOS[noms[i]], b = PUNTOS[noms[j]];
      out.inverso[`${noms[i]}→${noms[j]}`] = aplanar(await geod.problema_inverso_Vicenty(a.phi, a.lambda, b.phi, b.lambda));
    }
  }
  for (const [nom, az, s] of DIRECTOS) {
    const a = PUNTOS[nom];
    out.directo[`${nom} az=${az} s=${s}`] = aplanar(await geod.problema_directo_Vicenty(a.phi, a.lambda, az, s));
  }
  return out;
}

// ── 5. Velocidades (módulo individual) ────────────────────────────────────
async function velocidades(srcDir) {
  const v = cargarVista(srcDir, 'view/controller/velocidades.js', ['getVelocitiesFromFile']);
  const out = {};
  for (const m of MODELOS_VELOCIDAD) {
    for (const [nom, p] of Object.entries({ ...PUNTOS, nodo_exacto: { phi: 5, lambda: -74 } })) {
      out[`${m}/${nom}`] = await intentar(async () => {
        const r = await v.getVelocitiesFromFile(p.phi, p.lambda, m);
        if (!r || !r.velocities) return 'SIN DATOS';
        const nodos = {};
        for (const q of ['NO', 'NE', 'SO', 'SE']) {
          const c = r.cuadrantes[q];
          nodos[q] = c ? { vSN: c.vSN, vWE: c.vWE, distancia: c.distance } : null;
        }
        return aplanar({
          SN: r.velocities.velocitySN, WE: r.velocities.velocityWE,
          X: r.velocities.velocityX, Y: r.velocities.velocityY, Z: r.velocities.velocityZ, nodos,
        });
      });
    }
  }
  return out;
}

// ── 6. Cambio de época (individual y masivo) ──────────────────────────────
async function cambioEpoca(srcDir) {
  const out = { individual: {}, masivo: {} };
  const ind = cargarVista(srcDir, 'view/controller/Cambio_epoca.js',
    ['elipsoidalToCartesian', 'realizarCambioDeEpocaPorModelos', 'parseFechaCalendario']);
  const mas = cargarVista(srcDir, 'view/controller/cambio_epoca_masivo.js',
    ['elipsoidalToCartesian', 'realizarCambioDeEpocaPorModelos', 'parseFechaCalendario', 'geocentricToEllipsoidal'],
    { ejecutarDOMContentLoaded: true });
  for (const [nom, p] of Object.entries(PUNTOS)) {
    for (const [fi, fd] of CASOS_EPOCA) {
      const clave = `${nom} ${fi}→${fd}`;
      out.individual[clave] = await intentar(async () => {
        const { X, Y, Z } = ind.elipsoidalToCartesian(p.phi, p.lambda, p.h);
        const r = await ind.realizarCambioDeEpocaPorModelos(ind.parseFechaCalendario(fi), ind.parseFechaCalendario(fd), p.phi, p.lambda, X, Y, Z);
        if (!r) return 'SIN RESULTADO';
        return aplanar({ X: r.coordX, Y: r.coordY, Z: r.coordZ, lat: r.lat, lon: r.lon, h: r.h });
      });
      out.masivo[clave] = await intentar(async () => {
        if (typeof mas.realizarCambioDeEpocaPorModelos !== 'function') throw new Error('no se pudo extraer realizarCambioDeEpocaPorModelos de cambio_epoca_masivo.js');
        const { X, Y, Z } = mas.elipsoidalToCartesian(p.phi, p.lambda, p.h);
        const r = await mas.realizarCambioDeEpocaPorModelos(mas.parseFechaCalendario(fi), mas.parseFechaCalendario(fd), p.phi, p.lambda, X, Y, Z);
        if (!r) return 'SIN RESULTADO';
        const tramos = (r.tramos || []).map(t => (t && t.modelo ? (t.modelo.nombre || t.modelo) : null)).filter(Boolean);
        return aplanar({ X: r.coordX, Y: r.coordY, Z: r.coordZ, n_tramos: (r.tramos || []).length, modelos: tramos.join(' | ') });
      });
    }
  }
  return out;
}

// ── 7. Transformación entre realizaciones ITRF ────────────────────────────
async function itrf(srcDir) {
  const { coord_curvilineas: CC, conv } = api(srcDir);
  const v = cargarVista(srcDir, ['view/controller/itrf_transformations.js', 'view/controller/INDIVIDUAL_ITRF.js'],
    ['applyTransformation', 'calcularVectorTransformacion']);
  const out = { parametros: aplanar(v.__ctx.ITRF_TRANSFORMATIONS.parameters), puntos: {} };
  const pares = [];
  for (const a of ITRF_ANTIGUOS) { pares.push([a, 'ITRF2014']); pares.push([a, 'ITRF2020']); }
  pares.push(['ITRF2014', 'ITRF2020'], ['ITRF2020', 'ITRF2014']);
  for (const [nom, p] of Object.entries(PUNTOS)) {
    const g = await conv.curvilineas_a_geocentricas(new CC(p.phi, p.lambda, p.h), 'MAGNA-SIRGAS');
    const r = { entrada: { X: g.X, Y: g.Y, Z: g.Z } };
    for (const [a, b] of pares) {
      // Modelo de 14 parámetros (Tabla 2, artículo 7.0.1): época de la coordenada 2018,0.
      const t = v.applyTransformation(a, b, g.X, g.Y, g.Z, 2018.0);
      if (!t) { r[`${a}→${b}`] = 'SIN TRANSFORMACIÓN'; continue; }
      const [X, Y, Z] = Array.from(t.result);
      r[`${a}→${b}`] = { X, Y, Z };
      if (nom === 'bogota' && typeof v.calcularVectorTransformacion === 'function') {
        r[`${a}→${b}`].vector = aplanar(v.calcularVectorTransformacion(g.X, g.Y, g.Z, X, Y, Z));
      }
    }
    out.puntos[nom] = r;
  }
  return out;
}

const MODULOS = { conversion, ondulacion, nivelacion, geodesico, velocidades, cambio_epoca: cambioEpoca, itrf };

// Tolerancias explícitas por tipo de magnitud (primera regla que coincida con
// la ruta del valor). Las rutas son del tipo «puntos.MAGNA-SIRGAS/bogota.utm.directa.norte».
const TOLERANCIAS = [
  { patron: /(^|\.)(phi|lambda|lat|lon|latitud|longitud|longitud_real|latitud_real|phi2|lambda2|a12|a21|azimut|latNorte|latSur|lonOeste|lonEste|meridiano_central)$/, tol: 1e-9, unidad: '°' },
  { patron: /(^|\.)(SN|WE|vSN|vWE)$/, tol: 1e-9, unidad: 'm/año' },
  { patron: /Velogrid.*\.(X|Y|Z)$/, tol: 1e-9, unidad: 'm/año' },
  { patron: /(^|\.)(t|u|k|rx|ry|rz|d)$/, tol: 1e-12, unidad: '' },
  { patron: /distanc|distTotalKm|_km/i, tol: 1e-9, unidad: 'km' },
  { patron: /./, tol: 1e-6, unidad: 'm' },
];

function toleranciaPara(ruta) {
  return TOLERANCIAS.find(t => t.patron.test(ruta));
}

module.exports = {
  PUNTOS, SISTEMAS, ORIGENES_GK, ORIGEN_CARTESIANO, MODELOS_VELOCIDAD, CASOS_EPOCA, ITRF_ANTIGUOS, DIRECTOS,
  MODULOS, TOLERANCIAS, toleranciaPara, api,
};
