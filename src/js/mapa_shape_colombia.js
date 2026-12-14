(function () {
  const PANE_NAME = "magna-shape-colombia";
  const SHAPE_URL = "../data/municipios_agosto_2023_simplify.geojson";

  const COLORES_DEPARTAMENTOS = {
    Amazonas: { color: "rgba(23, 165, 137, 0.5)", border: "rgba(23, 165, 137, 1)" },
    Antioquia: { color: "rgba(243, 156, 18, 0.5)", border: "rgba(243, 156, 18, 1)" },
    Arauca: { color: "rgba(136, 78, 160, 0.5)", border: "rgba(136, 78, 160, 1)" },
    "Atlántico": { color: "rgba(231, 76, 60, 0.5)", border: "rgba(231, 76, 60, 1)" },
    "Bolívar": { color: "rgba(39, 174, 96, 0.5)", border: "rgba(39, 174, 96, 1)" },
    "Boyacá": { color: "rgba(22, 160, 133, 0.5)", border: "rgba(22, 160, 133, 1)" },
    Caldas: { color: "rgba(250, 128, 114, 0.5)", border: "rgba(250, 128, 114, 1)" },
    "Caquetá": { color: "rgba(208, 46, 146, 0.5)", border: "rgba(208, 46, 146, 1)" },
    Casanare: { color: "rgba(209, 118, 48, 0.5)", border: "rgba(209, 118, 48, 1)" },
    Cauca: { color: "rgba(250, 128, 114, 0.5)", border: "rgba(250, 128, 114, 1)" },
    Cesar: { color: "rgba(114, 31, 129, 0.5)", border: "rgba(114, 31, 129, 1)" },
    "Chocó": { color: "rgba(39, 174, 96, 0.5)", border: "rgba(39, 174, 96, 1)" },
    Cundinamarca: { color: "rgba(208, 46, 146, 0.5)", border: "rgba(208, 46, 146, 1)" },
    "Córdoba": { color: "rgba(208, 46, 146, 0.5)", border: "rgba(208, 46, 146, 1)" },
    "Guainía": { color: "rgba(231, 76, 60, 0.5)", border: "rgba(231, 76, 60, 1)" },
    Guaviare: { color: "rgba(39, 174, 96, 0.5)", border: "rgba(39, 174, 96, 1)" },
    Huila: { color: "rgba(136, 78, 160, 0.5)", border: "rgba(136, 78, 160, 1)" },
    "La Guajira": { color: "rgba(209, 118, 48, 0.5)", border: "rgba(209, 118, 48, 1)" },
    Magdalena: { color: "rgba(145, 240, 67, 0.5)", border: "rgba(145, 240, 67, 1)" },
    Meta: { color: "rgba(243, 156, 18, 0.5)", border: "rgba(243, 156, 18, 1)" },
    "Nariño": { color: "rgba(231, 76, 60, 0.5)", border: "rgba(231, 76, 60, 1)" },
    "Norte de Santander": { color: "rgba(231, 76, 60, 0.5)", border: "rgba(231, 76, 60, 1)" },
    Putumayo: { color: "rgba(244, 208, 63, 0.5)", border: "rgba(244, 208, 63, 1)" },
    "Quindío": { color: "rgba(231, 76, 60, 0.5)", border: "rgba(231, 76, 60, 1)" },
    Risaralda: { color: "rgba(114, 31, 129, 0.5)", border: "rgba(114, 31, 129, 1)" },
    "San Andrés y Providencia": { color: "rgba(145, 240, 67, 0.5)", border: "rgba(145, 240, 67, 1)" },
    Santander: { color: "rgba(250, 128, 114, 0.5)", border: "rgba(250, 128, 114, 1)" },
    Sucre: { color: "rgba(244, 208, 63, 0.5)", border: "rgba(244, 208, 63, 1)" },
    Tolima: { color: "rgba(22, 160, 133, 0.5)", border: "rgba(22, 160, 133, 1)" },
    "Valle del Cauca": { color: "rgba(244, 208, 63, 0.5)", border: "rgba(244, 208, 63, 1)" },
    "Vaupés": { color: "rgba(250, 128, 114, 0.5)", border: "rgba(250, 128, 114, 1)" },
    Vichada: { color: "rgba(145, 240, 67, 0.5)", border: "rgba(145, 240, 67, 1)" },
  };

  function obtenerDepartamento(feature) {
    const props = feature && feature.properties ? feature.properties : {};
    return props.Depto || props.departamento || props.DEPTO || props.NOMBRE_DPT || "";
  }

  function estiloMunicipio(feature) {
    const departamento = obtenerDepartamento(feature);
    const colors = COLORES_DEPARTAMENTOS[departamento] || {
      color: "rgba(59, 130, 246, 0.35)",
      border: "rgba(37, 99, 235, 0.85)",
    };

    return {
      fillColor: colors.color,
      color: colors.border,
      weight: 1,
      opacity: 0.9,
      fillOpacity: 0.5,
      interactive: false,
    };
  }

  function asegurarPane(map) {
    if (!map || typeof map.getPane !== "function") return;
    let pane = map.getPane(PANE_NAME);
    if (!pane && typeof map.createPane === "function") {
      pane = map.createPane(PANE_NAME);
    }
    if (pane) {
      pane.style.zIndex = "350";
      pane.style.pointerEvents = "none";
    }
  }

  async function agregarShapeColombia(map, options = {}) {
    if (!map || typeof L === "undefined" || typeof L.geoJSON !== "function") return null;
    if (map.__magnaShapeColombia) return map.__magnaShapeColombia;

    asegurarPane(map);

    try {
      const response = await fetch(options.url || SHAPE_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const layer = L.geoJSON(data, {
        pane: PANE_NAME,
        style: estiloMunicipio,
        interactive: false,
      }).addTo(map);
      map.__magnaShapeColombia = layer;
      return layer;
    } catch (error) {
      console.error("No se pudo cargar el shape de Colombia:", error);
      return null;
    }
  }

  window.agregarShapeColombia = agregarShapeColombia;
})();
