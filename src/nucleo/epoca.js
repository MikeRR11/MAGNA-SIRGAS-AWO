// Núcleo de cálculo del cambio de época (biblioteca pura: sin DOM).
// Movido sin cambios numéricos desde src/view/controller/Cambio_epoca.js.
// La vista inyecta cómo leer la grilla (fetch) y cómo registrar el proceso
// (addLog); en Node se usan fs y un registro vacío.
//
// Nota: usa a y f de WGS84 (f = 1/298.257223563), no GRS80, tal como la
// versión publicada; la diferencia en f no afecta el cambio de época a
// nivel submilimétrico, pero se deja anotada para revisión del IGAC.
const fs = require('fs');
const path = require('path');
const { formatoNumero } = require('../class/formato.js');

// Lee una grilla relativa a src/view (p. ej. "grids/Velogrid2022.txt").
const cacheGrillas = new Map();
async function leerGrillaNode(archivo) {
    if (!cacheGrillas.has(archivo)) {
        cacheGrillas.set(archivo, fs.readFileSync(path.join(__dirname, '..', 'view', archivo), 'utf8'));
    }
    return cacheGrillas.get(archivo);
}
// CONSTANTES Y CONFIGURACIÓN DE MODELOS
const a = 6378137.0;
const f = 1 / 298.257223563;
const DECIMALES_RESULTADO_XYZ = 6;
const DECIMALES_RESULTADO_H = 6;

function parseFechaCalendario(valor) {
    const texto = String(valor || '').trim();
    const match = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return new Date(NaN);

    const anio = Number(match[1]);
    const mes = Number(match[2]);
    const dia = Number(match[3]);
    const fecha = new Date(anio, mes - 1, dia);

    if (
        fecha.getFullYear() !== anio ||
        fecha.getMonth() !== mes - 1 ||
        fecha.getDate() !== dia
    ) {
        return new Date(NaN);
    }

    return fecha;
}

const modelosVelocidad = [
    { nombre: "VEMOS 2022", inicio: parseFechaCalendario("2017-02-01"), fin: null, archivo: "grids/Velogrid2022.txt" },
    { nombre: "VEMOS 2017", inicio: parseFechaCalendario("2014-01-01"), fin: parseFechaCalendario("2017-01-28"), archivo: "grids/Velogrid2017.txt" },
    { nombre: "VEMOS 2015", inicio: parseFechaCalendario("2010-03-14"), fin: parseFechaCalendario("2015-04-11"), archivo: "grids/Velogrid2015.txt" },
    { nombre: "VEMOS 2009", inicio: parseFechaCalendario("2000-01-02"), fin: parseFechaCalendario("2009-06-30"), archivo: "grids/Velogrid2010.txt" },
    { nombre: "VEMOS 2003", inicio: null, fin: parseFechaCalendario("1999-12-31"), archivo: "grids/Velogrid2003.txt" }
];

// FUNCIONES DE CONVERSIÓN
function elipsoidalToCartesian(lat, lon, h = 0) {
    const e2 = 2 * f - f ** 2;
    const phi = (Math.PI / 180) * lat;
    const lambda = (Math.PI / 180) * lon;
    const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
    const X = (N + h) * Math.cos(phi) * Math.cos(lambda);
    const Y = (N + h) * Math.cos(phi) * Math.sin(lambda);
    const Z = ((1 - e2) * N + h) * Math.sin(phi);
    return { X, Y, Z };
}

function cartesianToEllipsoidal(X, Y, Z) {
    const e2 = 2 * f - f ** 2;
    const p = Math.sqrt(X * X + Y * Y);
    const lon = Math.atan2(Y, X);
    let lat = Math.atan2(Z, p * (1 - e2));
    for (let i = 0; i < 15; i++) {
        const sinLat = Math.sin(lat);
        const N = a / Math.sqrt(1 - e2 * sinLat * sinLat);
        const latNew = Math.atan2(Z + e2 * N * sinLat, p);
        if (Math.abs(latNew - lat) < 1e-12) break;
        lat = latNew;
    }
    const sinLat = Math.sin(lat);
    const cosLat = Math.cos(lat);
    const N = a / Math.sqrt(1 - e2 * sinLat * sinLat);
    const h = Math.abs(cosLat) > 1e-10 ? p / cosLat - N : Math.abs(Z) / Math.abs(sinLat) - N * (1 - e2);
    return { lat: lat * 180 / Math.PI, lon: lon * 180 / Math.PI, h };
}

function vincentyDistance(lat1, lon1, lat2, lon2) {
    const aV = 6378137.0, fV = 1 / 298.257223563, bV = aV * (1 - fV);
    const phi1 = lat1 * Math.PI / 180, phi2 = lat2 * Math.PI / 180;
    const L = (lon2 - lon1) * Math.PI / 180;
    const U1 = Math.atan((1 - fV) * Math.tan(phi1));
    const U2 = Math.atan((1 - fV) * Math.tan(phi2));
    let lambda = L, iterLimit = 100;
    let sinSigma, cosSigma, sigma, sinAlpha, cos2SigmaM, cosSqAlpha, lambdaP, cosLambda, sinLambda;
    do {
        sinLambda = Math.sin(lambda); cosLambda = Math.cos(lambda);
        sinSigma = Math.sqrt((Math.cos(U2)*sinLambda)**2 + (Math.cos(U1)*Math.sin(U2) - Math.sin(U1)*Math.cos(U2)*cosLambda)**2);
        if (sinSigma === 0) return 0;
        cosSigma = Math.sin(U1)*Math.sin(U2) + Math.cos(U1)*Math.cos(U2)*cosLambda;
        sigma = Math.atan2(sinSigma, cosSigma);
        sinAlpha = Math.cos(U1)*Math.cos(U2)*sinLambda/sinSigma;
        cosSqAlpha = 1 - sinAlpha**2;
        cos2SigmaM = cosSigma - 2*Math.sin(U1)*Math.sin(U2)/cosSqAlpha;
        if (isNaN(cos2SigmaM)) cos2SigmaM = 0;
        const C = fV/16*cosSqAlpha*(4 + fV*(4 - 3*cosSqAlpha));
        lambdaP = lambda;
        lambda = L + (1-C)*fV*sinAlpha*(sigma + C*sinSigma*(cos2SigmaM + C*cosSigma*(-1 + 2*cos2SigmaM**2)));
    } while (Math.abs(lambda - lambdaP) > 1e-12 && --iterLimit > 0);
    if (iterLimit === 0) return NaN;
    const uSq = cosSqAlpha*(aV**2 - bV**2)/(bV**2);
    const Ac = 1 + uSq/16384*(4096 + uSq*(-768 + uSq*(320 - 175*uSq)));
    const Bc = uSq/1024*(256 + uSq*(-128 + uSq*(74 - 47*uSq)));
    const dSig = Bc*sinSigma*(cos2SigmaM + Bc/4*(cosSigma*(-1 + 2*cos2SigmaM**2) - Bc/6*cos2SigmaM*(-3 + 4*sinSigma**2)*(-3 + 4*cos2SigmaM**2)));
    return bV * Ac * (sigma - dSig);
}

async function calculateVelocitiesNSWE(lat, lon, archivo, leerGrilla = leerGrillaNode) {
    const textData = await leerGrilla(archivo);
    const lines = textData.trim().split('\n');

    // Parse grid points, skip non-numeric header lines
    const puntos = [];
    for (const line of lines) {
        const parts = line.trim().split(';');
        if (parts.length < 4) continue;
        const pLat = parseFloat(parts[0]);
        const pLon = parseFloat(parts[1]);
        const vSN  = parseFloat(parts[2]);
        const vWE  = parseFloat(parts[3]);
        if (isNaN(pLat) || isNaN(pLon) || isNaN(vSN) || isNaN(vWE)) continue;
        puntos.push([pLat, pLon, vSN, vWE]);
    }

    if (puntos.length === 0) throw new Error("No se encontraron puntos válidos en la grilla.");

    // Derive grid step from unique sorted latitudes
    const latsU = [...new Set(puntos.map(p => p[0]))].sort((a, b) => a - b);
    const lonsU = [...new Set(puntos.map(p => p[1]))].sort((a, b) => a - b);
    if (latsU.length < 2 || lonsU.length < 2) throw new Error("Grilla insuficiente para interpolación.");

    const stepLat = Math.round((latsU[1] - latsU[0]) * 1e6) / 1e6;
    const stepLon = Math.round((lonsU[1] - lonsU[0]) * 1e6) / 1e6;

    // Build lookup map
    const map = new Map();
    for (const [pLat, pLon, vSN, vWE] of puntos) {
        map.set(`${pLat.toFixed(6)},${pLon.toFixed(6)}`, { vSN, vWE });
    }

    // Check exact match
    const keyExact = `${lat.toFixed(6)},${lon.toFixed(6)}`;
    if (map.has(keyExact)) {
        const v = map.get(keyExact);
        return { velocityNS: v.vSN, velocityWE: v.vWE };
    }

    // Find bounding cell corners
    const latS = Math.round(Math.floor(lat / stepLat) * stepLat * 1e6) / 1e6;
    const latN = Math.round((latS + stepLat) * 1e6) / 1e6;
    const lonW = Math.round(Math.floor(lon / stepLon) * stepLon * 1e6) / 1e6;
    const lonE = Math.round((lonW + stepLon) * 1e6) / 1e6;

    const pSO = map.get(`${latS.toFixed(6)},${lonW.toFixed(6)}`);
    const pSE = map.get(`${latS.toFixed(6)},${lonE.toFixed(6)}`);
    const pNO = map.get(`${latN.toFixed(6)},${lonW.toFixed(6)}`);
    const pNE = map.get(`${latN.toFixed(6)},${lonE.toFixed(6)}`);

    if (!pNO && !pNE && !pSO && !pSE) throw new Error(`Sin nodos de grilla para lat=${lat}, lon=${lon}`);

    // IDW with Vincenty distances — only available corners contribute
    const dNO = pNO ? vincentyDistance(lat, lon, latN, lonW) : null;
    const dNE = pNE ? vincentyDistance(lat, lon, latN, lonE) : null;
    const dSO = pSO ? vincentyDistance(lat, lon, latS, lonW) : null;
    const dSE = pSE ? vincentyDistance(lat, lon, latS, lonE) : null;

    let numSN = 0, numWE = 0, denom = 0;
    if (pNO && dNO && !isNaN(dNO)) { numSN += pNO.vSN/dNO; numWE += pNO.vWE/dNO; denom += 1/dNO; }
    if (pNE && dNE && !isNaN(dNE)) { numSN += pNE.vSN/dNE; numWE += pNE.vWE/dNE; denom += 1/dNE; }
    if (pSO && dSO && !isNaN(dSO)) { numSN += pSO.vSN/dSO; numWE += pSO.vWE/dSO; denom += 1/dSO; }
    if (pSE && dSE && !isNaN(dSE)) { numSN += pSE.vSN/dSE; numWE += pSE.vWE/dSE; denom += 1/dSE; }

    if (denom === 0) throw new Error(`IDW sin denominador para lat=${lat}, lon=${lon}`);
    return { velocityNS: numSN / denom, velocityWE: numWE / denom };
}

function convertVelocitiesToXYZ(velNS, velWE, lat, lon) {
    const phi = (Math.PI / 180) * lat;
    const oneSecond = 1 / 3600;
    const d = vincentyDistance(lat, lon, lat, lon + oneSecond);

    if (!Number.isFinite(d) || d === 0 || Math.abs(Math.cos(phi)) < 1e-15) {
        return { velX: NaN, velY: NaN, velZ: NaN };
    }

    const sn = velNS / (3600 * d);
    const we = velWE / (3600 * d * Math.cos(phi));
    const p = elipsoidalToCartesian(lat, lon, 0);
    const p3 = elipsoidalToCartesian(lat + sn, lon + we, 0);
    const velX = p3.X - p.X;
    const velY = p3.Y - p.Y;
    const velZ = p3.Z - p.Z;
    return { velX, velY, velZ };
}

function obtenerModelosAplicables(fechaInicio, fechaDestino) {
    const goingBackwards = fechaInicio > fechaDestino;

    const minDate = new Date(-8640000000000000);
    const maxDate = new Date(8640000000000000);

    const fechaInicioReal = goingBackwards ? fechaInicio : fechaDestino;
    const fechaDestinoReal = goingBackwards ? fechaDestino : fechaInicio;

    const modelosAplicables = modelosVelocidad.filter(modelo => {
        const start = modelo.inicio || minDate;
        const end = modelo.fin || maxDate;
        return start <= fechaInicioReal && end >= fechaDestinoReal;
    });

    modelosAplicables.sort((a, b) => {
        const startA = a.inicio || minDate;
        const startB = b.inicio || minDate;
        if (goingBackwards) {
            return startB - startA;
        } else {
            return startA - startB;
        }
    });

    return modelosAplicables;
}

function calcularCambioDeEpoca(x, y, z, velX, velY, velZ, deltaTiempo) {
    const nuevaX = x + (deltaTiempo * velX);
    const nuevaY = y + (deltaTiempo * velY);
    const nuevaZ = z + (deltaTiempo * velZ);
    return { nuevaX, nuevaY, nuevaZ };
}


async function realizarCambioDeEpocaPorModelos(fechaInicio, fechaDestino, lat, lon, x0, y0, z0, opciones = {}) {
    const addLog = opciones.registrar || (() => {});
    const leerGrilla = opciones.leerGrilla || leerGrillaNode;
    addLog(`Iniciando cambio de época de ${fechaInicio.toLocaleDateString()} a ${fechaDestino.toLocaleDateString()}`, 'section');

    let coordX = x0, coordY = y0, coordZ = z0;
    addLog(`Coordenadas iniciales (X, Y, Z): (${formatoNumero(coordX, DECIMALES_RESULTADO_XYZ)}, ${formatoNumero(coordY, DECIMALES_RESULTADO_XYZ)}, ${formatoNumero(coordZ, DECIMALES_RESULTADO_XYZ)})`, 'info');

    // opciones.modelo: nombre de un modelo («VEMOS 2017») para aplicarlo a todo el
    // intervalo, como en MAGNA-SIRGAS PRO 5.1. Sin él (por defecto) se encadenan
    // los modelos según las fechas, como hasta ahora.
    let modelos;
    if (opciones.modelo) {
        const elegido = modelosVelocidad.find(m => m.nombre === opciones.modelo);
        if (!elegido) {
            addLog(`Modelo de velocidades desconocido: ${opciones.modelo}.`, 'error');
            return null;
        }
        const ini = fechaInicio < fechaDestino ? fechaInicio : fechaDestino;
        const finI = fechaInicio < fechaDestino ? fechaDestino : fechaInicio;
        const fuera = (elegido.inicio && ini < elegido.inicio) || (elegido.fin && finI > elegido.fin);
        addLog(`Modelo elegido: ${elegido.nombre}, aplicado a todo el intervalo.`, 'info');
        if (fuera) addLog(`El intervalo sale del periodo de validez de ${elegido.nombre} (${elegido.inicio ? elegido.inicio.toLocaleDateString() : 'sin inicio'} – ${elegido.fin ? elegido.fin.toLocaleDateString() : 'sin fin'}): las velocidades se extrapolan.`, 'warn');
        modelos = [Object.assign({}, elegido, { inicio: null, fin: null })];
    } else {
        modelos = obtenerModelosAplicables(fechaInicio, fechaDestino);
    }
    const modelosUsados = [];
    if (modelos.length === 0) {
        addLog("No se encontraron modelos de velocidad aplicables para el rango seleccionado.", 'error');
        return null;
    }

    const goingBackwards = fechaInicio > fechaDestino;
    let fechaActual = new Date(fechaInicio.getTime());
    const minDate = new Date(-8640000000000000);
    const maxDate = new Date(8640000000000000);

    const startTotal = goingBackwards ? fechaDestino : fechaInicio;
    const endTotal   = goingBackwards ? fechaInicio  : fechaDestino;

    for (const modelo of modelos) {
        const modeloInicio = modelo.inicio || minDate;
        const modeloFin    = modelo.fin    || maxDate;

        const intersectStart = (modeloInicio > startTotal) ? modeloInicio : startTotal;
        const intersectEnd   = (modeloFin    < endTotal)   ? modeloFin   : endTotal;

        if (intersectStart > intersectEnd) {
            addLog(`El modelo ${modelo.nombre} no cubre el rango seleccionado. Se omite.`, 'warn');
            continue;
        }

        if (goingBackwards) {
            let fechaCorte = intersectStart;
            if (fechaCorte < fechaDestino) fechaCorte = fechaDestino;
            if (fechaCorte < intersectStart) fechaCorte = intersectStart;

            if (fechaCorte < fechaActual) {
                const deltaTiempoMs = fechaCorte - fechaActual;
                const deltaTiempo   = deltaTiempoMs / (1000 * 60 * 60 * 24 * 365.25);

                addLog(`Usando modelo: ${modelo.nombre}`, 'section');
                addLog(`Rango modelo: inicio=${modelo.inicio ? modelo.inicio.toLocaleDateString() : "N/A"} fin=${modelo.fin ? modelo.fin.toLocaleDateString() : "N/A"}`, 'info');
                addLog(`Fecha actual: ${fechaActual.toLocaleDateString()}, Fecha corte: ${fechaCorte.toLocaleDateString()}, Δt: ${formatoNumero(deltaTiempo, 4)} años`, 'info');

                const velocities = await calculateVelocitiesNSWE(lat, lon, modelo.archivo, leerGrilla);
                if (!velocities) {
                    addLog(`Error: No se pudieron obtener las velocidades para ${modelo.nombre}`, 'error');
                    return null;
                }

                addLog(`Velocidades — NS: ${formatoNumero(velocities.velocityNS, 4)} m/a, WE: ${formatoNumero(velocities.velocityWE, 4)} m/a`, 'success');
                if (!modelosUsados.includes(modelo.nombre)) modelosUsados.push(modelo.nombre);

                const { velX, velY, velZ } = convertVelocitiesToXYZ(velocities.velocityNS, velocities.velocityWE, lat, lon);
                addLog(`Velocidades cartesianas (X, Y, Z): (${formatoNumero(velX, 6)}, ${formatoNumero(velY, 6)}, ${formatoNumero(velZ, 6)})`, 'info');

                const nuevaPosicion = calcularCambioDeEpoca(coordX, coordY, coordZ, velX, velY, velZ, deltaTiempo);
                coordX = nuevaPosicion.nuevaX;
                coordY = nuevaPosicion.nuevaY;
                coordZ = nuevaPosicion.nuevaZ;

                addLog(`Posición tras ${modelo.nombre} (${fechaActual.toLocaleDateString()} → ${fechaCorte.toLocaleDateString()}): X=${formatoNumero(coordX, DECIMALES_RESULTADO_XYZ)}, Y=${formatoNumero(coordY, DECIMALES_RESULTADO_XYZ)}, Z=${formatoNumero(coordZ, DECIMALES_RESULTADO_XYZ)}`, 'info');

                fechaActual = new Date(fechaCorte.getTime());

                if (fechaActual <= fechaDestino) {
                    addLog("Se alcanzó la fecha destino.", 'success');
                    break;
                } else {
                    addLog(`Fecha actualizada a: ${fechaActual.toLocaleDateString()}`, 'info');
                }
            } else {
                addLog(`No se aplica ${modelo.nombre}: rango no válido o ya superado.`, 'warn');
            }
        } else {
            let fechaCorte = intersectEnd;
            if (fechaCorte > fechaDestino) fechaCorte = fechaDestino;

            if (fechaCorte > fechaActual) {
                const deltaTiempoMs = fechaCorte - fechaActual;
                const deltaTiempo   = deltaTiempoMs / (1000 * 60 * 60 * 24 * 365.25);

                addLog(`Usando modelo: ${modelo.nombre}`, 'section');
                addLog(`Rango modelo: inicio=${modelo.inicio ? modelo.inicio.toLocaleDateString() : "N/A"} fin=${modelo.fin ? modelo.fin.toLocaleDateString() : "N/A"}`, 'info');
                addLog(`Fecha actual: ${fechaActual.toLocaleDateString()}, Fecha corte: ${fechaCorte.toLocaleDateString()}, Δt: ${formatoNumero(deltaTiempo, 4)} años`, 'info');

                const velocities = await calculateVelocitiesNSWE(lat, lon, modelo.archivo, leerGrilla);
                if (!velocities) {
                    addLog(`Error: No se pudieron obtener las velocidades para ${modelo.nombre}`, 'error');
                    return null;
                }

                addLog(`Velocidades — NS: ${formatoNumero(velocities.velocityNS, 4)} m/a, WE: ${formatoNumero(velocities.velocityWE, 4)} m/a`, 'success');
                if (!modelosUsados.includes(modelo.nombre)) modelosUsados.push(modelo.nombre);

                const { velX, velY, velZ } = convertVelocitiesToXYZ(velocities.velocityNS, velocities.velocityWE, lat, lon);
                addLog(`Velocidades cartesianas (X, Y, Z): (${formatoNumero(velX, 6)}, ${formatoNumero(velY, 6)}, ${formatoNumero(velZ, 6)})`, 'info');

                const nuevaPosicion = calcularCambioDeEpoca(coordX, coordY, coordZ, velX, velY, velZ, deltaTiempo);
                coordX = nuevaPosicion.nuevaX;
                coordY = nuevaPosicion.nuevaY;
                coordZ = nuevaPosicion.nuevaZ;

                addLog(`Posición tras ${modelo.nombre} (${fechaActual.toLocaleDateString()} → ${fechaCorte.toLocaleDateString()}): X=${formatoNumero(coordX, DECIMALES_RESULTADO_XYZ)}, Y=${formatoNumero(coordY, DECIMALES_RESULTADO_XYZ)}, Z=${formatoNumero(coordZ, DECIMALES_RESULTADO_XYZ)}`, 'info');

                fechaActual = new Date(fechaCorte.getTime());

                if (fechaActual >= fechaDestino) {
                    addLog("Se alcanzó la fecha destino.", 'success');
                    break;
                } else {
                    addLog(`Fecha actualizada a: ${fechaActual.toLocaleDateString()}`, 'info');
                }
            } else {
                addLog(`No se aplica ${modelo.nombre}: no hay intervalo válido hacia adelante.`, 'warn');
            }
        }
    }

    const elip = cartesianToEllipsoidal(coordX, coordY, coordZ);
    addLog(`X: ${formatoNumero(coordX, DECIMALES_RESULTADO_XYZ)} m\nY: ${formatoNumero(coordY, DECIMALES_RESULTADO_XYZ)} m\nZ: ${formatoNumero(coordZ, DECIMALES_RESULTADO_XYZ)} m\nφ: ${formatoNumero(elip.lat, 10)}°\nλ: ${formatoNumero(elip.lon, 10)}°\nh: ${formatoNumero(elip.h, DECIMALES_RESULTADO_H)} m`, 'final');
    return { coordX, coordY, coordZ, lat: elip.lat, lon: elip.lon, h: elip.h, modelosUsados };
}

module.exports = {
    a, f, DECIMALES_RESULTADO_XYZ, DECIMALES_RESULTADO_H, modelosVelocidad,
    parseFechaCalendario, elipsoidalToCartesian, cartesianToEllipsoidal, vincentyDistance,
    calculateVelocitiesNSWE, convertVelocitiesToXYZ, obtenerModelosAplicables, calcularCambioDeEpoca,
    realizarCambioDeEpocaPorModelos, leerGrillaNode,
};
