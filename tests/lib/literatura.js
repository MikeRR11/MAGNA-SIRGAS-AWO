'use strict';
// PARTE B — Contraste del código con el Fundamento Matemático (PDF) y con
// implementaciones independientes (tests/lib/referencia.js), más cierres de
// ida y vuelta. Cada comprobación mide una magnitud y la compara con un umbral.
//
//   OK        medido ≤ umbral
//   HALLAZGO  medido > umbral (discrepancia con el fundamento o con la literatura)
//   INFO      dato que se deja constancia, sin umbral
//
// «esperado» recoge lo que se midió en la versión publicada 1.0.0: un HALLAZGO
// esperado está documentado en tests/HALLAZGOS.md. Si el estado deja de
// coincidir con el esperado se marca «¡CAMBIÓ!» (para bien o para mal).
const fs = require('fs');
const path = require('path');
const R = require('./referencia');
const C = require('./casos');
const { cargarVista, aplanar } = require('./cargar');

const M_POR_GRADO = 111320; // para expresar diferencias angulares pequeñas en metros (aprox.)

async function verificar(srcDir) {
  const A = C.api(srcDir);
  const { coord_curvilineas: CC, coord_planas: CP, coord_geocentricas: CG, conv, org, geod } = A;
  const filas = [];
  const medir = (id, modulo, desc, valor, umbral, unidad, esperado = 'OK', ref = '') => {
    const estado = Number.isFinite(valor) && valor <= umbral ? 'OK' : 'HALLAZGO';
    filas.push({ id, modulo, desc, medido: `${fmt(valor)} ${unidad}`, umbral: `${fmt(umbral)} ${unidad}`, estado, esperado, ref });
  };
  const info = (id, modulo, desc, texto) => filas.push({ id, modulo, desc, medido: texto, umbral: '', estado: 'INFO', esperado: 'INFO', ref: '' });
  const el = (s) => (s === 'MAGNA-SIRGAS' ? R.GRS80 : R.HAYFORD);
  const max = (a) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

  // ═══ 1. CONVERSIÓN ═══════════════════════════════════════════════════════
  {
    // 1.1 Parámetros de los orígenes frente al PDF §2.1.1–2.1.2
    const d = [];
    const onM = await org.origen_nacional('MAGNA-SIRGAS');
    d.push(onM.longitud - (-73), onM.k - 0.9992, onM.falso_este - 5000000, onM.falso_norte - 1558049.531519, onM.latitud_real - 4, onM.falso_norte_real - 2000000);
    const lon0 = { 'MAGNA-SIRGAS': -R.dms(74, 4, 39.0285), 'BOGOTÁ': -R.dms(74, 4, 51.3) };
    const lat0 = { 'MAGNA-SIRGAS': R.dms(4, 35, 46.3215), 'BOGOTÁ': R.dms(4, 35, 56.57) };
    const n0 = { 'MAGNA-SIRGAS': 491767.534405, 'BOGOTÁ': 491447.155719868 };
    const desfase = { Insular: -9, 'Oeste-oeste': -6, Oeste: -3, Central: 0, Este: 3, 'Este-este': 6 };
    for (const s of C.SISTEMAS) {
      for (const g of C.ORIGENES_GK) {
        const o = await org.gauss_kruger(g, s);
        d.push(o.longitud - (lon0[s] + desfase[g]), o.latitud_real - lat0[s], o.falso_norte - n0[s], o.falso_este - 1000000, o.k - 1);
      }
    }
    medir('C-01', 'Conversión', 'Parámetros de Origen Nacional y de los 12 orígenes Gauss-Krüger (BD) frente al PDF §2.1', max(d), 1e-6, '(° o m)', 'OK', 'PDF p. 4–6');

    // 1.2 Falso norte reducido al ecuador: N0 = FN − k·S(φ0), con S riguroso (Krüger)
    const dn = [
      onM.falso_norte - (2000000 - 0.9992 * R.arcoMeridiano(R.GRS80, 4)),
      n0['MAGNA-SIRGAS'] - (1000000 - R.arcoMeridiano(R.GRS80, lat0['MAGNA-SIRGAS'])),
      n0['BOGOTÁ'] - (1000000 - R.arcoMeridiano(R.HAYFORD, lat0['BOGOTÁ'])),
    ];
    medir('C-02', 'Conversión', 'N0 (norte reducido al ecuador) de ON, GK-MAGNA y GK-Bogotá frente al arco de meridiano riguroso', max(dn), 1e-6, 'm', 'HALLAZGO', 'H-01');

    // 1.3 Directa TM frente a Krüger; 1.4 cierre de la inversa
    const dCerca = [], dLejos = [], cierre = [], cierreUtm = [], invRef = [];
    let peorLejos = '';
    for (const s of C.SISTEMAS) {
      const on = await org.origen_nacional(s);
      const gks = {};
      for (const g of C.ORIGENES_GK) gks[g] = await org.gauss_kruger(g, s);
      for (const [nom, p] of Object.entries(C.PUNTOS)) {
        const cc = new CC(p.phi, p.lambda, p.h);
        const utm = await org.origen_UTM(cc);
        const lista = [['ON', on], ['UTM', utm], ...C.ORIGENES_GK.map(g => ['GK ' + g, gks[g]])];
        for (const [etq, o] of lista) {
          const cod = await conv.curvilineas_a_planas(cc, o, s);
          const ref = R.tmDirecta(el(s), p.phi, p.lambda, o.longitud, o.k, o.falso_norte, o.falso_este);
          const dif = Math.max(Math.abs(cod.norte - ref.norte), Math.abs(cod.este - ref.este));
          const dl = Math.abs(p.lambda - o.longitud);
          // ON cubre todo el país por definición; GK y UTM se evalúan dentro de su huso (±3° con margen).
          if (etq === 'ON' || dl <= 3.5) dCerca.push(dif);
          else { if (dif > max(dLejos)) peorLejos = `${s} ${nom} ${etq} (Δλ=${dl.toFixed(1)}°)`; dLejos.push(dif); }
          const inv = await conv.planas_a_curvilineas(new CP(cod.norte, cod.este, p.h), o, s);
          const c = Math.max(Math.abs(inv.phi - p.phi), Math.abs(inv.lambda - p.lambda) * Math.cos(p.phi * R.RAD)) * M_POR_GRADO;
          (etq === 'UTM' ? cierreUtm : cierre).push(c);
          if (etq === 'ON' || (dl <= 3.5 && etq !== 'UTM')) {
            const ir = R.tmInversa(el(s), cod.norte, cod.este, o.longitud, o.k, o.falso_norte, o.falso_este);
            invRef.push(Math.max(Math.abs(inv.phi - ir.phi), Math.abs(inv.lambda - ir.lambda)) * M_POR_GRADO);
          }
        }
      }
    }
    medir('C-03', 'Conversión', 'Directa φ,λ→N,E (ON, UTM y GK dentro de su huso, 2 datum, 5 puntos) frente a Krüger independiente', max(dCerca), 1e-4, 'm', 'OK', 'PDF §2.1.3');
    info('C-04', 'Conversión', 'Directa GK/UTM fuera de su huso (Δλ > 3,5°): diferencia máxima frente a Krüger', `${fmt(max(dLejos))} m en ${peorLejos}`);
    medir('C-05', 'Conversión', 'Cierre ida y vuelta φ,λ→N,E→φ,λ en ON y GK (los 6 orígenes)', max(cierre), 1e-5, 'm', 'OK', 'PDF §2.2.3');
    medir('C-06', 'Conversión', 'Inversa N,E→φ,λ (ON y GK en su huso) frente a Krüger independiente', max(invRef), 1e-4, 'm', 'OK', 'PDF §2.2.3');
    medir('C-07', 'Conversión', 'Cierre ida y vuelta en UTM (la inversa aplica un corrimiento fijo «CALGEO15»)', max(cierreUtm), 1e-5, 'm', 'HALLAZGO', 'H-02');

    // 1.5 Geocéntricas
    const dg = [], cg = [], ch = [];
    for (const s of C.SISTEMAS) {
      for (const p of Object.values(C.PUNTOS)) {
        const g = await conv.curvilineas_a_geocentricas(new CC(p.phi, p.lambda, p.h), s);
        const r = R.aGeocentricas(el(s), p.phi, p.lambda, p.h);
        dg.push(g.X - r.X, g.Y - r.Y, g.Z - r.Z);
        const inv = await conv.geocentricas_a_curvilineas(new CG(g.X, g.Y, g.Z), s);
        cg.push((inv.phi - p.phi) * M_POR_GRADO, (inv.lambda - p.lambda) * M_POR_GRADO);
        ch.push(inv.h - p.h);
      }
    }
    medir('C-08', 'Conversión', 'φ,λ,h→X,Y,Z frente a fórmula cerrada independiente (salida redondeada a 1e-6 m)', max(dg), 1e-6, 'm', 'OK', 'PDF §2.5');
    medir('C-09', 'Conversión', 'Cierre X,Y,Z→φ,λ (planimetría)', max(cg), 1e-5, 'm', 'OK', 'PDF §2.6');
    medir('C-10', 'Conversión', 'Cierre X,Y,Z→h (salida redondeada a 1e-3 m)', max(ch), 1e-3, 'm', 'OK', 'PDF §2.6');

    // 1.6 Plana cartesiana
    const cc1 = [], pdf = [];
    for (const s of C.SISTEMAS) {
      for (const [nom, p] of Object.entries(C.PUNTOS)) {
        const id = C.ORIGEN_CARTESIANO[s][nom];
        const pc = await conv.curvilineas_a_planas_cartesianas(new CC(p.phi, p.lambda, p.h), s, id);
        const inv = await conv.planas_cartesianas_a_curvilineas(new CP(pc.norte, pc.este, pc.h), id);
        cc1.push(Math.max(Math.abs(inv.phi - p.phi), Math.abs(inv.lambda - p.lambda)) * M_POR_GRADO);
        const o = await consulta(srcDir, 'select * from origen_cartografico where id = ?', [id]);
        const e = el(s), f0 = o.latitud * R.RAD, f = p.phi * R.RAD, fm = (f + f0) / 2;
        const gn = (x) => e.a / Math.sqrt(1 - e.e2 * Math.sin(x) ** 2);
        const rho = (x) => e.a * (1 - e.e2) / Math.pow(1 - e.e2 * Math.sin(x) ** 2, 1.5);
        const dE = (p.lambda - o.longitud) * R.RAD * gn(f) * Math.cos(f);
        // Lectura literal del PDF §2.3.3 (usa el radio meridiano en la latitud MEDIA, ρm)
        const nortePdf = o.norte + ((f - f0) * rho(fm) + Math.tan(f0) * dE * dE / (2 * gn(f0))) * (1 + o.plano_proyeccion / rho(fm));
        pdf.push(pc.norte - nortePdf);
      }
    }
    medir('C-11', 'Conversión', 'Cierre ida y vuelta en plana cartesiana (origen municipal más cercano, 2–13 km)', max(cc1), 1e-3, 'm', 'OK', 'PDF §2.3–2.4');
    medir('C-12', 'Conversión', 'Norte plano cartesiano: código (ρ en el origen) frente a lectura literal del PDF (ρ en la latitud media)', max(pdf), 1e-3, 'm', 'HALLAZGO', 'H-03');
  }

  // ═══ 2. ONDULACIÓN ═══════════════════════════════════════════════════════
  {
    const valores = { 'modelo-grilla': 'geocol2004' };
    const v = cargarVista(srcDir, 'view/controller/ondulacion.js', ['ondulacion_geoidal'], { valores });
    const d = [], pasos = [];
    let geoide = null;
    try { geoide = A.req('controller/geoide.js'); } catch (_) { /* no existe en la versión publicada */ }
    const dGeo = [];
    for (const [sel, archivo, modelo, paso] of [['geocol2004', 'Geocol2004.txt', 'GEOCOL2004', 2 / 60], ['geocol2023', 'Gravimetric_QGeoidCOL2023.txt', 'QGeoidCOL2023', 5 / 60]]) {
      valores['modelo-grilla'] = sel;
      const g = R.leerGrillaGeoidal(fs.readFileSync(path.join(srcDir, 'view/grids', archivo), 'utf8'));
      pasos.push(g.dLat - paso, g.dLon - paso);
      for (const p of Object.values(C.PUNTOS)) {
        const r = await v.ondulacion_geoidal(p.phi, p.lambda);
        d.push(r.resultado - R.bilineal(g, p.phi, p.lambda));
        if (geoide) dGeo.push(geoide.ondulacion(p.phi, p.lambda, modelo).valor - r.resultado);
      }
    }
    medir('O-01', 'Ondulación', 'Interpolación bilineal (GEOCOL2004 y QGeoidCOL2023, 5 puntos) frente a la fórmula del PDF reimplementada', max(d), 1e-9, 'm', 'OK', 'PDF §3');
    medir('O-02', 'Ondulación', 'Paso de grilla: 2′ (GEOCOL2004) y 5′ (QGeoidCOL2023)', max(pasos), 1e-9, '°', 'OK', 'PDF §3');
    if (geoide) medir('O-03', 'Ondulación', 'Nuevo src/controller/geoide.js (conversión) frente al módulo Ondulación', max(dGeo), 1e-12, 'm', 'OK', '');
    else info('O-03', 'Ondulación', 'src/controller/geoide.js', 'no existe en este árbol (es posterior a la versión publicada)');
  }

  // ═══ 3. NIVELACIÓN GNSS ══════════════════════════════════════════════════
  {
    const niv = await C.MODULOS.nivelacion(srcDir);
    const restr = [], dV = [], dAlt = [], red = [], rel = [];
    if (typeof niv.individual === 'string') {
      info('N-00', 'Nivelación', 'Ajuste individual', niv.individual);
    } else {
      for (const [nom, r] of Object.entries(niv.individual)) {
        const p = C.PUNTOS[nom];
        for (const b of r.bases) {
          const ref = R.haversine(6378137, p.phi, p.lambda, b.lat, b.lon) / 1000;
          rel.push((b.distancia_km - ref) / ref);
        }
        for (const m of ['GEOCOL2004', 'GEOCOL2023']) {
          const x = r[m];
          if (typeof x === 'string') continue;
          const n = x.L_corr.length;
          // Restricción B·L̂ = C con C_i = H_{i+1} − H_i  ⇒  L̂_i − L̂_{i+1} = C_i
          for (let i = 0; i < n - 1; i++) restr.push((x.L_corr[i] - x.L_corr[i + 1]) - x.C[i]);
          // V independiente: V = Bᵀ (B·Bᵀ)⁻¹ W
          const B = Array.from({ length: n - 1 }, (_, i) => Array.from({ length: n }, (_, j) => (j === i ? 1 : j === i + 1 ? -1 : 0)));
          const BBt = B.map(f1 => B.map(f2 => f1.reduce((s, a, k) => s + a * f2[k], 0)));
          const y = R.resolver(BBt, x.W);
          const V = Array.from({ length: n }, (_, j) => B.reduce((s, f, i) => s + f[j] * y[i], 0));
          V.forEach((vv, i) => dV.push(vv - x.V[i]));
          const alt = r.bases.reduce((s, b, i) => s + b.hNivelada + x.L_corr[i], 0) / n;
          dAlt.push(alt - x.altura_ortometrica);
          red.push(x.altura_mostrada - x.altura_ortometrica);
        }
      }
      medir('N-01', 'Nivelación', 'Ajuste: se cumple la restricción B·L̂ = C (desniveles nivelados entre bases)', max(restr), 1e-9, 'm', 'OK', 'PDF §4');
      medir('N-02', 'Nivelación', 'Vector de correcciones V frente a V = Bᵀ(B·Bᵀ)⁻¹W resuelto de forma independiente', max(dV), 1e-9, 'm', 'OK', 'PDF §4');
      medir('N-03', 'Nivelación', 'Altura final = promedio de (H_i + L̂_i)', max(dAlt), 1e-9, 'm', 'OK', 'PDF §4');
      medir('N-04', 'Nivelación', 'Distancia Haversine a las bases: diferencia relativa frente a R = 6 378 137 m del PDF (el código usa R = 6371 km)', max(rel), 1e-6, '(relativa)', 'HALLAZGO', 'H-04');
      // El redondeo a 0,1 m lo hace el botón «Calcular» de la vista, no una función que se pueda llamar:
      // se comprueba leyendo el código. Si la línea ya no está, el hallazgo quedó corregido.
      const vistaNivelacion = fs.readFileSync(path.join(srcDir, 'view/controller/Nivelacion_gps.js'), 'utf8');
      const redondea = /Math\.round\(\s*avgHeight\s*\*\s*10\s*\)\s*\/\s*10/.test(vistaNivelacion);
      medir('N-05', 'Nivelación', 'Altura que muestra la pantalla (redondeada a 0,1 m) frente a la altura calculada', redondea ? max(red) : 0, 1e-3, 'm', 'HALLAZGO', 'H-05');
    }
  }

  // ═══ 4. PROBLEMAS DIRECTO E INVERSO ══════════════════════════════════════
  {
    const ds = [], da = [];
    const noms = Object.keys(C.PUNTOS);
    for (const i of noms) for (const j of noms) {
      if (i === j) continue;
      const a = C.PUNTOS[i], b = C.PUNTOS[j];
      const cod = await geod.problema_inverso_Vicenty(a.phi, a.lambda, b.phi, b.lambda);
      const ref = R.vincentyInverso(R.GRS80, a.phi, a.lambda, b.phi, b.lambda);
      ds.push(cod.s - ref.s);
      da.push(difAng(cod.a12, ref.a12), difAng(cod.a21, ref.a21));
    }
    medir('G-01', 'Geodésico', 'Inverso: distancia frente a Vincenty (1975) independiente, 20 pares de 100 a 1700 km', max(ds), 1e-4, 'm', 'OK', 'PDF §5.2');
    medir('G-02', 'Geodésico', 'Inverso: acimutes α12 y α21 frente a Vincenty independiente', max(da), 1e-8, '°', 'OK', 'PDF §5.2');

    const dp = [], a21Este = [], a21Oeste = [], cierre = [];
    let peor = '';
    for (const [nom, az, s] of C.DIRECTOS) {
      const p = C.PUNTOS[nom];
      const cod = await geod.problema_directo_Vicenty(p.phi, p.lambda, az, s);
      const ref = R.vincentyDirecto(R.GRS80, p.phi, p.lambda, az, s);
      const dm = Math.hypot((cod.phi2 - ref.phi2) * 110574, (cod.lambda2 - ref.lambda2) * M_POR_GRADO * Math.cos(ref.phi2 * R.RAD));
      if (dm > max(dp)) peor = `${nom}, acimut ${az}°, ${s / 1000} km`;
      dp.push(dm);
      (az > 0 && az < 180 ? a21Este : az > 180 && az < 360 ? a21Oeste : []).push(difAng(cod.a21, ref.a21));
      const inv = await geod.problema_inverso_Vicenty(p.phi, p.lambda, cod.phi2, cod.lambda2);
      cierre.push(inv.s - s);
    }
    medir('G-03', 'Geodésico', `Directo: posición de P2 frente a Vincenty independiente (peor caso: ${peor})`, max(dp), 1e-3, 'm', 'HALLAZGO', 'H-06');
    medir('G-04', 'Geodésico', 'Cierre directo→inverso del propio programa: distancia recuperada menos distancia dada', max(cierre), 1e-3, 'm', 'HALLAZGO', 'H-06');
    medir('G-05', 'Geodésico', 'Directo: acimut inverso α21 con acimut de salida entre 0° y 180°', max(a21Este), 1e-6, '°', 'OK', 'PDF §5.1');
    medir('G-06', 'Geodésico', 'Directo: acimut inverso α21 con acimut de salida entre 180° y 360°', max(a21Oeste), 1e-6, '°', 'HALLAZGO', 'H-07');
  }

  // ═══ 5. VELOCIDADES ══════════════════════════════════════════════════════
  let velCodigo = {};
  {
    const v = cargarVista(srcDir, 'view/controller/velocidades.js', ['getVelocitiesFromFile']);
    const dI = [], dX = [], dRig = [], dElip = [];
    for (const m of C.MODELOS_VELOCIDAD) {
      const g = R.leerGrillaVelocidad(fs.readFileSync(path.join(srcDir, 'view/grids', m), 'utf8'));
      for (const [nom, p] of Object.entries(C.PUNTOS)) {
        const r = await v.getVelocitiesFromFile(p.phi, p.lambda, m);
        if (!r || !r.velocities) continue;
        const c = r.velocities;
        velCodigo[`${m}/${nom}`] = { X: c.velocityX, Y: c.velocityY, Z: c.velocityZ };
        const ref = R.idwVelocidad(R.WGS84, g, p.phi, p.lambda);
        const refG = R.idwVelocidad(R.GRS80, g, p.phi, p.lambda);
        dI.push(c.velocitySN - ref.vSN, c.velocityWE - ref.vWE);
        dElip.push(ref.vSN - refG.vSN, ref.vWE - refG.vWE);
        const x = R.velocidadXYZSegunPDF(R.WGS84, p.phi, p.lambda, ref.vSN, ref.vWE);
        dX.push(c.velocityX - x.X, c.velocityY - x.Y, c.velocityZ - x.Z);
        const rg = R.velocidadXYZRigurosa(p.phi, p.lambda, ref.vSN, ref.vWE);
        dRig.push(Math.hypot(c.velocityX - rg.X, c.velocityY - rg.Y, c.velocityZ - rg.Z));
      }
    }
    medir('V-01', 'Velocidades', 'V_SN y V_WE (5 modelos VEMOS, 5 puntos) frente a IDW con distancias geodésicas reimplementado', max(dI), 1e-9, 'm/año', 'OK', 'PDF §6');
    medir('V-02', 'Velocidades', 'Vx, Vy, Vz frente al procedimiento literal del PDF (P3 = P + (sn, we), h = 0)', max(dX), 1e-8, 'm/año', 'OK', 'PDF §6');
    medir('V-03', 'Velocidades', 'Efecto de usar el elipsoide WGS84 (1/f = 298,257223563) en lugar de GRS80 en las distancias del IDW', max(dElip), 1e-9, 'm/año', 'OK', 'PDF §6');
    medir('V-04', 'Velocidades', 'Vx, Vy, Vz frente a la rotación rigurosa del vector local (N, E) al sistema geocéntrico', max(dRig), 5e-5, 'm/año', 'HALLAZGO', 'H-08');
  }

  // ═══ 6. CAMBIO DE ÉPOCA ══════════════════════════════════════════════════
  {
    const ind = cargarVista(srcDir, 'view/controller/Cambio_epoca.js',
      ['elipsoidalToCartesian', 'realizarCambioDeEpocaPorModelos', 'parseFechaCalendario', 'modelosVelocidad']);
    const dia = 86400000;
    const fecha = (s) => ind.parseFechaCalendario(s);
    const d1 = [];
    for (const [nom, p] of Object.entries(C.PUNTOS)) {
      const v = velCodigo[`Velogrid2022.txt/${nom}`];
      if (!v) continue;
      const x0 = ind.elipsoidalToCartesian(p.phi, p.lambda, p.h);
      const r = await ind.realizarCambioDeEpocaPorModelos(fecha('2024-06-15'), fecha('2018-01-01'), p.phi, p.lambda, x0.X, x0.Y, x0.Z);
      const dt = (fecha('2018-01-01') - fecha('2024-06-15')) / dia / 365.25;
      d1.push(r.coordX - (x0.X + v.X * dt), r.coordY - (x0.Y + v.Y * dt), r.coordZ - (x0.Z + v.Z * dt));
    }
    medir('E-01', 'Cambio de época', 'Un solo modelo (2024-06-15 → 2018-01-01, VEMOS2022): P′ = P + V·Δt con V del módulo de velocidades', max(d1), 1e-6, 'm', 'OK', 'PDF §7');

    // Vigencias frente a la Tabla 1 del PDF
    const tabla = { 'VEMOS 2022': ['2017-02-01', '2022-04-30'], 'VEMOS 2017': ['2014-01-01', '2017-01-28'], 'VEMOS 2015': ['2010-03-14', '2015-04-11'], 'VEMOS 2009': ['2000-01-02', '2009-06-30'], 'VEMOS 2003': ['1995-05-01', '2001-04-14'] };
    const iso = (f) => (f ? `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}` : 'sin límite');
    const difs = [];
    // La tabla de vigencias vive en la vista (versión publicada) o en src/nucleo/epoca.js (núcleo separado).
    let modelos = ind.modelosVelocidad;
    if (!modelos) { try { modelos = A.req('nucleo/epoca.js').modelosVelocidad; } catch (_) { /* sin núcleo */ } }
    if (!modelos || !modelos.length) difs.push('no se pudo leer la tabla modelosVelocidad del código');
    for (const m of Array.from(modelos || [])) {
      const t = tabla[m.nombre];
      if (!t) { difs.push(`${m.nombre}: no está en la Tabla 1`); continue; }
      if (iso(m.inicio) !== t[0] || iso(m.fin) !== t[1]) difs.push(`${m.nombre}: código ${iso(m.inicio)} a ${iso(m.fin)}, PDF ${t[0]} a ${t[1]}`);
    }
    medir('E-02', 'Cambio de época', 'Vigencias de los modelos VEMOS (individual) frente a la Tabla 1 del PDF: ' + (difs.join('; ') || 'sin diferencias'), difs.length, 0, 'diferencias', 'HALLAZGO', 'H-09');

    // Individual frente a masivo, y reversibilidad
    const ep = await C.MODULOS.cambio_epoca(srcDir);
    const dm = [];
    let peor = '';
    for (const [k, a] of Object.entries(ep.individual)) {
      const b = ep.masivo[k];
      if (typeof a === 'string' || typeof b === 'string') continue;
      const d = Math.hypot(a.X - b.X, a.Y - b.Y, a.Z - b.Z);
      if (d > max(dm)) peor = k;
      dm.push(d);
    }
    medir('E-03', 'Cambio de época', `Módulo individual frente a módulo masivo, mismos datos (peor caso: ${peor})`, max(dm), 1e-4, 'm', 'HALLAZGO', 'H-10');

    const rev = [];
    for (const [fa, fb] of [['2010-01-01', '2018-01-01'], ['1998-05-01', '2018-01-01'], ['2024-06-15', '2018-01-01']]) {
      const p = C.PUNTOS.antioquia;
      const x0 = ind.elipsoidalToCartesian(p.phi, p.lambda, p.h);
      const ida = await ind.realizarCambioDeEpocaPorModelos(fecha(fa), fecha(fb), p.phi, p.lambda, x0.X, x0.Y, x0.Z);
      const vta = await ind.realizarCambioDeEpocaPorModelos(fecha(fb), fecha(fa), p.phi, p.lambda, ida.coordX, ida.coordY, ida.coordZ);
      rev.push(Math.hypot(vta.coordX - x0.X, vta.coordY - x0.Y, vta.coordZ - x0.Z));
    }
    medir('E-04', 'Cambio de época', 'Reversibilidad del individual (ida y vuelta 2010↔2018, 1998↔2018 y 2024↔2018 en Antioquia)', max(rev), 1e-4, 'm', 'HALLAZGO', 'H-10');
  }

  // ═══ 7. ITRF ═════════════════════════════════════════════════════════════
  // Modelo de 14 parámetros del artículo 7.0.1 (§8, Tabla 2: ITRF2020 → ITRFn, t0 = 2015,0).
  // Implementación independiente: Helmert IERS directo con la tabla transcrita aquí y la
  // inversa por iteración de punto fijo (sin invertir la matriz como hace el código).
  {
    const v = cargarVista(srcDir, ['view/controller/itrf_transformations.js', 'view/controller/INDIVIDUAL_ITRF.js'], ['applyTransformation']);
    const P = v.__ctx.ITRF_TRANSFORMATIONS.parameters;
    // [Tx, Ty, Tz (mm), D (ppb), Rx, Ry, Rz (mas)] y tasas, transcritos del artículo 7.0.1.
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
    const dp = [];
    for (const [sol, [val, tasa]] of Object.entries(T2)) {
      const c = P[sol];
      if (!c) { dp.push(Infinity); continue; }
      K.forEach((k, i) => dp.push(c[k] - val[i], c['d' + k] - tasa[i]));
    }
    if (Object.keys(P).length !== Object.keys(T2).length) dp.push(Infinity);
    medir('I-01', 'ITRF', 'Los 13 juegos de parámetros y tasas frente a la Tabla 2 del artículo 7.0.1', max(dp), 1e-12, '', 'OK', 'Art. 7.0.1 §8');

    // Referencia independiente
    const enEpoca = (sol, t) => {
      const [val, tasa] = T2[sol], dt = t - 2015.0, q = val.map((x, i) => x + tasa[i] * dt);
      return { t1: q[0] / 1000, t2: q[1] / 1000, t3: q[2] / 1000, d: q[3] * 1e-9, rx: q[4] * R.MAS, ry: q[5] * R.MAS, rz: q[6] * R.MAS };
    };
    const desde2020 = (sol, t, X) => sol === 'ITRF2020' ? X : R.helmertIERS(enEpoca(sol, t), ...X);
    const hacia2020 = (sol, t, X) => {
      if (sol === 'ITRF2020') return X;
      let Y = X.slice();
      for (let i = 0; i < 8; i++) { const F = R.helmertIERS(enEpoca(sol, t), ...Y); Y = [Y[0] + X[0] - F[0], Y[1] + X[1] - F[1], Y[2] + X[2] - F[2]]; }
      return Y;
    };
    const SOLS = [...Object.keys(T2), 'ITRF2020'];
    const dH = [], dCierre = [];
    for (const p of Object.values(C.PUNTOS)) {
      const g = R.aGeocentricas(R.GRS80, p.phi, p.lambda, p.h), X = [g.X, g.Y, g.Z];
      for (const t of [2010.0, 2018.0, 2026.25]) for (const a of SOLS) for (const b of ['ITRF2014', 'ITRF2020', 'ITRF1993', 'ITRF2008']) {
        if (a === b) continue;
        const cod = Array.from(v.applyTransformation(a, b, ...X, t).result);
        const ref = desde2020(b, t, hacia2020(a, t, X));
        dH.push(cod[0] - ref[0], cod[1] - ref[1], cod[2] - ref[2]);
      }
      const ida = Array.from(v.applyTransformation('ITRF1993', 'ITRF2014', ...X, 2018.0).result);
      const vta = Array.from(v.applyTransformation('ITRF2014', 'ITRF1993', ...ida, 2018.0).result);
      dCierre.push(vta[0] - X[0], vta[1] - X[1], vta[2] - X[2]);
    }
    medir('I-02', 'ITRF', 'Resultado frente a Helmert independiente de 14 parámetros (todos los orígenes, 4 destinos, épocas 2010,0/2018,0/2026,25)', max(dH), 1e-6, 'm', 'OK', 'Art. 7.0.1 §8 · IERS');
    medir('I-03', 'ITRF', 'Cierre ITRF1993 → ITRF2014 → ITRF1993 en 2018,0', max(dCierre), 1e-6, 'm', 'OK', '');
    const ej = Array.from(v.applyTransformation('ITRF2020', 'ITRF1993', 1737283.342463, -6117657.258695, 517185.541009, 2026.25).result);
    const esp = [1737283.284659, -6117657.270172, 517185.637675];
    medir('I-04', 'ITRF', 'Ejemplo resuelto del artículo 7.0.1 (§8.1): ITRF2020 → ITRF1993 en 2026,25', max(ej.map((x, i) => x - esp[i])), 5e-7, 'm', 'OK', 'Art. 7.0.1 §8.1 · H-11');
  }

  // ── Salida ───────────────────────────────────────────────────────────────
  let ok = 0, conocidos = 0, inesperados = 0, corregidos = 0;
  const lineas = [];
  let modulo = '';
  for (const f of filas) {
    if (f.modulo !== modulo) { modulo = f.modulo; lineas.push(`  ${modulo}`); }
    let marca;
    if (f.estado === 'INFO') marca = 'INFO    ';
    else if (f.estado === f.esperado) { marca = f.estado === 'OK' ? 'OK      ' : 'HALLAZGO'; f.estado === 'OK' ? ok++ : conocidos++; }
    // Un hallazgo de la versión publicada que ya no ocurre: el código se corrigió.
    else if (f.estado === 'OK') { marca = 'CORREGIDO'; corregidos++; }
    else { marca = '¡CAMBIÓ!'; inesperados++; }
    lineas.push(`    ${marca} ${f.id}  ${f.desc}`);
    lineas.push(`             medido: ${f.medido}` + (f.umbral ? `   (umbral ${f.umbral})` : '') + (f.ref ? `   [${f.ref}]` : '') +
      (marca === '¡CAMBIÓ!' ? `   — antes era ${f.esperado}, ahora ${f.estado}` : '') +
      (marca === 'CORREGIDO' ? '   — era un hallazgo en la versión publicada' : ''));
  }
  return { filas, lineas, ok, conocidos, inesperados, corregidos };
}

function fmt(x) {
  if (!Number.isFinite(x)) return String(x);
  if (x === 0) return '0';
  const a = Math.abs(x);
  return a >= 1e-3 && a < 1e6 ? String(Number(x.toPrecision(4))) : x.toExponential(2);
}

function difAng(a, b) {
  let d = Math.abs(a - b) % 360;
  if (d > 180) d = 360 - d;
  return d;
}

async function consulta(srcDir, sql, params) {
  const Conexion = require(path.join(srcDir, 'db/conexion.js'));
  const con = new Conexion();
  await con.open();
  try { return await con.getOne(sql, params); } finally { await con.close(); }
}

module.exports = { verificar };
