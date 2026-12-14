'use strict';
// Implementaciones INDEPENDIENTES de la literatura, escritas sin mirar el código
// de la app, para contrastar sus resultados. No dependen de src/.
//
//  - Transversa de Mercator: series de Krüger en n (Karney 2011, «Transverse
//    Mercator with an accuracy of a few nanometers», J. Geodesy 85), orden n^4.
//    Formulación distinta a la del programa (que usa series en Δλ), por lo que
//    sirve de control cruzado.
//  - Geodésicas ↔ geocéntricas: fórmulas cerradas e iteración hasta converger.
//  - Vincenty (1975) directo e inverso con los coeficientes originales.
//  - Helmert de 7 parámetros, convención IERS (position vector).
//  - Interpolación bilineal e IDW tal como los describe el Fundamento Matemático.

const RAD = Math.PI / 180;

function elipsoide(a, invF) {
  const f = 1 / invF, b = a * (1 - f), e2 = f * (2 - f), n = f / (2 - f);
  return { a, f, b, e2, ep2: e2 / (1 - e2), n };
}
const GRS80 = elipsoide(6378137, 298.257222101);
const HAYFORD = elipsoide(6378388, 297);
const WGS84 = elipsoide(6378137, 298.257223563);

// ── Transversa de Mercator (Krüger) ───────────────────────────────────────
function coefKruger(el) {
  const n = el.n, n2 = n * n, n3 = n2 * n, n4 = n3 * n;
  return {
    A: el.a / (1 + n) * (1 + n2 / 4 + n4 / 64),
    alfa: [
      n / 2 - 2 * n2 / 3 + 5 * n3 / 16 + 41 * n4 / 180,
      13 * n2 / 48 - 3 * n3 / 5 + 557 * n4 / 1440,
      61 * n3 / 240 - 103 * n4 / 140,
      49561 * n4 / 161280,
    ],
    beta: [
      n / 2 - 2 * n2 / 3 + 37 * n3 / 96 - n4 / 360,
      n2 / 48 + n3 / 15 - 437 * n4 / 1440,
      17 * n3 / 480 - 37 * n4 / 840,
      4397 * n4 / 161280,
    ],
  };
}

// Proyección con origen en el ecuador: N = N0 + k·A·ξ, E = E0 + k·A·η.
function tmDirecta(el, phiDeg, lamDeg, lam0Deg, k, N0, E0) {
  const { A, alfa } = coefKruger(el);
  const e = Math.sqrt(el.e2);
  const tau = Math.tan(phiDeg * RAD);
  const sig = Math.sinh(e * Math.atanh(e * tau / Math.hypot(1, tau)));
  const taup = tau * Math.hypot(1, sig) - sig * Math.hypot(1, tau);
  const dl = (lamDeg - lam0Deg) * RAD;
  const xip = Math.atan2(taup, Math.cos(dl));
  const etap = Math.asinh(Math.sin(dl) / Math.hypot(taup, Math.cos(dl)));
  let xi = xip, eta = etap;
  for (let j = 1; j <= 4; j++) {
    xi += alfa[j - 1] * Math.sin(2 * j * xip) * Math.cosh(2 * j * etap);
    eta += alfa[j - 1] * Math.cos(2 * j * xip) * Math.sinh(2 * j * etap);
  }
  return { norte: N0 + k * A * xi, este: E0 + k * A * eta };
}

function tmInversa(el, norte, este, lam0Deg, k, N0, E0) {
  const { A, beta } = coefKruger(el);
  const e = Math.sqrt(el.e2);
  const xi = (norte - N0) / (k * A), eta = (este - E0) / (k * A);
  let xip = xi, etap = eta;
  for (let j = 1; j <= 4; j++) {
    xip -= beta[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
    etap -= beta[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
  }
  const taup = Math.sin(xip) / Math.hypot(Math.sinh(etap), Math.cos(xip));
  let tau = taup;
  for (let i = 0; i < 10; i++) {
    const sig = Math.sinh(e * Math.atanh(e * tau / Math.hypot(1, tau)));
    const ti = tau * Math.hypot(1, sig) - sig * Math.hypot(1, tau);
    const d = (taup - ti) / Math.hypot(1, ti) * (1 + (1 - el.e2) * tau * tau) / ((1 - el.e2) * Math.hypot(1, tau));
    tau += d;
    if (Math.abs(d) < 1e-15) break;
  }
  return { phi: Math.atan(tau) / RAD, lambda: lam0Deg + Math.atan2(Math.sinh(etap), Math.cos(xip)) / RAD };
}

// Arco de meridiano del ecuador a φ (el norte de la TM sobre el meridiano central con k=1).
function arcoMeridiano(el, phiDeg) {
  return tmDirecta(el, phiDeg, 0, 0, 1, 0, 0).norte;
}

// ── Geodésicas ↔ geocéntricas ─────────────────────────────────────────────
function aGeocentricas(el, phiDeg, lamDeg, h) {
  const p = phiDeg * RAD, l = lamDeg * RAD;
  const N = el.a / Math.sqrt(1 - el.e2 * Math.sin(p) ** 2);
  return { X: (N + h) * Math.cos(p) * Math.cos(l), Y: (N + h) * Math.cos(p) * Math.sin(l), Z: (N * (1 - el.e2) + h) * Math.sin(p) };
}

function aGeodesicas(el, X, Y, Z) {
  const p = Math.hypot(X, Y);
  let phi = Math.atan2(Z, p * (1 - el.e2)), h = 0;
  for (let i = 0; i < 50; i++) {
    const N = el.a / Math.sqrt(1 - el.e2 * Math.sin(phi) ** 2);
    h = p / Math.cos(phi) - N;
    const nuevo = Math.atan2(Z, p * (1 - el.e2 * N / (N + h)));
    if (Math.abs(nuevo - phi) < 1e-16) { phi = nuevo; break; }
    phi = nuevo;
  }
  const N = el.a / Math.sqrt(1 - el.e2 * Math.sin(phi) ** 2);
  return { phi: phi / RAD, lambda: Math.atan2(Y, X) / RAD, h: p / Math.cos(phi) - N };
}

// ── Vincenty (1975) ───────────────────────────────────────────────────────
function coefVincenty(uSq) {
  return {
    A: 1 + uSq / 16384 * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq))),
    B: uSq / 1024 * (256 + uSq * (-128 + uSq * (74 - 47 * uSq))),
  };
}

function vincentyInverso(el, phi1, lam1, phi2, lam2) {
  const { a, b, f } = el;
  const U1 = Math.atan((1 - f) * Math.tan(phi1 * RAD)), U2 = Math.atan((1 - f) * Math.tan(phi2 * RAD));
  const L = (lam2 - lam1) * RAD;
  const sU1 = Math.sin(U1), cU1 = Math.cos(U1), sU2 = Math.sin(U2), cU2 = Math.cos(U2);
  let lam = L, sinS, cosS, sig, sinA, cos2A, cos2Sm;
  for (let i = 0; i < 200; i++) {
    const sl = Math.sin(lam), cl = Math.cos(lam);
    sinS = Math.hypot(cU2 * sl, cU1 * sU2 - sU1 * cU2 * cl);
    if (sinS === 0) return { s: 0, a12: 0, a21: 0 };
    cosS = sU1 * sU2 + cU1 * cU2 * cl;
    sig = Math.atan2(sinS, cosS);
    sinA = cU1 * cU2 * sl / sinS;
    cos2A = 1 - sinA * sinA;
    cos2Sm = cos2A === 0 ? 0 : cosS - 2 * sU1 * sU2 / cos2A;
    const C = f / 16 * cos2A * (4 + f * (4 - 3 * cos2A));
    const ant = lam;
    lam = L + (1 - C) * f * sinA * (sig + C * sinS * (cos2Sm + C * cosS * (-1 + 2 * cos2Sm * cos2Sm)));
    if (Math.abs(lam - ant) < 1e-14) break;
  }
  const uSq = cos2A * (a * a - b * b) / (b * b);
  const { A, B } = coefVincenty(uSq);
  const dS = B * sinS * (cos2Sm + B / 4 * (cosS * (-1 + 2 * cos2Sm ** 2) - B / 6 * cos2Sm * (-3 + 4 * sinS ** 2) * (-3 + 4 * cos2Sm ** 2)));
  const a12 = Math.atan2(cU2 * Math.sin(lam), cU1 * sU2 - sU1 * cU2 * Math.cos(lam)) / RAD;
  const a2 = Math.atan2(cU1 * Math.sin(lam), -sU1 * cU2 + cU1 * sU2 * Math.cos(lam)) / RAD;
  return { s: b * A * (sig - dS), a12: (a12 + 360) % 360, a21: (a2 + 180 + 360) % 360 };
}

function vincentyDirecto(el, phi1, lam1, az, s) {
  const { a, b, f } = el;
  const a1 = az * RAD;
  const tU1 = (1 - f) * Math.tan(phi1 * RAD);
  const cU1 = 1 / Math.hypot(1, tU1), sU1 = tU1 * cU1;
  const sig1 = Math.atan2(tU1, Math.cos(a1));
  const sinA = cU1 * Math.sin(a1), cos2A = 1 - sinA * sinA;
  const uSq = cos2A * (a * a - b * b) / (b * b);
  const { A, B } = coefVincenty(uSq);
  let sig = s / (b * A), c2Sm = 0;
  for (let i = 0; i < 200; i++) {
    c2Sm = Math.cos(2 * sig1 + sig);
    const dS = B * Math.sin(sig) * (c2Sm + B / 4 * (Math.cos(sig) * (-1 + 2 * c2Sm * c2Sm) - B / 6 * c2Sm * (-3 + 4 * Math.sin(sig) ** 2) * (-3 + 4 * c2Sm * c2Sm)));
    const ant = sig;
    sig = s / (b * A) + dS;
    if (Math.abs(sig - ant) < 1e-15) break;
  }
  const sS = Math.sin(sig), cS = Math.cos(sig);
  const tmp = sU1 * sS - cU1 * cS * Math.cos(a1);
  const phi2 = Math.atan2(sU1 * cS + cU1 * sS * Math.cos(a1), (1 - f) * Math.hypot(sinA, tmp));
  const lam = Math.atan2(sS * Math.sin(a1), cU1 * cS - sU1 * sS * Math.cos(a1));
  const C = f / 16 * cos2A * (4 + f * (4 - 3 * cos2A));
  const L = lam - (1 - C) * f * sinA * (sig + C * sS * (c2Sm + C * cS * (-1 + 2 * c2Sm * c2Sm)));
  const a2 = Math.atan2(sinA, -tmp) / RAD; // acimut directo en P2
  return { phi2: phi2 / RAD, lambda2: lam1 + L / RAD, a21: (a2 + 180 + 360) % 360 };
}

// ── Helmert 7 parámetros, convención IERS (X2 = X1 + T + D·X1 + R·X1) ──────
const MAS = Math.PI / 180 / 3600 / 1000; // 1 milisegundo de arco en radianes
function helmertIERS(p, X, Y, Z) { // p: {t1,t2,t3 [m], d [adim], rx,ry,rz [rad]}
  return [
    X + p.t1 + p.d * X - p.rz * Y + p.ry * Z,
    Y + p.t2 + p.rz * X + p.d * Y - p.rx * Z,
    Z + p.t3 - p.ry * X + p.rx * Y + p.d * Z,
  ];
}

// ── Grillas ───────────────────────────────────────────────────────────────
function leerGrillaGeoidal(texto) {
  const lineas = texto.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const [latMin, latMax, lonMin, lonMax, dLat, dLon] = lineas[0].split(/\s+/).map(Number);
  return { latMin, latMax, lonMin, lonMax, dLat, dLon, filas: lineas.slice(1).map(l => l.split(/\s+/).map(Number)) };
}

// Fundamento Matemático §3: Np = (1−t)(1−v)N_NW + t(1−v)N_SW + t·v·N_SE + (1−t)v·N_NE
function bilineal(g, lat, lon) {
  const i = Math.floor((g.latMax - lat) / g.dLat), j = Math.floor((lon - g.lonMin) / g.dLon);
  const latNW = g.latMax - i * g.dLat, lonSW = g.lonMin + j * g.dLon;
  const t = (latNW - lat) / g.dLat, v = (lon - lonSW) / g.dLon;
  const NW = g.filas[i][j], NE = g.filas[i][j + 1], SW = g.filas[i + 1][j], SE = g.filas[i + 1][j + 1];
  return (1 - t) * (1 - v) * NW + t * (1 - v) * SW + t * v * SE + (1 - t) * v * NE;
}

function leerGrillaVelocidad(texto) {
  const m = new Map();
  for (const l of texto.split(/\r?\n/)) {
    const p = l.trim().split(';').map(Number);
    if (p.length >= 4 && p.slice(0, 4).every(Number.isFinite)) m.set(`${p[0]},${p[1]}`, { vSN: p[2], vWE: p[3] });
  }
  return m;
}

// Fundamento Matemático §6: IDW con distancias geodésicas a las esquinas existentes (grilla de 1°).
function idwVelocidad(el, grilla, lat, lon) {
  const latS = Math.floor(lat), lonW = Math.floor(lon);
  let nSN = 0, nWE = 0, den = 0, usados = 0;
  for (const [la, lo] of [[latS + 1, lonW], [latS + 1, lonW + 1], [latS, lonW], [latS, lonW + 1]]) {
    const nodo = grilla.get(`${la},${lo}`);
    if (!nodo) continue;
    const d = vincentyInverso(el, lat, lon, la, lo).s;
    if (d === 0) return { vSN: nodo.vSN, vWE: nodo.vWE, usados: 1 };
    nSN += nodo.vSN / d; nWE += nodo.vWE / d; den += 1 / d; usados++;
  }
  return usados ? { vSN: nSN / den, vWE: nWE / den, usados } : null;
}

// Velocidad geocéntrica rigurosa: rotación del vector local (N, E, U=0) al sistema geocéntrico.
function velocidadXYZRigurosa(lat, lon, vN, vE) {
  const p = lat * RAD, l = lon * RAD;
  return {
    X: -Math.sin(p) * Math.cos(l) * vN - Math.sin(l) * vE,
    Y: -Math.sin(p) * Math.sin(l) * vN + Math.cos(l) * vE,
    Z: Math.cos(p) * vN,
  };
}

// Fundamento Matemático §6 (literal): P3 = (φ + sn, λ + we), V = P3 − P, con h = 0.
function velocidadXYZSegunPDF(el, lat, lon, vSN, vWE) {
  const d = vincentyInverso(el, lat, lon, lat, lon + 1 / 3600).s;
  const sn = vSN / (3600 * d), we = vWE / (3600 * d * Math.cos(lat * RAD));
  const p = aGeocentricas(el, lat, lon, 0), q = aGeocentricas(el, lat + sn, lon + we, 0);
  return { X: q.X - p.X, Y: q.Y - p.Y, Z: q.Z - p.Z };
}

// Haversine (Fundamento Matemático §4, con R en metros).
function haversine(R, lat1, lon1, lat2, lon2) {
  const a = Math.sin((lat2 - lat1) * RAD / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin((lon2 - lon1) * RAD / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Resuelve A·x = b (eliminación gaussiana con pivoteo parcial).
function resolver(A, b) {
  const n = A.length, M = A.map((f, i) => [...f, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
    }
  }
  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let j = r + 1; j < n; j++) s -= M[r][j] * x[j];
    x[r] = s / M[r][r];
  }
  return x;
}

function dms(g, m, s) { return g + m / 60 + s / 3600; }

module.exports = {
  RAD, MAS, GRS80, HAYFORD, WGS84, elipsoide, tmDirecta, tmInversa, arcoMeridiano, aGeocentricas, aGeodesicas,
  vincentyInverso, vincentyDirecto, helmertIERS, leerGrillaGeoidal, bilineal, leerGrillaVelocidad, idwVelocidad,
  velocidadXYZRigurosa, velocidadXYZSegunPDF, haversine, resolver, dms,
};
