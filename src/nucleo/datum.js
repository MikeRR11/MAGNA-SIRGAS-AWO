// Núcleo: transformación de datum Bogotá ↔ MAGNA-SIRGAS (biblioteca pura, sin DOM).
//
// Fuente de los parámetros: las 8 regiones de transformación del IGAC (R1–R8) con
// Molodensky-Badekas de 7 parámetros (traslación, escala, rotaciones y punto central),
// tal como vienen en src/data/Bogota/Regiones.geojson y src/data/Magna/Regiones.geojson
// (polígonos de cada región en cada datum). Son idénticos a la tabla «regiones» de la
// base y al archivo magna5_regiones_transformacion.json de la versión 7.0.1 del equipo
// de geodesia. La fórmula (convención de rotación) es la de esa versión 7.0.1.
// NO figura en el Fundamento Matemático (artículo 7.0.1): ver DOCUMENTACION.md y
// tests/HALLAZGOS.md (A-01, D-01 a D-04).
//
// Reglas (decisiones documentadas, ver tests/HALLAZGOS.md):
//   - Región: la del polígono que contiene el punto en su datum de partida (los
//     polígonos del IGAC no se solapan). La 7.0.1 usaba rectángulos (bbox) y en
//     los solapes ganaba el primero de la lista.
//   - Fuera de todos los polígonos (mar, fronteras): la región del polígono más
//     cercano, y el resultado lo dice (dentroDeRegion = false, distanciaKm).
//   - deltaGrid (DeltaLat/DeltaLon por región) no se usa: es un corrimiento
//     constante más burdo que la transformación de 7 parámetros (ver HALLAZGOS D-03).
//   - Precisión: del orden del metro (transformación regional), no centimétrica.
const fs = require('fs');
const path = require('path');
const coord_curvilineas = require('../class/coord_curvilineas.js');
const coord_geocentricas = require('../class/coord_geocentricas.js');
const { curvilineas_a_geocentricas, geocentricas_a_curvilineas } = require('../controller/conversion_coordenadas.js');

const PRECISION_TEXTO = 'Transformación regional de 7 parámetros (IGAC): exactitud del orden del metro, no centimétrica. ' +
  'La altura transformada solo es válida si la de partida es elipsoidal en su datum (en datum Bogotá suele ser ortométrica).';

function normalizarSistema(s) {
  const v = String(s || '').trim().toUpperCase();
  return v.includes('BOGOT') ? 'BOGOTÁ' : 'MAGNA-SIRGAS';
}

// Regiones con sus polígonos en cada datum (se leen una vez).
let regiones = null;
function cargarRegiones() {
  if (regiones) return regiones;
  const leer = (carpeta) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', carpeta, 'Regiones.geojson'), 'utf8'));
  const porNombre = {};
  for (const [sistema, carpeta] of [['BOGOTÁ', 'Bogota'], ['MAGNA-SIRGAS', 'Magna']]) {
    for (const f of leer(carpeta).features) {
      const p = f.properties;
      const r = porNombre[p.ZONA_TRANS] || (porNombre[p.ZONA_TRANS] = {
        nombre: p.ZONA_TRANS,
        traslacion: { dx: p.DeltaX, dy: p.DeltaY, dz: p.DeltaZ },
        escala: p.FactorE,
        rotacion: { rx: p.RX, ry: p.RY, rz: p.RZ },
        centro: { X: p.X0, Y: p.Y0, Z: p.Z0 },
        deltaGrid: { latSeconds: p.DeltaLat, lonSeconds: p.DeltaLon },
        poligonos: { 'BOGOTÁ': [], 'MAGNA-SIRGAS': [] },
      });
      const geom = f.geometry;
      const polis = geom.type === 'MultiPolygon' ? geom.coordinates : [geom.coordinates];
      r.poligonos[sistema].push(...polis);
    }
  }
  regiones = Object.values(porNombre).sort((a, b) => a.nombre.localeCompare(b.nombre));
  return regiones;
}

function enAnillo(lon, lat, anillo) {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
    if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / (yj - yi) + xi)) dentro = !dentro;
  }
  return dentro;
}
function enPoligono(lon, lat, poli) {
  return enAnillo(lon, lat, poli[0]) && !poli.slice(1).some(h => enAnillo(lon, lat, h));
}
// Distancia aproximada (km) de un punto al borde de un polígono (plano local).
function distanciaKm(lon, lat, poli) {
  const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57;
  let min = Infinity;
  for (const anillo of poli) {
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const ax = (anillo[j][0] - lon) * kx, ay = (anillo[j][1] - lat) * ky;
      const bx = (anillo[i][0] - lon) * kx, by = (anillo[i][1] - lat) * ky;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
      min = Math.min(min, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return min;
}

// Región para un punto (φ, λ en grados) expresado en el datum «sistema».
function buscarRegion(phi, lambda, sistema) {
  const s = normalizarSistema(sistema);
  const lista = cargarRegiones();
  const r = lista.find(reg => reg.poligonos[s].some(p => enPoligono(lambda, phi, p)));
  if (r) return { region: r, dentroDeRegion: true, distanciaKm: 0 };
  let mejor = null, dmin = Infinity;
  for (const reg of lista) for (const p of reg.poligonos[s]) {
    const d = distanciaKm(lambda, phi, p);
    if (d < dmin) { dmin = d; mejor = reg; }
  }
  return { region: mejor, dentroDeRegion: false, distanciaKm: dmin };
}

// Molodensky-Badekas en geocéntricas. sentido: true = Bogotá → MAGNA-SIRGAS.
function transformarGeocentricas(c, region, bogotaAMagna) {
  const o = region.centro, t = region.traslacion, s = region.escala;
  const { rx, ry, rz } = region.rotacion;
  const d = { X: c.X - o.X, Y: c.Y - o.Y, Z: c.Z - o.Z };
  if (bogotaAMagna) {
    const r = { X: d.X + rz * d.Y - ry * d.Z, Y: -rz * d.X + d.Y + rx * d.Z, Z: ry * d.X - rx * d.Y + d.Z };
    return new coord_geocentricas(o.X + t.dx + (1 + s) * r.X, o.Y + t.dy + (1 + s) * r.Y, o.Z + t.dz + (1 + s) * r.Z);
  }
  // Sentido MAGNA → Bogotá: inversa EXACTA de la matriz de rotación. La 7.0.1 usa la
  // transpuesta (válida solo a primer orden), con un error de ida y vuelta que crece con
  // la distancia al centro de la región (hasta ~12 mm en la malla de Colombia).
  const q = [d.X - t.dx, d.Y - t.dy, d.Z - t.dz];
  const M = [[1, rz, -ry], [-rz, 1, rx], [ry, -rx, 1]];
  const r = resolver3(M, q);
  return new coord_geocentricas(o.X + r[0] / (1 + s), o.Y + r[1] / (1 + s), o.Z + r[2] / (1 + s));
}

// Resuelve M·x = b (3×3) por la regla de Cramer.
function resolver3(M, b) {
  const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(M);
  return [0, 1, 2].map(k => det(M.map((fila, i) => fila.map((v, j) => (j === k ? b[i] : v)))) / D);
}

// Curvilíneas (φ, λ, h) de un datum a otro. Devuelve { coord, region, dentroDeRegion,
// distanciaKm, precision }. Sin cambio de datum devuelve la misma coordenada.
// Más lejos que esto de todas las regiones no se transforma: la transformación del IGAC
// solo aplica en Colombia (decisión pendiente de confirmar: tests/HALLAZGOS.md, D-02).
const DISTANCIA_MAXIMA_KM = 100;

async function transformarCurvilineas(coord, sistemaOrigen, sistemaDestino) {
  const o = normalizarSistema(sistemaOrigen), d = normalizarSistema(sistemaDestino);
  if (o === d) return { coord, region: null, dentroDeRegion: true, distanciaKm: 0, precision: '' };
  if (!coord || !Number.isFinite(coord.phi) || !Number.isFinite(coord.lambda)) {
    throw new Error('Transformación de datum: la latitud y la longitud deben ser números.');
  }
  if (Math.abs(coord.phi) > 90 || Math.abs(coord.lambda) > 180) {
    throw new Error('Transformación de datum: latitud entre −90° y 90° y longitud entre −180° y 180°.');
  }
  const b = buscarRegion(coord.phi, coord.lambda, o);
  if (!b.region || b.distanciaKm > DISTANCIA_MAXIMA_KM) {
    throw new Error('El punto está a ' + Math.round(b.distanciaKm) + ' km de las regiones de transformación del IGAC: la transformación Bogotá ↔ MAGNA-SIRGAS solo aplica en Colombia.');
  }
  const geo = await curvilineas_a_geocentricas(new coord_curvilineas(coord.phi, coord.lambda, Number.isFinite(coord.h) ? coord.h : 0), o);
  const geoD = transformarGeocentricas(geo, b.region, o === 'BOGOTÁ');
  const cd = await geocentricas_a_curvilineas(geoD, d);
  return { coord: cd, region: b.region.nombre, dentroDeRegion: b.dentroDeRegion, distanciaKm: b.distanciaKm, precision: PRECISION_TEXTO };
}

// Texto para el usuario: región usada y precisión (y aviso fuera de región).
function textoRegion(r) {
  if (!r || !r.region) return '';
  const base = 'Región de transformación ' + r.region + '. ' + r.precision;
  return r.dentroDeRegion ? base
    : base + ' El punto está fuera de las regiones del IGAC (a ' + r.distanciaKm.toFixed(1).replace('.', ',') + ' km de la más cercana): se usa esa región y la precisión es menor.';
}

module.exports = { normalizarSistema, cargarRegiones, enPoligono, buscarRegion, transformarGeocentricas, transformarCurvilineas, textoRegion, PRECISION_TEXTO, DISTANCIA_MAXIMA_KM };
