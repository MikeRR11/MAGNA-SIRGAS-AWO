// Ondulación geoidal / anomalía de altura por interpolación bilineal en las
// grillas de la app, con la grilla en memoria (se lee una sola vez por modelo).
//
// Misma interpolación que el módulo «Ondulación Geoidal»
// (src/view/controller/ondulacion.js, interpolacion_bilineal), que coincide
// con el Fundamento Matemático de MAGNA-SIRGAS PRO 7, p. 20:
//   Np = (1−t)(1−v)N_NW + t(1−v)N_SW + t·v·N_SE + (1−t)v·N_NE
// Según el mismo documento (p. 19): GEOCOL2004 es una grilla de ondulación
// geoidal N (nodos cada 2′) y QGeoidCOL2023 una grilla cuasigeoidal de
// anomalía de altura ζ (nodos cada 5′). Por eso h − N es altura ortométrica
// con GEOCOL2004 y h − ζ es altura normal con QGeoidCOL2023.
const fs = require('fs');
const path = require('path');

const MODELOS = {
  QGeoidCOL2023: {
    archivo: 'Gravimetric_QGeoidCOL2023.txt',
    simbolo: 'ζ',
    magnitud: 'Anomalía de altura',
    altura: 'Altura normal',
  },
  GEOCOL2004: {
    archivo: 'Geocol2004.txt',
    simbolo: 'N',
    magnitud: 'Ondulación geoidal',
    altura: 'Altura ortométrica',
  },
};
const MODELO_DEFECTO = 'QGeoidCOL2023';

const cache = new Map();

function rutaGrilla(archivo) {
  const ruta = path.join(__dirname, '..', 'view', 'grids', archivo);
  // En la app empaquetada los archivos pueden quedar fuera del asar.
  if (!fs.existsSync(ruta) && ruta.includes(`${path.sep}app.asar${path.sep}`)) {
    return ruta.replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`);
  }
  return ruta;
}

function cargarGrilla(modelo) {
  if (cache.has(modelo)) return cache.get(modelo);
  const def = MODELOS[modelo];
  if (!def) throw new Error(`Modelo geoidal desconocido: ${modelo}`);
  const lineas = fs.readFileSync(rutaGrilla(def.archivo), 'utf8')
    .trim().split(/\r?\n/).filter(l => l.trim() !== '');
  const h = lineas[0].trim().split(/\s+/).map(Number);
  const grilla = lineas.slice(1).map(l => l.trim().split(/\s+/).map(Number));
  const datos = {
    minLatitud: h[0], maxLatitud: h[1], minLongitud: h[2], maxLongitud: h[3],
    incrementoLat: h[4], incrementoLon: h[5], grilla,
  };
  cache.set(modelo, datos);
  return datos;
}

// Devuelve { valor, modelo, ... } o { fueraDeGrilla: true, cobertura } si el
// punto no está cubierto. Nunca extrapola.
function ondulacion(latitud, longitud, modelo = MODELO_DEFECTO) {
  const def = MODELOS[modelo];
  const d = cargarGrilla(modelo);
  const cobertura = { minLat: d.minLatitud, maxLat: d.maxLatitud, minLon: d.minLongitud, maxLon: d.maxLongitud };
  const dentro = latitud >= d.minLatitud && latitud <= d.maxLatitud
    && longitud >= d.minLongitud && longitud <= d.maxLongitud;
  if (!dentro) return { fueraDeGrilla: true, modelo, ...def, cobertura };

  const nFilas = d.grilla.length;
  const nCols = d.grilla[0].length;
  // En el borde sur/este se usa la última celda (antes daba NaN).
  const i = Math.min(Math.floor((d.maxLatitud - latitud) / d.incrementoLat), nFilas - 2);
  const j = Math.min(Math.floor((longitud - d.minLongitud) / d.incrementoLon), nCols - 2);

  const latNorte = d.maxLatitud - i * d.incrementoLat;
  const latSur = latNorte - d.incrementoLat;
  const lonOeste = d.minLongitud + j * d.incrementoLon;
  const lonEste = lonOeste + d.incrementoLon;
  const NO = d.grilla[i][j], NE = d.grilla[i][j + 1];
  const SO = d.grilla[i + 1][j], SE = d.grilla[i + 1][j + 1];
  if (![NO, NE, SO, SE].every(Number.isFinite)) return { fueraDeGrilla: true, modelo, ...def, cobertura };

  const t = (latNorte - latitud) / (latNorte - latSur);
  const u = (longitud - lonOeste) / (lonEste - lonOeste);
  const valor = (1 - t) * (1 - u) * NO +
                (1 - t) * u * NE +
                t * (1 - u) * SO +
                t * u * SE;
  return { valor, modelo, ...def, nodos: { NO, NE, SO, SE }, t, u };
}

module.exports = { ondulacion, cargarGrilla, MODELOS, MODELO_DEFECTO };
