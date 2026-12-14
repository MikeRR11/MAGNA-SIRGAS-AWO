// Un punto curvilíneo expresado en todos los sistemas planos y geocéntricos
// que maneja la app, con las MISMAS funciones que usan las pestañas de
// Conversión (curvilineas_a_planas, curvilineas_a_geocentricas, orígenes de
// src/controller/origen.js). No transforma datum: todo se calcula en el
// sistema de referencia indicado (MAGNA-SIRGAS o BOGOTÁ).
const coord_curvilineas = require('../class/coord_curvilineas.js');
const { curvilineas_a_planas, curvilineas_a_geocentricas } = require('../controller/conversion_coordenadas.js');
const { origen_nacional, gauss_kruger, origen_UTM } = require('../controller/origen.js');

// Meridianos centrales Gauss-Krüger (grados) por datum; franjas de ±1,5°.
const MERIDIANOS_GK = {
  'MAGNA-SIRGAS': [['Insular', -83.0775079166667], ['Oeste-oeste', -80.0775079166667], ['Oeste', -77.0775079166667],
    ['Central', -74.0775079166667], ['Este', -71.0775079166667], ['Este-este', -68.0775079166667]],
  'BOGOTÁ': [['Insular', -83.0809166666667], ['Oeste-oeste', -80.0809166666667], ['Oeste', -77.0809166666667],
    ['Central', -74.0809166666667], ['Este', -71.0809166666667], ['Este-este', -68.0809166666667]],
};

// Nombre del origen Gauss-Krüger que corresponde a la longitud (o null).
function nombreOrigenGauss(longitud, sistema = 'MAGNA-SIRGAS') {
  const hit = (MERIDIANOS_GK[sistema] || MERIDIANOS_GK['MAGNA-SIRGAS'])
    .find(([, m]) => longitud < m + 1.5 && longitud >= m - 1.5);
  return hit ? hit[0] : null;
}

// punto: { phi, lambda, h } en grados y metros. Con conAltura = false no se
// calculan geocéntricas (X, Y, Z dependen de h).
async function todosLosSistemas(punto, sistema = 'MAGNA-SIRGAS', { conAltura = true } = {}) {
  const h = Number.isFinite(punto.h) ? punto.h : 0;
  const cc = new coord_curvilineas(punto.phi, punto.lambda, h);

  const on = await curvilineas_a_planas(cc, await origen_nacional(sistema), sistema);

  const nombreGk = nombreOrigenGauss(cc.lambda, sistema);
  let gk = null;
  if (nombreGk) {
    const p = await curvilineas_a_planas(cc, await gauss_kruger(nombreGk, sistema), sistema);
    gk = { norte: p.norte, este: p.este, origen: nombreGk };
  }

  const ou = await origen_UTM(cc);
  const u = await curvilineas_a_planas(cc, ou, sistema);

  let geoc = null;
  if (conAltura) {
    const g = await curvilineas_a_geocentricas(cc, sistema);
    geoc = { X: g.X, Y: g.Y, Z: g.Z };
  }

  return {
    sistema,
    geograficas: { phi: cc.phi, lambda: cc.lambda, h: conAltura ? h : null },
    origenNacional: { norte: on.norte, este: on.este },
    gaussKruger: gk,
    utm: { norte: u.norte, este: u.este, zona: ou.nombre },
    geocentricas: geoc,
  };
}

module.exports = { todosLosSistemas, nombreOrigenGauss, MERIDIANOS_GK };
