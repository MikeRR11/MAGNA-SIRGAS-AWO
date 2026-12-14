// Al pegar coordenadas en los campos de entrada (todas las pantallas; se
// carga desde partials/menu.ejs), el texto se ajusta para que sea válido:
//   - número: sin espacios, sin separadores de miles ni unidades, coma decimal
//     («1.584.218,035896 m» → «1584218,035896»; «-74.0758» → «-74,0758»);
//   - ángulo sexagesimal («N6°07'17.00346"», «75 32 27,81 W») pegado en el
//     campo de grados: se reparte en grados, minutos, segundos y hemisferio;
//     pegado en un campo decimal: se convierte a grados decimales;
//   - varias celdas de una fila de Excel (tabulador, punto y coma o salto de
//     línea): llenan este campo y los siguientes del mismo bloque, en orden.
// Si el texto no es un número ni un ángulo, se pega tal cual.
(function () {
  if (window.__pegadoActivo) return;
  window.__pegadoActivo = true;
  let F;
  try { F = require('../class/formato.js'); } catch (e) { return; }

  const sepActual = () => (F.separadorDecimalCopia ? F.separadorDecimalCopia() : ',');
  const conSep = (n) => F.conSeparador(n);

  const NO_NUMERICOS = /nombre|detalle|origen-usuario|buscar|fecha|pl-/i;

  function esCampoNumerico(el) {
    return el && el.tagName === 'INPUT' && !el.readOnly && !el.disabled
      && /^(text|search|number|)$/i.test(el.type || '') && !NO_NUMERICOS.test(el.id || '');
  }

  function poner(el, valor) {
    if (!el) return;
    if (el.tagName === 'SELECT') {
      if ([...el.options].some(o => o.value === valor)) el.value = valor; else return;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    // Un campo type="number" solo admite el punto como decimal, sea cual sea el selector.
    el.value = el.type === 'number' ? String(valor).replace(',', '.') : valor;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // Campos hermanos de un grupo sexagesimal, según cómo nombra cada vista sus ids.
  function hermanosGMS(id) {
    const pares = [['grados', 'minutos', 'segundos', 'hemisferio'], ['_gg_', '_mm_', '_ss_', null]];
    for (const [g, m, s, h] of pares) {
      if (id.includes(g)) {
        return {
          m: document.getElementById(id.replace(g, m)),
          s: document.getElementById(id.replace(g, s)),
          h: h ? document.getElementById(id.replace(g, h)) : null,
        };
      }
    }
    return null;
  }

  const esLongitud = (id) => /lon|long|lambda/i.test(id);

  // Campos de entrada visibles del mismo bloque (pestaña, tarjeta o formulario).
  function camposSiguientes(el) {
    const bloque = el.closest('.tab-pane, form, .ct-card-body, .ce-card-body, .oi-card-body, .vi-card-body, .cg-card-body, .card-body') || document.body;
    const todos = [...bloque.querySelectorAll('input')].filter(i => esCampoNumerico(i) && i.offsetParent);
    return todos.slice(todos.indexOf(el));
  }

  document.addEventListener('paste', (e) => {
    const el = e.target;
    if (!esCampoNumerico(el) || !e.clipboardData) return;
    const texto = e.clipboardData.getData('text/plain');
    if (!texto || !texto.trim()) return;

    // 1) Varias celdas (fila o columna de Excel): un valor por campo.
    const partes = texto.replace(/\r?\n$/, '').split(/\t|;|\r?\n/).map(t => t.trim()).filter(t => t !== '');
    if (partes.length > 1 && partes.every(p => F.normalizarIngreso(p) !== null)) {
      const campos = camposSiguientes(el);
      if (campos.length > 1) {
        e.preventDefault();
        partes.slice(0, campos.length).forEach((p, i) => poner(campos[i], conSep(F.normalizarIngreso(p))));
        return;
      }
    }

    // 2) Ángulo sexagesimal.
    const gms = F.parseGMS(texto);
    if (gms) {
      const id = el.id || '';
      const hermanos = hermanosGMS(id);
      e.preventDefault();
      if (hermanos && hermanos.m && hermanos.s) {
        poner(el, String(gms.grados));
        poner(hermanos.m, String(gms.minutos));
        poner(hermanos.s, conSep(gms.segundos));
        const hem = gms.hemisferio || (gms.negativo ? (esLongitud(id) ? 'W' : 'S') : null);
        if (hem && hermanos.h) poner(hermanos.h, hem);
      } else {
        let dec = gms.grados + gms.minutos / 60 + F.parseNumero(gms.segundos) / 3600;
        if (gms.negativo || gms.hemisferio === 'S' || gms.hemisferio === 'W') dec = -dec;
        poner(el, conSep(F.formatoCopia(dec, 12)));
      }
      return;
    }

    // 3) Número suelto.
    const n = F.normalizarIngreso(texto);
    if (n !== null) {
      e.preventDefault();
      // Respeta lo que ya hay en el campo si se pega en medio de un texto.
      const ini = el.selectionStart, fin = el.selectionEnd;
      const actual = el.value || '';
      const completo = (ini === 0 && fin === actual.length) || actual === '';
      poner(el, conSep(completo ? n : (F.normalizarIngreso(actual.slice(0, ini) + n + actual.slice(fin)) || n)));
    }
  }, true);

  // Teclado: el punto normal, la coma y el punto del teclado numérico (que en
  // distribución española da coma) producen siempre el separador elegido.
  document.addEventListener('keydown', (e) => {
    const el = e.target;
    if (!esCampoNumerico(el) || e.ctrlKey || e.metaKey || e.altKey) return;
    const esDecimal = e.key === '.' || e.key === ',' || e.key === 'Decimal' || e.code === 'NumpadDecimal';
    if (!esDecimal) return;
    const sep = sepActual();
    if (e.key === sep && e.code !== 'NumpadDecimal') return; // ya es el correcto
    e.preventDefault();
    if (typeof el.setRangeText === 'function' && el.type !== 'number') {
      el.setRangeText(sep, el.selectionStart, el.selectionEnd, 'end');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, true);

  // Al salir de un campo escrito a mano con espacios o miles, se normaliza.
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (!esCampoNumerico(el) || !el.value) return;
    if (!/\s|[.,].*[.,]/.test(el.value)) return;
    const n = F.normalizarIngreso(el.value);
    const nn = conSep(n);
    if (n !== null && nn !== el.value) { el.value = nn; el.dispatchEvent(new Event('input', { bubbles: true })); }
  }, true);
})();
