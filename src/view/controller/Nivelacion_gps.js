const { formatoNumero } = require('../class/formato.js');
const { parseNumeroFlexible } = require('./controller/numero_utils.js');

document.addEventListener("DOMContentLoaded", () => {
  const selectedPoints = [];
  let N_P_actual = null; // Ondulación del punto usuario (se asigna en Procesar)
  const map = L.map("map").setView([4.7110, -74.0721], 6);
  let userMarker = null;

  // Calificador de hemisferio en vivo junto a cada campo decimal, detectado por el signo.
  (function () {
    const latInput = document.getElementById('latitud-decimal');
    const lonInput = document.getElementById('longitud-decimal');
    const latHint = document.getElementById('hem-lat-decimal');
    const lonHint = document.getElementById('hem-lon-decimal');
    if (latInput && latHint) {
      latInput.addEventListener('input', () => {
        const v = parseNumeroFlexible(latInput.value);
        latHint.textContent = isNaN(v) ? '—' : (v >= 0 ? 'AL NORTE DEL ECUADOR' : 'AL SUR DEL ECUADOR');
      });
    }
    if (lonInput && lonHint) {
      lonInput.addEventListener('input', () => {
        const v = parseNumeroFlexible(lonInput.value);
        lonHint.textContent = isNaN(v) ? '—' : (v >= 0 ? 'AL ESTE DE GREENWICH' : 'AL OESTE DE GREENWICH');
      });
    }
  })();

  // ── Ranking relativo de calidad dentro del grupo ─────────────────────────
  // Siempre produce distribución: ~25% verde · ~25% amarillo · ~25% naranja · ~25% rojo
  function rankearGrupo(points, N_P) {
    if (!N_P || points.length === 0) return new Map();

    const scored = points.map(p => {
      const N_i = Number.isFinite(Number(p.ondulacion))
        ? Number(p.ondulacion)
        : p.hElipsoidal - p.hNivelada;
      const dN  = Math.abs(N_P - N_i);
      const d   = p.distance;
      // Score combinado normalizado 0–1 (menor = mejor)
      const dMax  = Math.max(...points.map(x => x.distance), 1);
      const dNMax = Math.max(...points.map(x => {
        const nBase = Number.isFinite(Number(x.ondulacion))
          ? Number(x.ondulacion)
          : x.hElipsoidal - x.hNivelada;
        return Math.abs(N_P - nBase);
      }), 0.001);
      const raw   = 0.55 * (d / dMax) + 0.45 * (dN / dNMax);
      return { name: p.name, dN, d, raw };
    }).sort((a, b) => a.raw - b.raw);

    const n = scored.length;
    const result = new Map();
    const CATS = [
      { label: 'ÓPTIMO',         color: '#00e676', bg: 'rgba(0,230,118,0.13)',  icon: '●' },
      { label: 'BUENO',          color: '#ffc107', bg: 'rgba(255,193,7,0.13)',  icon: '◆' },
      { label: 'CON RESERVA',    color: '#ff9800', bg: 'rgba(255,152,0,0.13)',  icon: '▲' },
      { label: 'NO RECOMENDADO', color: '#ff5252', bg: 'rgba(255,82,82,0.13)', icon: '✕' },
    ];
    scored.forEach((item, i) => {
      const pct = i / n;
      const cat = pct < 0.25 ? CATS[0] : pct < 0.50 ? CATS[1] : pct < 0.75 ? CATS[2] : CATS[3];
      result.set(item.name, { ...cat, dN: item.dN, d: item.d });
    });
    return result;
  }
  // ─────────────────────────────────────────────────────────────────────────

  function hexIcon(color) {
    return L.divIcon({
      className: 'custom-icon',
      html: `<svg width="30" height="30" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <polygon points="50,5 90,25 90,75 50,95 10,75 10,25"
          style="fill:${color};stroke:#001830;stroke-width:8;opacity:0.92"/>
      </svg>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });
  }
  // ─────────────────────────────────────────────────────────────────────────

  // Capa base del mapa
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: "© OpenStreetMap contributors",
  }).addTo(map);
  if (window.agregarShapeColombia) window.agregarShapeColombia(map);

  // Icono para marcadores
  const hexagonIcon = L.divIcon({
    className: "custom-icon",
    html: `
      <svg width="30" height="30" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        <polygon points="50,5 90,25 90,75 50,95 10,75 10,25" style="fill:#0078ff;stroke:#0044aa;stroke-width:5" />
      </svg>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

  // Renderiza la tabla de puntos base seleccionados
  function renderSelectedPoints() {
    const ul = document.getElementById("points-list");
    const _cnt = document.getElementById("points-count");
    if (_cnt) _cnt.textContent = `${selectedPoints.length} seleccionado${selectedPoints.length !== 1 ? 's' : ''}`;

    if (selectedPoints.length === 0) {
      ul.innerHTML = '<li class="list-group-item text-muted small">Ningún punto seleccionado aún.</li>';
      return;
    }

    const caliGrupo = rankearGrupo(selectedPoints, N_P_actual);

    ul.innerHTML = `
      <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:6px;font-style:italic;">
        <i class="bi bi-info-circle me-1"></i>
        Las calidades son sugerencias del sistema. El criterio final de selección es del usuario.
      </div>
      <div class="table-responsive mt-1">
        <table class="table table-sm table-bordered align-middle" id="tabla-puntos-base">
          <thead class="table-dark">
            <tr>
              <th>#</th>
              <th>Calidad</th>
              <th>Nomenclatura</th>
              <th>Latitud (°)</th>
              <th>Longitud (°)</th>
              <th>H. Nivelada (m)</th>
              <th>H. Elipsoidal (m)</th>
              <th>Ondulación N (m)</th>
              <th>|ΔN| (m)</th>
              <th>Distancia (km)</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${selectedPoints.map((p, idx) => {
              const cal = caliGrupo.get(p.name) || null;
              const badgeCell = cal
                ? `<td class="text-center">
                     <span style="color:${cal.color};font-weight:700;font-size:0.72rem;white-space:nowrap;">
                       ${cal.icon} ${cal.label}
                     </span>
                   </td>`
                : '<td class="text-muted text-center">—</td>';
              const dNCell = cal
                ? `<td class="text-end" style="color:${cal.color};font-weight:600;">${formatoNumero(cal.dN, 4)}</td>`
                : '<td class="text-muted text-center">—</td>';
              return `
              <tr>
                <td class="text-center">${idx + 1}</td>
                ${badgeCell}
                <td><strong>${p.name}</strong></td>
                <td>${formatoNumero(p.lat, 8)}</td>
                <td>${formatoNumero(p.lon, 8)}</td>
                <td>${formatoNumero(p.hNivelada, 4)}</td>
                <td>${formatoNumero(p.hElipsoidal, 4)}</td>
                <td>${formatoNumero(p.ondulacion, 4)}</td>
                ${dNCell}
                <td>${p.distance !== undefined ? formatoNumero(p.distance, 3) : '—'}</td>
                <td class="text-center">
                  <button class="btn btn-danger btn-sm" onclick="removePoint('${p.name}')">
                    <i class="bi bi-trash"></i>
                  </button>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
      <p class="small text-end mt-1"><strong>${selectedPoints.length}</strong> punto(s) seleccionado(s)</p>`;
  }

  // Función global para eliminar un punto base
  window.removePoint = function (name) {
    const idx = selectedPoints.findIndex(p => p.name === name);
    if (idx !== -1) selectedPoints.splice(idx, 1);
    renderSelectedPoints();
  };

  // Función global para seleccionar un punto
  window.selectPoint = function (name, lat, lon, hNivelada, hElipsoidal, ondulacion, distance, ondulacionCertificada) {
    if (selectedPoints.find(point => point.name === name)) {
      nivToast("Este punto ya fue seleccionado.", "info");
      return;
    }

    selectedPoints.push({
      name,
      lat,
      lon,
      hNivelada,
      hElipsoidal,
      ondulacion,
      ondulacionCertificada,
      distance,
    });
    console.log("Punto seleccionado:", { name, lat, lon, hNivelada, hElipsoidal, ondulacion, ondulacionCertificada, distance });
    renderSelectedPoints();
    nivToast(`Punto ${name} agregado a la selección.`, "ok");
  };

  // Función Haversine para calcular distancia
  function haversine(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radio de la Tierra en km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); // Distancia en km
  }

  // Función para obtener coordenadas ingresadas por el usuario (decimal o sexagesimal)
  function getCoordinates() {
    const activeTab = document.querySelector("#myTab .nav-link.active")?.id;
    let lat, lon;

    if (activeTab === "elipsoidaldecimal-tab") {
      lat = parseNumeroFlexible(document.getElementById("latitud-decimal").value);
      lon = parseNumeroFlexible(document.getElementById("longitud-decimal").value);
    } else {
      const latG = parseNumeroFlexible(document.getElementById("latitud-grados").value)   || 0;
      const latM = parseNumeroFlexible(document.getElementById("latitud-minutos").value)  || 0;
      const latS = parseNumeroFlexible(document.getElementById("latitud-segundos").value) || 0;
      const latH = document.getElementById("latitud-hemisferio").value;
      const lonG = parseNumeroFlexible(document.getElementById("longitud-grados").value)   || 0;
      const lonM = parseNumeroFlexible(document.getElementById("longitud-minutos").value)  || 0;
      const lonS = parseNumeroFlexible(document.getElementById("longitud-segundos").value) || 0;
      const lonH = document.getElementById("longitud-hemisferio").value;
      lat = latG + latM / 60 + latS / 3600;
      lon = lonG + lonM / 60 + lonS / 3600;
      if (latH === "S") lat = -lat;
      if (lonH === "W") lon = -lon;
    }

    if (isNaN(lat) || isNaN(lon)) {
      throw new Error("Por favor ingrese coordenadas válidas.");
    }
    return { lat, lon };
  }

  // Función para cargar puntos desde un archivo JSON y calcular distancias
  async function loadAndFilterPoints(lat, lon, jsonPath) {
    const response = await fetch(jsonPath);
    const data = await response.json();

    const pointsWithDistance = data.features.map(feature => {
      const pointLat = feature.geometry.coordinates[1];
      const pointLon = feature.geometry.coordinates[0];
      const distance = haversine(lat, lon, pointLat, pointLon);

      const hNivelada   = feature.properties.Altura_m_s;
      const hElipsoidal = feature.properties.Alt_Elipso;
      // N exacto derivado de datos certificados: h_i − H_niv,i
      // (más preciso que el campo Ondulacion del JSON, que puede ser de GEOCOL2004)
      const ondulacion  = hElipsoidal - hNivelada;

      return {
        name: feature.properties.Nomenclatu,
        lat: pointLat,
        lon: pointLon,
        hNivelada,
        hElipsoidal,
        ondulacion,
        distance,
      };
    });

    // Ordenar por distancia y devolver los 40 puntos más cercanos
    return pointsWithDistance.sort((a, b) => a.distance - b.distance).slice(0, 40);
  }

  // Función para mostrar los puntos más cercanos en el mapa
  async function displayClosestPoints(lat, lon, jsonPath, N_P, gridData = null) {
    try {
      let closestPoints = await loadAndFilterPoints(lat, lon, jsonPath);
      if (gridData) {
        closestPoints = closestPoints.map(point => {
          const ondulacionCertificada = point.hElipsoidal - point.hNivelada;
          return {
            ...point,
            ondulacionCertificada,
            ondulacion: interpolarPunto(gridData, point.lat, point.lon),
            fuenteOndulacion: 'modelo',
          };
        });
      }

      map.eachLayer(layer => {
        if (layer instanceof L.Marker && layer !== userMarker) {
          map.removeLayer(layer);
        }
      });

      const calidades = rankearGrupo(closestPoints, N_P);
      closestPoints.forEach(point => {
        const cal   = calidades.get(point.name) || null;
        const icon  = cal ? hexIcon(cal.color) : hexagonIcon;
        const marker = L.marker([point.lat, point.lon], { icon }).addTo(map);

        const badgeHtml = cal ? `
          <div style="background:${cal.bg};border:1px solid ${cal.color};border-radius:6px;
               padding:4px 8px;margin-bottom:7px;text-align:center;">
            <span style="color:${cal.color};font-weight:700;font-size:11px;letter-spacing:0.08em;">
              ${cal.icon} ${cal.label}
            </span>
            <span class="niv-popup-meta">
              d=${formatoNumero(point.distance, 1)} km &nbsp;|&nbsp; |ΔN|=${formatoNumero(cal.dN, 3)} m
            </span>
          </div>` : '';

        marker.bindPopup(`
          <div style="font-family:'Segoe UI',sans-serif;font-size:12px;min-width:210px;">
            ${badgeHtml}
            <b>Nomenclatura:</b> ${point.name}<br>
            <b>H Nivelada:</b> ${formatoNumero(point.hNivelada, 4)} m<br>
            <b>h Elipsoidal:</b> ${formatoNumero(point.hElipsoidal, 4)} m<br>
            <b>N modelo:</b> ${formatoNumero(point.ondulacion, 4)} m<br>
            <b>Distancia:</b> ${formatoNumero(point.distance, 3)} km<br>
            <button class="btn btn-primary btn-sm mt-2 w-100"
              onclick="selectPoint('${point.name}', ${point.lat}, ${point.lon}, ${point.hNivelada}, ${point.hElipsoidal}, ${point.ondulacion}, ${point.distance}, ${point.ondulacionCertificada ?? point.hElipsoidal - point.hNivelada})">
              Seleccionar
            </button>
          </div>
        `, { maxWidth: 260 });

        marker.bindTooltip(point.name, {
          permanent: true, direction: "top", className: "custom-tooltip",
        });
      });

      map.setView([lat, lon], 10);
    } catch (err) {
      console.error("Error en displayClosestPoints:", err);
      nivToast("No se pudieron cargar los puntos cercanos.", "error");
    }
  }

  // ── GEOCOL2004: ondulación geoidal por interpolación bilineal ──────────
  function cabeceroGEOCOL(modelo = 'GEOCOL2004') {
    const ruta = modelo === 'GEOCOL2023'
      ? 'grids/Gravimetric_QGeoidCOL2023.txt'
      : 'grids/Geocol2004.txt';
    return fetch(ruta)
      .then(r => {
        if (!r.ok) throw new Error('No se pudo cargar ' + ruta);
        return r.text();
      })
      .then(data => {
        const lineas = data.split('\n');
        const cab    = lineas[0].trim().split(/\s+/);
        let dataOffset = 1;
        while (dataOffset < lineas.length && lineas[dataOffset].trim() === '') dataOffset++;
        return {
          minLatitud:    parseFloat(cab[0]),
          maxLatitud:    parseFloat(cab[1]),
          minLongitud:   parseFloat(cab[2]),
          maxLongitud:   parseFloat(cab[3]),
          incrementoLat: parseFloat(cab[4]),
          incrementoLon: parseFloat(cab[5]),
          dataOffset,
          data,
          lineas,
        };
      });
  }

  // Interpolación sincrónica dado el objeto 'd' ya cargado
  function interpolarPunto(d, lat, lon) {
    if (lat < d.minLatitud || lat > d.maxLatitud)   throw new Error('Latitud fuera del rango');
    if (lon < d.minLongitud || lon > d.maxLongitud) throw new Error('Longitud fuera del rango');

    const i = parseInt((d.maxLatitud - lat) / d.incrementoLat);
    const j = parseInt((lon - d.minLongitud) / d.incrementoLon);

    const latNodo = d.maxLatitud  - i * d.incrementoLat;
    const lonNodo = d.minLongitud + j * d.incrementoLon;

    const off   = d.dataOffset ?? 1;
    const lineas = d.lineas ?? d.data.split('\n');
    const fila1 = lineas[i + off    ].trim().split(/\s+/);
    const fila2 = lineas[i + off + 1].trim().split(/\s+/);

    const NO = parseFloat(fila1[j]);
    const NE = parseFloat(fila1[j + 1]);
    const SO = parseFloat(fila2[j]);
    const SE = parseFloat(fila2[j + 1]);

    const v = (latNodo - lat) / d.incrementoLat;
    const u = (lon - lonNodo)  / d.incrementoLon;
    return (1-u)*(1-v)*NO + u*(1-v)*NE + u*v*SE + (1-u)*v*SO;
  }

  // Carga GEOCOL2004 y calcula ondulación para un punto (usado en Procesar)
  function ondulacionGEOCOL(lat, lon, modelo = 'GEOCOL2004') {
    return cabeceroGEOCOL(modelo).then(d => interpolarPunto(d, lat, lon));
  }
  // ────────────────────────────────────────────────────────────────────────

  // Botón "Procesar"
  // Validación antes de procesar: cada error junto a su campo (window.msErrorCampo).
  // Antes, con los campos vacíos se procesaba el punto (0, 0) y el aviso decía
  // «Longitud fuera del rango», que no explicaba que faltaba el dato.
  function validarPunto() {
    const raiz = document.querySelector(".niv2-card[data-paso=\"1\"]") || document;
    window.msLimpiarErrores(raiz);
    const dec = document.querySelector("#myTab .nav-link.active")?.id === "elipsoidaldecimal-tab";
    const reglas = dec
      ? [["latitud-decimal", "Latitud", -90, 90, true], ["longitud-decimal", "Longitud", -180, 180, true]]
      : [["latitud-grados", "Grados de latitud", 0, 90, true], ["latitud-minutos", "Minutos", 0, 59.999999, false],
         ["latitud-segundos", "Segundos", 0, 59.999999, false], ["longitud-grados", "Grados de longitud", 0, 180, true],
         ["longitud-minutos", "Minutos", 0, 59.999999, false], ["longitud-segundos", "Segundos", 0, 59.999999, false]];
    let n = 0;
    for (const [id, nombre, min, max, obligatorio] of reglas) {
      const el = document.getElementById(id);
      if (!el) continue;
      const t = String(el.value || "").trim();
      const v = parseNumeroFlexible(t);
      let msg = "";
      if (!t) { if (obligatorio) msg = "Falta este dato."; }
      else if (isNaN(v)) msg = "Escriba un número.";
      else if (v < min || v > max) msg = nombre + ": entre " + min + " y " + (max >= 60 ? max : "59,99") + ".";
      if (msg) { window.msErrorCampo(el, msg); n++; }
    }
    if (n) { window.msEnfocarError(raiz); nivToast(n > 1 ? "Revise los " + n + " campos marcados." : "Revise el campo marcado.", "error"); }
    return !n;
  }

  document.getElementById("procesar").addEventListener("click", async () => {
    try {
      if (!validarPunto()) return;
      const { lat, lon } = getCoordinates();
      const jsonPath = "grids/nivelados.json";

      if (userMarker) {
        map.removeLayer(userMarker);
      }

      userMarker = L.marker([lat, lon], { icon: hexagonIcon }).addTo(map).bindPopup("Punto ingresado por el usuario").openPopup();
      map.setView([lat, lon], 10);

      let _gridData = null;
      const _modeloSel = document.querySelector('input[name="modelo-geoidal"]:checked')?.value || 'GEOCOL2023';
      try {
        _gridData = await cabeceroGEOCOL(_modeloSel);
        const N = interpolarPunto(_gridData, lat, lon);
        N_P_actual = N;
        document.getElementById("ondulacion").value = N.toFixed(3);
        const _dispN = document.getElementById("ondulacion-display");
        if (_dispN) _dispN.textContent = formatoNumero(N, 3);
        const _lbl = document.getElementById("ondulacion-modelo-lbl");
        if (_lbl) _lbl.textContent = `N ${_modeloSel}`;
        console.log(`Ondulación ${_modeloSel} calculada:`, N.toFixed(3));
      } catch (err) {
        console.error("Error modelo geoidal:", err.message);
        nivToast("No se pudo calcular con " + _modeloSel + ": " + err.message + ". Verifique que las coordenadas estén dentro del territorio colombiano.", "error");
      }

      await displayClosestPoints(lat, lon, jsonPath, N_P_actual, _gridData);
    } catch (err) {
      console.error("Error al procesar:", err.message);
      nivToast("Error al procesar: " + err.message, "error");
    }
  });

  function limpiarFormulario() {
    [
      'latitud-grados', 'latitud-minutos', 'latitud-segundos',
      'longitud-grados', 'longitud-minutos', 'longitud-segundos',
      'latitud-decimal', 'longitud-decimal',
      'altura-elipsoidal', 'ondulacion', 'Altura_Nivelada',
    ].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });

    const latHem = document.getElementById('latitud-hemisferio');
    const lonHem = document.getElementById('longitud-hemisferio');
    if (latHem) latHem.value = 'N';
    if (lonHem) lonHem.value = 'W';

    const latHint = document.getElementById('hem-lat-decimal');
    const lonHint = document.getElementById('hem-lon-decimal');
    if (latHint) latHint.textContent = '—';
    if (lonHint) lonHint.textContent = '—';

    // Limpiar vuelve al modelo vigente por defecto (QGeoidCOL2023).
    const geocol = document.querySelector('input[name="modelo-geoidal"][value="GEOCOL2023"]');
    if (geocol) { geocol.checked = true; geocol.dispatchEvent(new Event('change', { bubbles: true })); }

    const modeloLbl = document.getElementById('ondulacion-modelo-lbl');
    if (modeloLbl) modeloLbl.textContent = 'ζ QGeoidCOL2023';
    const displayN = document.getElementById('ondulacion-display');
    if (displayN) displayN.textContent = '—';
    const tipoLbl = document.getElementById('niv-ondulacion-tipo-lbl');
    if (tipoLbl) tipoLbl.textContent = 'Anomalía de Altura'; // QGeoidCOL2023 es cuasigeoidal (ζ)
    const disc = document.getElementById('niv-cuasi-disclaimer');
    if (disc) disc.style.display = 'block';
    selectedPoints.length = 0;
    N_P_actual = null;

    map.eachLayer(layer => {
      if (layer instanceof L.Marker) map.removeLayer(layer);
    });
    userMarker = null;
    map.setView([4.7110, -74.0721], 6);

    const memoria = document.getElementById('memoria-calculo');
    if (memoria) {
      memoria.innerHTML = '';
      memoria.style.display = 'none';
    }
    const validation = document.getElementById('validation-message');
    if (validation) validation.style.display = 'none';

    renderSelectedPoints();
  }

  document.getElementById("clearBtn").addEventListener("click", limpiarFormulario);

  // Botón "Calcular Nivelación"
  document.getElementById("calculate-leveling").addEventListener("click", async () => {
    try {
      if (selectedPoints.length < 2) {
        throw new Error("Debe seleccionar al menos dos puntos base para realizar el cálculo.");
      }

      const hElipsoidal_P = parseNumeroFlexible(document.getElementById("altura-elipsoidal").value);
      const nGEOCOLraw    = parseNumeroFlexible(document.getElementById("ondulacion").value);
      const nGEOCOL       = Number.isFinite(Number(N_P_actual)) ? N_P_actual : nGEOCOLraw;
      const modeloGeoidal = document.querySelector('input[name="modelo-geoidal"]:checked')?.value || 'GEOCOL2023';
      const modeloLabel   = modeloGeoidal === 'GEOCOL2023' ? 'QGeoidCOL2023' : 'GEOCOL2004';

      if (isNaN(hElipsoidal_P)) {
        throw new Error("Ingrese un valor válido para la altura elipsoidal.");
      }
      if (isNaN(nGEOCOLraw)) {
        throw new Error("La ondulación geoidal no fue calculada. Presione 'Procesar' primero con las coordenadas del punto.");
      }

      const gridData = await cabeceroGEOCOL(modeloGeoidal);
      const pointsForCalc = selectedPoints.map(p => {
        const ondulacionCertificada = Number.isFinite(Number(p.ondulacionCertificada))
          ? Number(p.ondulacionCertificada)
          : p.hElipsoidal - p.hNivelada;
        return {
          ...p,
          ondulacionCertificada,
          ondulacion: interpolarPunto(gridData, p.lat, p.lon),
          fuenteOndulacion: 'modelo',
        };
      });

      const dMin = Math.min(...pointsForCalc.map(p => p.distance));
      const nHibrido = {
        N_P: nGEOCOL,
        metodo: `Modelo ${modeloLabel} en punto y bases`,
        metodoSugerido: `Modelo ${modeloLabel} en punto y bases`,
        nSugerido: nGEOCOL,
        nGEOCOL,
        dMin,
        modeloLabel,
        usaModeloEnBases: true,
      };

      const userPoint = {
        hElipsoidal: hElipsoidal_P,
        ondulacion:  nHibrido.N_P,
      };

      const differences = calculateDifferences(userPoint, pointsForCalc);
      console.log("Diferencias Δh:", differences.deltaHi);
      console.log("Diferencias ΔN:", differences.deltaNi);
      console.log("Diferencias ΔH_GPS:", differences.deltaHGPSi);

      // Ajuste por mínimos cuadrados
      const lsq = calculateLeastSquares(differences.deltaHGPSi, pointsForCalc);
      const { V, L_corr, B, C, W, L, P, BL, BPT, BPTB, BPTB_inv } = lsq;

      const correctedHeights = pointsForCalc.map((point, i) => ({
        name: point.name,
        hNivelada: point.hNivelada,
        Lcorr: L_corr[i],
        hCorr: point.hNivelada + L_corr[i],
      }));
      const avgHeight = correctedHeights.reduce((s, r) => s + r.hCorr, 0) / correctedHeights.length;
      const alturaMostrada = Math.round(avgHeight * 10) / 10;
      document.getElementById("Altura_Nivelada").value = formatoNumero(alturaMostrada, 3);
      document.dispatchEvent(new CustomEvent("niv:resultado", { detail: { h: hElipsoidal_P, N: nGEOCOL, H: alturaMostrada, nBases: selectedPoints.length } }));
      renderCalculations({
        userPoint,
        nHibrido,
        selectedPoints: pointsForCalc,
        deltaHi:    differences.deltaHi,
        deltaNi:    differences.deltaNi,
        deltaHGPSi: differences.deltaHGPSi,
        L, C, B, P, BL, W, BPT, BPTB, BPTB_inv,
        V, L_corr,
        correctedHeights,
        avgHeight,
        alturaMostrada,
      });
    } catch (err) {
      console.error(err);
      nivToast("Error en el cálculo: " + err.message, "error");
    }
  });
  function constructMatrixB(cLength, n) {
    const B = []; // Matriz B
  
    for (let i = 0; i < cLength; i++) {
      const row = Array(n).fill(0); // Inicializamos una fila con ceros
      row[i] = 1; // Columna correspondiente al primer punto de la resta
      row[i + 1] = -1; // Columna correspondiente al segundo punto de la resta
      B.push(row); // Añadimos la fila a la matriz B
    }
  
    console.log("Matriz B:");
    B.forEach(row => console.log(row));
    return B;
  }
  
  function calculateVectorC(stations) {
    const C = [];
    const calculations = []; // Para registrar las restas realizadas y sus posiciones
  
    // Iterar sobre las estaciones en pares consecutivos
    for (let i = 0; i < stations.length - 1; i++) {
      const currentNivelada = stations[i].hNivelada; // Altura nivelada de la estación actual
      const nextNivelada = stations[i + 1].hNivelada; // Altura nivelada de la estación siguiente
  
      // Calcular la diferencia
      const diferencia = nextNivelada - currentNivelada;
      C.push(diferencia.toFixed(4)); // Guardar en el vector \( C \), redondeado a 4 decimales
  
      // Registrar la resta realizada y las posiciones
      calculations.push({
        resta: `${currentNivelada} (posición ${i}) - ${nextNivelada} (posición ${i + 1})`,
        resultado: diferencia.toFixed(4),
      });
    }
  
    // Mostrar los cálculos realizados
    console.log("Cálculo del Vector C (secuencial):");
    calculations.forEach(calc => {
      console.log(`Resta: ${calc.resta} = ${calc.resultado}`);
    });
  
    return C; // Devolver el vector \( C \)
  }
  
  // Función para calcular ajustes por mínimos cuadrados
  function calculateLeastSquares(deltaHGPSi, stations) {
    const n = stations.length;
  
    if (n < 2) {
      throw new Error("Se requieren al menos dos estaciones para realizar el ajuste por mínimos cuadrados.");
    }
  
    if (deltaHGPSi.some(value => isNaN(value))) {
      throw new Error("Las diferencias ΔH_GPS contienen valores inválidos.");
    }
  
 
    // Vector C
    const C = calculateVectorC(stations); // Llamada para calcular el vector C
     console.log("Vector C:", C); // Imprimir el vector C completo

        // Matriz B
    const B = constructMatrixB(C.length, stations.length); // Construir \( B \) dinámicamente
    console.log("Matriz B Calculada:", B);
    
      console.log("B:", B);
    // Vector L
    const L = deltaHGPSi.map(value => parseFloat(value.toFixed(4)));
    console.log("L", L);
    // Matriz P
    const P = Array(n)
      .fill(0)
      .map((_, i) => {
        return Array(n)
          .fill(0)
          .map((_, j) => (i === j ? 1 : 0));
      });
      console.log("P", P);
    const BL = multiplyMatrixVector(B, L);
    console.log("BL", BL);
    const W = subtractVectors(C, BL);
    console.log("W", W);
    const BPT = multiplyMatrices(B, P);
    console.log("BPT", BPT);
    const BPTB = multiplyMatrices(BPT, transposeMatrix(B));
    console.log("BPTB", BPTB);
    const BPTB_inv = invertMatrix(BPTB);
    console.log("BPTB_inv", BPTB_inv);
  
    const V = multiplyMatrixVector(
      multiplyMatrices(multiplyMatrices(P, transposeMatrix(B)), BPTB_inv),
      W
    );
    console.log("V", V);
    const L_corr = L.map((value, i) => value + V[i]);
    console.log("L_corr", L_corr);
  
    return { V, L_corr, B, C, W, L, P, BL, BPT, BPTB, BPTB_inv };
  }
  

  // ── Helpers de renderizado ────────────────────────────────────────────────
  function _fmt(v, d) { return formatoNumero(parseFloat(v), d); }

  function _vecTable(vals, names, d) {
    return '<table class="table table-sm table-bordered mc-tbl mb-0"><tbody>' +
      vals.map((v, i) =>
        `<tr><th>${names ? names[i] : i + 1}</th><td class="text-end">${_fmt(v, d)}</td></tr>`
      ).join('') +
      '</tbody></table>';
  }

  function _matTable(mat, rowNames, colNames, d) {
    let h = '<div class="table-responsive"><table class="table table-sm table-bordered mc-tbl mb-0">';
    if (colNames) {
      h += '<thead><tr><th></th>' + colNames.map(c => `<th class="text-center">${c}</th>`).join('') + '</tr></thead>';
    }
    h += '<tbody>';
    mat.forEach((row, i) => {
      h += '<tr>' + (rowNames ? `<th>${rowNames[i]}</th>` : '');
      row.forEach(v => { h += `<td class="text-end">${_fmt(v, d)}</td>`; });
      h += '</tr>';
    });
    h += '</tbody></table></div>';
    return h;
  }

  function _step(num, title, body, formula) {
    return `<div class="card mb-3">
      <div class="card-header py-1 d-flex align-items-center gap-2">
        <span class="badge bg-primary">${num}</span>
        <span class="fw-semibold small">${title}</span>
        ${formula ? `<span class="ms-auto text-muted small fst-italic">${formula}</span>` : ''}
      </div>
      <div class="card-body p-2">${body}</div>
    </div>`;
  }
  // ─────────────────────────────────────────────────────────────────────────

  // ── Construcción de la card de N_P ────────────────────────────────────────
  function buildNpCard(nh) {
    const modeloLabel = nh.modeloLabel || 'GEOCOL2004';

    return `<div class="card mb-4 border-primary">
  <div class="card-header py-1 d-flex align-items-center gap-2">
    <i class="bi bi-layers-fill text-primary"></i>
    <strong class="small">Determinación de N<sub>P</sub> por modelo</strong>
    <span class="ms-auto badge bg-primary">${nh.metodo}</span>
  </div>
  <div class="card-body p-2">
    <div class="rounded p-2" style="border:2px solid rgba(34,197,94,0.9);box-shadow:0 0 0 2px rgba(34,197,94,0.18);text-align:center;">
      <div class="text-muted small">Modelo ${modeloLabel} interpolado</div>
      <div class="fw-bold" style="color:#22c55e;font-size:1rem;">${_fmt(nh.N_P, 4)} m</div>
      <div class="text-muted" style="font-size:0.68rem;">N<sub>P</sub> en el punto de interés</div>
    </div>
    <div class="d-flex align-items-center gap-2 mt-2">
      <span class="badge bg-success">Criterio MAGNA 5</span>
      <span class="text-muted small">Las bases también usan N interpolada del modelo para el ajuste.</span>
    </div>
  </div>
</div>`;
  }
  // ─────────────────────────────────────────────────────────────────────────

  function renderCalculations(d) {
    const el = document.getElementById("memoria-calculo");
    el.style.display = "block";

    const n   = d.selectedPoints.length;
    const ni  = n - 1;
    const names     = d.selectedPoints.map(p => p.name);
    const pairNames = d.selectedPoints.slice(0, -1).map((p, i) =>
      `${p.name}→${d.selectedPoints[i + 1].name}`);
    const fNames = pairNames.map((_, i) => `f${i + 1}`);

    const nh = d.nHibrido;
    const _badge = '<span class="badge bg-secondary">d<sub>min</sub> = ' + _fmt(nh.dMin, 1) + ' km</span>';
    const _npCard = buildNpCard(nh);

    let html = `<hr>
<div class="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
  <h5 class="fw-bold mb-0"><i class="bi bi-calculator me-2"></i>Memoria de Cálculo — Ajuste por Mínimos Cuadrados GNSS</h5>
</div>
<div class="d-flex flex-wrap gap-2 mb-3">
  <span class="badge bg-secondary">n = ${n} puntos base</span>
  <span class="badge bg-secondary">h<sub>P</sub> = ${_fmt(d.userPoint.hElipsoidal, 4)} m</span>
  ${_badge}
</div>

${_npCard}`;

    // Paso 1 — Tabla de diferencias
    html += _step(1, 'Diferencias observadas por punto base',
      `<div class="table-responsive">
        <table class="table table-sm table-bordered mc-tbl mb-0">
          <thead><tr>
            <th>Punto</th><th>h<sub>i</sub> (m)</th><th>N<sub>i</sub> (m)</th>
            <th>Δh<sub>i</sub></th><th>ΔN<sub>i</sub></th>
            <th class="table-primary">ΔH<sub>GPS,i</sub></th>
          </tr></thead>
          <tbody>
            <tr class="table-warning">
              <td><strong>P (usuario)</strong></td>
              <td class="text-end">${_fmt(d.userPoint.hElipsoidal, 4)}</td>
              <td class="text-end">${_fmt(d.userPoint.ondulacion, 4)}</td>
              <td class="text-center text-muted" colspan="3">— punto de interés —</td>
            </tr>
            ${d.selectedPoints.map((p, i) => `
            <tr>
              <td><strong>${p.name}</strong></td>
              <td class="text-end">${_fmt(p.hElipsoidal, 4)}</td>
              <td class="text-end">${_fmt(p.ondulacion, 4)}</td>
              <td class="text-end">${_fmt(d.deltaHi[i], 4)}</td>
              <td class="text-end">${_fmt(d.deltaNi[i], 4)}</td>
              <td class="text-end table-primary"><strong>${_fmt(d.deltaHGPSi[i], 4)}</strong></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`,
      'Δh<sub>i</sub> = h<sub>P</sub>−h<sub>i</sub> | ΔN<sub>i</sub> = N<sub>P</sub>−N<sub>i</sub> | ΔH<sub>GPS</sub> = Δh−ΔN');

    // Paso 2 — Vector L
    html += _step(2, `Vector de observaciones L (${n}×1)`,
      _vecTable(d.L, names, 4),
      'L = ΔH<sub>GPS,i</sub>');

    // Paso 3 — Vector C
    html += _step(3, `Vector de diferencias C (${ni}×1)`,
      _vecTable(d.C, pairNames, 4),
      'C<sub>i</sub> = H<sub>niv,i+1</sub> − H<sub>niv,i</sub>');

    // Paso 4 — Matriz B
    html += _step(4, `Matriz de diseño B (${ni}×${n})`,
      _matTable(d.B, fNames, names, 0),
      'B ∈ ℝ<sup>(n−1)×n</sup>');

    // Paso 5 — Matriz P
    html += _step(5, `Matriz de pesos P (${n}×${n}) — Identidad`,
      _matTable(d.P, names, names, 0),
      'P = I<sub>n</sub>');

    // Paso 6 — B·L
    html += _step(6, `Producto B·L (${ni}×1)`,
      _vecTable(d.BL, fNames.map((_, i) => `(BL)<sub>${i+1}</sub>`), 4),
      'BL = B × L');

    // Paso 7 — W = C − B·L
    html += _step(7, `Vector de discrepancias W (${ni}×1)`,
      _vecTable(d.W, fNames.map((_, i) => `W<sub>${i+1}</sub>`), 6),
      'W = C − B·L');

    // Paso 8 — B·P
    html += _step(8, `Producto B·P (${ni}×${n})`,
      _matTable(d.BPT, fNames, names, 4),
      'BP = B × P');

    // Paso 9 — B·P·Bᵀ
    html += _step(9, `Producto B·P·Bᵀ (${ni}×${ni})`,
      _matTable(d.BPTB, fNames, fNames, 4),
      'BPB<sup>T</sup> = B × P × B<sup>T</sup>');

    // Paso 10 — (B·P·Bᵀ)⁻¹
    html += _step(10, `Inversa (B·P·Bᵀ)⁻¹ (${ni}×${ni})`,
      _matTable(d.BPTB_inv, fNames, fNames, 6),
      '(BPB<sup>T</sup>)<sup>−1</sup>');

    // Paso 11 — Vector V
    html += _step(11, `Vector de correcciones V (${n}×1)`,
      _vecTable(d.V, names, 6),
      'V = P·B<sup>T</sup>·(BPB<sup>T</sup>)<sup>−1</sup>·W');

    // Paso 12 — L* = L + V
    html += _step(12, `Observaciones corregidas L* (${n}×1)`,
      `<table class="table table-sm table-bordered mc-tbl mb-0">
        <thead><tr>
          <th>Punto</th><th class="text-end">L<sub>i</sub></th>
          <th class="text-end">V<sub>i</sub></th>
          <th class="text-end table-info">L*<sub>i</sub></th>
        </tr></thead>
        <tbody>${d.selectedPoints.map((p, i) => `
          <tr>
            <td>${p.name}</td>
            <td class="text-end">${_fmt(d.L[i], 4)}</td>
            <td class="text-end">${_fmt(d.V[i], 6)}</td>
            <td class="text-end table-info"><strong>${_fmt(d.L_corr[i], 4)}</strong></td>
          </tr>`).join('')}
        </tbody>
      </table>`,
      'L* = L + V');

    // Paso 13 — Alturas corregidas
    html += _step(13, 'Alturas niveladas corregidas H*',
      `<table class="table table-sm table-bordered mc-tbl mb-0">
        <thead><tr>
          <th>Punto</th>
          <th class="text-end">H<sub>niv</sub> (m)</th>
          <th class="text-end">L*<sub>i</sub> (m)</th>
          <th class="text-end table-success">H*<sub>i</sub> (m)</th>
        </tr></thead>
        <tbody>${d.correctedHeights.map(r => `
          <tr>
            <td>${r.name}</td>
            <td class="text-end">${_fmt(r.hNivelada, 4)}</td>
            <td class="text-end">${_fmt(r.Lcorr, 4)}</td>
            <td class="text-end table-success"><strong>${_fmt(r.hCorr, 4)}</strong></td>
          </tr>`).join('')}
        </tbody>
      </table>`,
      'H* = H<sub>niv</sub> + L*');

    // Análisis de outliers
    const residuos = d.correctedHeights.map(r => ({ name: r.name, res: Math.abs(r.hCorr - d.avgHeight) }));
    const maxRes   = Math.max(...residuos.map(r => r.res));
    const umbral   = Math.max(0.05, 2 * (residuos.reduce((s,r) => s + r.res, 0) / residuos.length));
    const outliers = residuos.filter(r => r.res > umbral);

    if (outliers.length > 0) {
      html += `<div class="alert alert-warning py-2 mt-2 mb-2" style="font-size:0.82rem;">
        <i class="bi bi-exclamation-triangle-fill me-2"></i>
        <strong>Puntos con residuo elevado</strong> (|H*<sub>i</sub> − H̄| > ${formatoNumero(umbral, 3)} m) —
        considere excluirlos si son distantes o tienen |ΔN| alto:<br>
        <span class="ms-3">
          ${outliers.map(r =>
            `<strong>${r.name}</strong> <span class="text-muted">(Δ = ${formatoNumero(r.res, 4)} m)</span>`
          ).join(' &nbsp;·&nbsp; ')}
        </span>
      </div>`;
    } else {
      html += `<div class="alert alert-info py-1 mt-2 mb-2" style="font-size:0.8rem;">
        <i class="bi bi-check-circle me-1"></i>
        Todos los puntos son consistentes (residuo máximo = ${formatoNumero(maxRes, 4)} m).
      </div>`;
    }

    // Resultado final
    html += `<div class="alert alert-success mt-3">
      <i class="bi bi-check-circle-fill me-2"></i>
      <strong>Altura Nivelada Final:</strong>
      <span class="fs-5 fw-bold ms-2">${_fmt(d.alturaMostrada ?? d.avgHeight, 3)} m</span>
      <span class="text-muted ms-3 small">Resultado mostrado con redondeo a 0.1 m</span>
    </div>`;

    el.innerHTML = html;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Función para calcular diferencias
  function calculateDifferences(userPoint, stations) {
    const { hElipsoidal: hTG13, ondulacion: NTG13 } = userPoint;

    const deltaHi = [];
    const deltaNi = [];
    const deltaHGPSi = [];

    stations.forEach(station => {
      const { hElipsoidal: hElipsoidalStation, ondulacion: NNPi } = station;

      const deltaHiValue = hTG13 - hElipsoidalStation;
      const deltaNiValue = NTG13 - NNPi;
      const deltaHGPSiValue = deltaHiValue - deltaNiValue;

      deltaHi.push(deltaHiValue);
      deltaNi.push(deltaNiValue);
      deltaHGPSi.push(deltaHGPSiValue);
    });

    return { deltaHi, deltaNi, deltaHGPSi };
  }

  // Funciones matemáticas auxiliares para matrices
  function multiplyMatrices(A, B) {
    return A.map(row => B[0].map((_, i) => row.reduce((sum, val, j) => sum + val * B[j][i], 0)));
  }

  function multiplyMatrixVector(A, v) {
    return A.map(row => row.reduce((sum, val, i) => sum + val * v[i], 0));
  }

  function subtractVectors(v1, v2) {
    return v1.map((val, i) => val - v2[i]);
  }

  function transposeMatrix(matrix) {
    return matrix[0].map((_, colIndex) => matrix.map(row => row[colIndex]));
  }

  function invertMatrix(matrix) {
    return math.inv(matrix); // Requiere math.js
  }
});
