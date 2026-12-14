// Campos numéricos escritos a mano (Norte, Este, X, Y, Z...).
//
// Antes este script reagrupaba de a 3 con espacios mientras se escribía, lo que
// deformaba lo tecleado y lo que se pegaba desde Excel. Ahora no se toca el
// texto del campo: se acepta punto o coma como separador decimal y, al leer,
// se ignoran los separadores de miles (punto o espacio). Ver parseNumero()
// en src/class/formato.js.
(function () {
  let parseNumero;
  try {
    ({ parseNumero } = require('../class/formato.js'));
  } catch (e) {
    parseNumero = (s) => parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));
  }

  // Convierte "1.584.218,035896", "1584218,035896" o "1584218.035896" a Number.
  function parseNumeroFormateado(str) {
    if (str === null || str === undefined || str === '') return NaN;
    return parseNumero(str);
  }

  // Se conservan por compatibilidad con código que aún las llame.
  function formatearMiles(raw) { return raw == null ? '' : String(raw); }
  function initFormatoMiles() {}

  window.parseNumeroFormateado = parseNumeroFormateado;
  window.formatearMiles = formatearMiles;
  window.initFormatoMiles = initFormatoMiles;
})();
