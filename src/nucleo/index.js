// Núcleo de cálculo de MAGNA-SIRGAS AWO como biblioteca pura (sin DOM).
// Se puede usar desde la interfaz (Electron) o desde Node:
//
//   const nucleo = require('./src/nucleo');
//   const on = await nucleo.origen.origen_nacional('MAGNA-SIRGAS');
//   const p = await nucleo.conversion.curvilineas_a_planas(new nucleo.CoordCurvilineas(4.6, -74.08, 2600), on, 'MAGNA-SIRGAS');
//
// Módulos:
//   formato      presentación y lectura de números (pantalla / Excel)
//   conversion   curvilíneas ↔ planas (ON, GK, UTM), cartesianas, geocéntricas
//   origen       parámetros de Origen Nacional, Gauss-Krüger y UTM (sqlite)
//   geoide       ondulación / anomalía de altura (GEOCOL2004, QGeoidCOL2023)
//   geodesico    Vincenty directo e inverso
//   epoca        velocidades VEMOS y cambio de época
//   itrf         transformaciones entre realizaciones ITRF (Helmert)
//   datum        transformación Bogotá ↔ MAGNA-SIRGAS por regiones del IGAC
//   nivelacion   nivelación GNSS por perfil
// Los parámetros (elipsoides, orígenes) se leen de src/db/*.db3 con node:sqlite.
module.exports = {
  formato: require('../class/formato.js'),
  conversion: require('../controller/conversion_coordenadas.js'),
  origen: require('../controller/origen.js'),
  geoide: require('../controller/geoide.js'),
  geodesico: require('../controller/calculo_geodesico.js'),
  epoca: require('./epoca.js'),
  itrf: require('./itrf.js'),
  datum: require('./datum.js'),
  todos: require('./todos.js'),
  nivelacion: require('../class/nivelacionPerfil.js'),
  CoordCurvilineas: require('../class/coord_curvilineas.js'),
  CoordPlanas: require('../class/coord_planas.js'),
  CoordGeocentricas: require('../class/coord_geocentricas.js'),
};
