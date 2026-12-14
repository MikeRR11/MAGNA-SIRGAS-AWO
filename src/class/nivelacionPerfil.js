'use strict';
// Ajuste de perfil de nivelación GNSS entre dos puntos base conocidos (origen p1,
// cierre p2), con distribución proporcional del error de cierre sobre la línea
// p1→p2. Cada punto objetivo se calcula de forma independiente y directa contra
// p1 — no depende del orden del arreglo de entrada ni del orden en que se
// seleccionaron las bases en el mapa.
//
// Bug corregido (auditoría junio 2026): la versión anterior encadenaba deltas de
// forma posicional (arreglo.forEach con un acumulador "dhgAnterior") y luego
// insertaba el punto de cierre (p2) al final del arreglo YA ordenado por
// distancia. Si algún punto objetivo estaba más lejos de p1 que p2, la posición
// de p2 en el arreglo no coincidía con su distancia real, y su incremento se
// calculaba contra el punto equivocado. Ese salto artificial contaminaba la suma
// total (sumaDelta), inflaba el error de cierre en cientos de metros, y ese error
// se repartía proporcionalmente a TODOS los puntos del perfil. Además, el punto
// de cierre se recalculaba como si fuera un objetivo (perdiendo su altura
// conocida) y el punto de origen nunca se incluía en la salida.

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ΔH_GPS de un punto respecto al origen p1: diferencia de alturas elipsoidales
// menos diferencia de ondulaciones geoidales. H = h - N, así que
// H_punto - H_p1 = (h_punto - h_p1) - (N_punto - N_p1).
function deltaHGps(punto, p1) {
  const Dh = punto.alturaElipsoidal - p1.hElipsoidal;
  const DN = punto.alturaGeoidal - p1.ondulacion;
  return Dh - DN;
}

function redondearDecimales(valor, decimales) {
  const factor = 10 ** decimales;
  const entero = Math.floor(valor);
  const fraccion = Math.round((valor - entero) * factor) / factor;
  return entero + fraccion;
}

function identidad(n) {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
  );
}

function matrizColumna(valores) {
  return valores.map(v => [v]);
}

function construirMemoriaMetodologicaPerfil({
  tramo,
  incrementos,
  diferenciaConocida,
  sumaIncrementos,
  errorCierre,
  correccionPorTramo,
  incrementosCorregidos,
  alturaOrigen,
}) {
  const n = incrementos.length;
  const B = [Array.from({ length: n }, () => 1)];
  const P = identidad(n);
  const BT = B[0].map(v => [v]);
  const BP = B.map(row => row.slice());
  const BPBT = [[n]];
  const invBPBT = [[1 / n]];
  const L = matrizColumna(incrementos);
  const C = [[diferenciaConocida]];
  const BL = [[sumaIncrementos]];
  const W = [[errorCierre]];
  const V = matrizColumna(Array.from({ length: n }, () => correccionPorTramo));
  const LMasVExacto = incrementos.map(v => v + correccionPorTramo);
  const LEstrella = matrizColumna(incrementosCorregidos);

  let altura = alturaOrigen;
  const alturas = incrementosCorregidos.map(v => {
    altura += v;
    return redondearDecimales(altura, 3);
  });

  return {
    tipo: 'AJUSTE_CONDICION_CIERRE_PERFIL',
    explicacionB: 'Para este perfil lineal, cada observacion L_i es un incremento altimetrico consecutivo. La condicion de cierre exige que la suma de todos los incrementos corregidos sea igual a C = H_cierre - H_origen; por eso B tiene una sola fila con coeficiente 1 para cada tramo.',
    ids: tramo.map(p => p.id),
    C,
    L,
    B,
    P,
    BT,
    BP,
    BPBT,
    invBPBT,
    BL,
    W,
    V,
    LMasVExacto: matrizColumna(LMasVExacto),
    LEstrella,
    cierreAjustado: [[incrementosCorregidos.reduce((s, v) => s + v, 0)]],
    alturas,
  };
}

function validarBase(p, etiqueta) {
  if (!p) throw new Error(`Falta el punto base de ${etiqueta}.`);
  const campos = [p.hElipsoidal, p.hNivelada, p.ondulacion, p.lat, p.lon];
  if (campos.some(v => typeof v !== 'number' || isNaN(v))) {
    throw new Error(`El punto base de ${etiqueta} (${p.name || '?'}) tiene datos inválidos.`);
  }
}

function normalizarId(valor) {
  return String(valor || '').trim().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function objetivoCoincideConBase(punto, base) {
  if (!punto || !base) return false;
  if (normalizarId(punto.id) && normalizarId(punto.id) === normalizarId(base.name)) return true;
  return Math.abs(punto.latitud - base.lat) < 1e-6
    && Math.abs(punto.longitud - base.lon) < 1e-6
    && Math.abs(punto.alturaElipsoidal - base.hElipsoidal) < 0.005;
}

function filtrarObjetivosSinBases(targets, p1, p2) {
  return (targets || []).filter(p =>
    !objetivoCoincideConBase(p, p1) && !objetivoCoincideConBase(p, p2));
}

/**
 * @param {{name:string,lat:number,lon:number,hNivelada:number,hElipsoidal:number,ondulacion:number,ondulacionModelo?:number}} p1 Base de origen
 * @param {{name:string,lat:number,lon:number,hNivelada:number,hElipsoidal:number,ondulacion:number,ondulacionModelo?:number}} p2 Base de cierre
 * @param {Array<{id:string,latitud:number,longitud:number,alturaElipsoidal:number,alturaGeoidal:number}>} targets Puntos objetivo
 * @param {{usarOndulacionModeloBases?:boolean, limitarCorreccionCierre?:boolean}} opciones Opciones de compatibilidad
 * @returns {{bases: object[], objetivos: object[], errorCierre: number, distTotalKm: number}}
 */
function calcularPerfilNivelacion(p1, p2, targets, opciones = {}) {
  validarBase(p1, 'origen');
  validarBase(p2, 'cierre');

  const usarModeloBases = opciones.usarOndulacionModeloBases === true;
  const limitarCorreccionCierre = opciones.limitarCorreccionCierre !== false;
  const nBase = p => {
    if (usarModeloBases && typeof p.ondulacionModelo === 'number' && !isNaN(p.ondulacionModelo)) {
      return p.ondulacionModelo;
    }
    return p.ondulacion;
  };
  const p1Calc = { ...p1, ondulacion: nBase(p1) };
  const p2Calc = { ...p2, ondulacion: nBase(p2) };

  const puntosValidos = filtrarObjetivosSinBases(targets, p1, p2).filter(p =>
    !isNaN(p.alturaElipsoidal) && !isNaN(p.alturaGeoidal));
  if (puntosValidos.length === 0) {
    throw new Error('No hay puntos objetivo válidos (verifique Latitud/Longitud/Altura_Elipsoidal en el archivo).');
  }

  const distTotalKm = haversineKm(p1.lat, p1.lon, p2.lat, p2.lon);
  if (distTotalKm <= 0) {
    throw new Error('Los puntos base de origen y cierre coinciden; no es posible distribuir el error de cierre.');
  }

  // Discrepancia entre la diferencia de alturas niveladas CONOCIDAS de las bases
  // y la diferencia GPS-derivada (aplicando la misma fórmula directa que a
  // cualquier objetivo, evaluada en p2).
  const dhGpsP2 = deltaHGps({ alturaElipsoidal: p2.hElipsoidal, alturaGeoidal: p2Calc.ondulacion }, p1Calc);
  const diferenciaConocida = p2.hNivelada - p1.hNivelada;
  const errorCierre = diferenciaConocida - dhGpsP2;

  const objetivos = puntosValidos.map(punto => {
    const distP1Km = haversineKm(p1.lat, p1.lon, punto.latitud, punto.longitud);
    const dhGps = deltaHGps(punto, p1Calc);
    const fraccion = distP1Km / distTotalKm;
    const fraccionCorreccion = limitarCorreccionCierre
      ? Math.max(0, Math.min(1, fraccion))
      : fraccion;
    const correccion = errorCierre * fraccionCorreccion;
    const alturaGNSS = p1.hNivelada + dhGps + correccion;
    return {
      id: punto.id,
      latitud: punto.latitud,
      longitud: punto.longitud,
      alturaElipsoidal: punto.alturaElipsoidal,
      ondulacionN: punto.alturaGeoidal,
      distanciaP1Km: distP1Km,
      correccionCierre: correccion,
      // Punto más lejano de p1 que el propio punto de cierre: fuera de la línea
      // cerrada, por lo que la corrección es una extrapolación, no una interpolación.
      fueraDeLinea: fraccion > 1,
      alturaGNSS,
    };
  });

  const bases = [
    {
      id: p1.name, latitud: p1.lat, longitud: p1.lon,
      alturaElipsoidal: p1.hElipsoidal, ondulacionN: p1Calc.ondulacion,
      distanciaP1Km: 0, tipo: 'BASE (origen)', alturaGNSS: p1.hNivelada,
    },
    {
      id: p2.name, latitud: p2.lat, longitud: p2.lon,
      alturaElipsoidal: p2.hElipsoidal, ondulacionN: p2Calc.ondulacion,
      distanciaP1Km: distTotalKm, tipo: 'BASE (cierre)', alturaGNSS: p2.hNivelada,
    },
  ];

  return { bases, objetivos, errorCierre, distTotalKm };
}

function normalizarNModelo(p) {
  if (typeof p.ondulacionModelo === 'number' && !isNaN(p.ondulacionModelo)) {
    return p.ondulacionModelo;
  }
  return p.ondulacion;
}

/**
 * Replica el cálculo de MAGNA-SIRGAS 5 para nivelación GPS por perfil.
 *
 * La sección se calcula en el orden del archivo CSV: objetivos + base de cierre.
 * MAGNA 5 redondea las ondulaciones a 0.1 m, arma incrementos consecutivos,
 * reparte el error de cierre uniformemente entre todos los tramos, redondea cada
 * incremento corregido a 0.001 m y acumula alturas desde la base de origen.
 */
function calcularPerfilNivelacionMagna5(p1, p2, targets) {
  validarBase(p1, 'origen');
  validarBase(p2, 'cierre');

  const puntosValidos = filtrarObjetivosSinBases(targets, p1, p2).filter(p =>
    !isNaN(p.alturaElipsoidal) && !isNaN(p.alturaGeoidal));
  if (puntosValidos.length === 0) {
    throw new Error('No hay puntos objetivo válidos (verifique Latitud/Longitud/Altura_Elipsoidal en el archivo).');
  }

  const distTotalKm = haversineKm(p1.lat, p1.lon, p2.lat, p2.lon);
  if (distTotalKm <= 0) {
    throw new Error('Los puntos base de origen y cierre coinciden; no es posible distribuir el error de cierre.');
  }

  const nP1 = redondearDecimales(normalizarNModelo(p1), 1);
  const nP2 = redondearDecimales(normalizarNModelo(p2), 1);
  const tramo = [
    ...puntosValidos.map(p => ({ ...p, _esCierre: false })),
    {
      id: p2.name,
      latitud: p2.lat,
      longitud: p2.lon,
      alturaElipsoidal: p2.hElipsoidal,
      alturaGeoidal: nP2,
      _esCierre: true,
    },
  ];

  const relativos = tramo.map(punto => {
    const nPunto = redondearDecimales(punto.alturaGeoidal, 1);
    return redondearDecimales(
      (punto.alturaElipsoidal - p1.hElipsoidal) - (nPunto - nP1),
      3
    );
  });

  const incrementos = relativos.map((valor, i) =>
    i === 0 ? valor : redondearDecimales(valor - relativos[i - 1], 3)
  );
  const diferenciaConocida = redondearDecimales(p2.hNivelada - p1.hNivelada, 3);
  const sumaIncrementos = incrementos.reduce((s, v) => s + v, 0);
  const errorCierre = diferenciaConocida - sumaIncrementos;
  const correccionPorTramo = errorCierre / incrementos.length;
  const incrementosCorregidos = incrementos.map(v =>
    redondearDecimales(v + correccionPorTramo, 3)
  );
  const memoriaMetodologica = construirMemoriaMetodologicaPerfil({
    tramo,
    incrementos,
    diferenciaConocida,
    sumaIncrementos,
    errorCierre,
    correccionPorTramo,
    incrementosCorregidos,
    alturaOrigen: p1.hNivelada,
  });

  let alturaAcumulada = p1.hNivelada;
  const objetivos = [];
  const tramosMemoria = [];
  tramo.forEach((punto, i) => {
    const nPunto = redondearDecimales(punto.alturaGeoidal, 1);
    alturaAcumulada += incrementosCorregidos[i];
    const distanciaP1Km = haversineKm(p1.lat, p1.lon, punto.latitud, punto.longitud);
    tramosMemoria.push({
      orden: i + 1,
      id: punto.id,
      tipo: punto._esCierre ? 'BASE (cierre)' : 'OBJETIVO',
      latitud: punto.latitud,
      longitud: punto.longitud,
      alturaElipsoidal: punto.alturaElipsoidal,
      ondulacionModelo: punto.alturaGeoidal,
      ondulacionRedondeada: nPunto,
      deltaHRelativo: relativos[i],
      incrementoGPS: incrementos[i],
      correccionTramo: correccionPorTramo,
      incrementoCorregido: incrementosCorregidos[i],
      alturaAcumulada,
      distanciaP1Km,
      fueraDeLinea: distanciaP1Km > distTotalKm,
    });
    if (punto._esCierre) return;

    objetivos.push({
      id: punto.id,
      latitud: punto.latitud,
      longitud: punto.longitud,
      alturaElipsoidal: punto.alturaElipsoidal,
      ondulacionN: redondearDecimales(punto.alturaGeoidal, 1),
      distanciaP1Km,
      correccionCierre: correccionPorTramo * (i + 1),
      incrementoCorregido: incrementosCorregidos[i],
      fueraDeLinea: distanciaP1Km > distTotalKm,
      alturaGNSS: alturaAcumulada,
    });
  });

  const bases = [
    {
      id: p1.name, latitud: p1.lat, longitud: p1.lon,
      alturaElipsoidal: p1.hElipsoidal, ondulacionN: nP1,
      distanciaP1Km: 0, tipo: 'BASE (origen)', alturaGNSS: p1.hNivelada,
    },
    {
      id: p2.name, latitud: p2.lat, longitud: p2.lon,
      alturaElipsoidal: p2.hElipsoidal, ondulacionN: nP2,
      distanciaP1Km: distTotalKm, tipo: 'BASE (cierre)', alturaGNSS: p2.hNivelada,
    },
  ];

  return {
    bases,
    objetivos,
    errorCierre,
    distTotalKm,
    correccionPorTramo,
    incrementos,
    incrementosCorregidos,
    memoria: {
      modelo: 'MAGNA5_COMPATIBLE',
      nP1,
      nP2,
      diferenciaConocida,
      sumaIncrementos,
      errorCierre,
      correccionPorTramo,
      numeroTramos: incrementos.length,
      relativos,
      incrementos,
      incrementosCorregidos,
      tramos: tramosMemoria,
      metodologia: memoriaMetodologica,
    },
  };
}

module.exports = {
  calcularPerfilNivelacion,
  calcularPerfilNivelacionMagna5,
  haversineKm,
  deltaHGps,
  redondearDecimales,
};
