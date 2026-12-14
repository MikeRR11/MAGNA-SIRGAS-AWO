// Copia limpia para Excel en todas las pantallas (se carga desde partials/menu.ejs).
//
// En pantalla los números llevan punto de miles ("1.584.218,035896"); lo que va
// al portapapeles lleva solo la coma decimal ("1584218,035896"), sin espacios
// ni unidades. Aplica a la selección manual (Ctrl+C, menú contextual) en
// campos, resultados y tablas, y a los botones que usen window.copiarParaExcel.
(function () {
  if (window.__copiaExcelActiva) return;
  window.__copiaExcelActiva = true;

  let limpiarTextoCopia, parseNumero, separadorDecimalCopia, modoSeparadorDecimal, fijarSeparadorDecimalCopia, reformatearPantalla, normalizarIngreso, conSeparador;
  try {
    ({ limpiarTextoCopia, parseNumero, separadorDecimalCopia, modoSeparadorDecimal, fijarSeparadorDecimalCopia, reformatearPantalla, normalizarIngreso, conSeparador } = require('../class/formato.js'));
  } catch (e) {
    limpiarTextoCopia = (t) => t;
    parseNumero = (t) => Number(String(t).replace(',', '.'));
    separadorDecimalCopia = () => '.';
    modoSeparadorDecimal = () => '.';
    fijarSeparadorDecimalCopia = () => {};
    reformatearPantalla = (t) => t;
    normalizarIngreso = () => null;
    conSeparador = (t) => t;
  }

  // Restaura la preferencia guardada del separador decimal (Punto/Coma/Auto). Sin preferencia guardada: Punto. «Auto» se guarda
  // de forma explícita para distinguir la elección del valor por defecto.
  try { fijarSeparadorDecimalCopia(localStorage.getItem('msSepDecimal')); } catch (e) { /* sin almacenamiento */ }

  function esCampoTexto(el) {
    return el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|tel|url|)$/i.test(el.type || '')));
  }

  function textoSeleccionado() {
    const el = document.activeElement;
    if (esCampoTexto(el)) {
      const ini = el.selectionStart, fin = el.selectionEnd;
      // Campo de resultado enfocado sin selección: Ctrl+C copia el valor entero.
      if (ini === fin) return el.readOnly ? el.value : '';
      return el.value.substring(ini, fin);
    }
    const sel = window.getSelection ? window.getSelection() : null;
    return sel ? sel.toString() : '';
  }

  document.addEventListener('copy', (e) => {
    const texto = textoSeleccionado();
    if (!texto || !e.clipboardData) return;
    // Un número escrito a mano (campo editable) se copia como lo lee el cálculo
    // (parseNumero/normalizarIngreso): con Coma, «-75.123» es -75,123 y no -75123.
    // Los resultados de solo lectura los escribe la app y siguen limpiarTextoCopia.
    const el = document.activeElement;
    const escrito = esCampoTexto(el) && !el.readOnly ? normalizarIngreso(texto) : null;
    e.clipboardData.setData('text/plain', escrito !== null ? conSeparador(escrito) : limpiarTextoCopia(texto));
    e.preventDefault();
  }, true);

  // Ctrl+C en un campo de resultado (solo lectura) sin selección: el navegador
  // no dispara "copy" si no hay selección, así que se copia a mano.
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'c') return;
    const el = document.activeElement;
    if (esCampoTexto(el) && el.readOnly && el.selectionStart === el.selectionEnd && el.value) {
      copiarParaExcel(el.value);
      e.preventDefault();
    }
  }, true);

  function copiarParaExcel(texto) {
    const limpio = limpiarTextoCopia(String(texto == null ? '' : texto));
    // El proceso principal escribe en el portapapeles (ver main.js); si no está
    // disponible, se usa la API del navegador.
    try {
      const { ipcRenderer } = require('electron');
      return ipcRenderer.invoke('portapapeles-escribir', limpio).then(() => limpio);
    } catch (e) {
      if (navigator.clipboard) return navigator.clipboard.writeText(limpio).then(() => limpio);
      return Promise.reject(e);
    }
  }

  window.copiarParaExcel = copiarParaExcel;
  window.limpiarTextoCopia = limpiarTextoCopia;

  // ── Botón «copiar» junto a cada resultado ───────────────────────────
  // Se agrega a todo campo de solo lectura (los resultados de cada módulo),
  // para pasar coordenada por coordenada a la planilla con un clic. Un campo
  // puede excluirse con data-sin-copia.
  // Estilos: src/scss/sistema.css (.cx-copia, .cx-copia-btn).

  function nombreCampo(input) {
    const id = input.id;
    const lbl = (id && document.querySelector(`label[for="${id}"]`))
      || input.closest('div') && input.closest('div').querySelector('label, .ce-label, .vi-vel-label, .niv-result-lbl, .oi-result-caption');
    return lbl ? lbl.textContent.replace(/\s+/g, ' ').replace(/[:：]\s*$/, '').trim() : 'valor';
  }

  function actualizarBoton(input, btn) {
    btn.disabled = !String(input.value || '').trim();
  }

  function agregarBoton(input) {
    if (input.dataset.cxCopia || input.hasAttribute('data-sin-copia')) return;
    if (input.type && !/^(text|)$/i.test(input.type)) return;
    input.dataset.cxCopia = '1';
    const envoltura = document.createElement('span');
    envoltura.className = 'cx-copia';
    input.parentNode.insertBefore(envoltura, input);
    envoltura.appendChild(input);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cx-copia-btn';
    btn.innerHTML = '<i class="bi bi-clipboard" aria-hidden="true"></i>';
    const nombre = nombreCampo(input);
    btn.title = `Copiar ${nombre}`;
    btn.setAttribute('aria-label', `Copiar ${nombre}`);
    btn.addEventListener('click', () => {
      if (!input.value) return;
      copiarParaExcel(input.value).then(() => confirmar(btn)).catch((e) => console.error('No se pudo copiar:', e));
    });
    envoltura.appendChild(btn);
    actualizarBoton(input, btn);
    // Los resultados se escriben por código (sin evento "input"): se revisa el
    // valor al pasar el ratón o el foco, y periódicamente mientras sea visible.
    envoltura.addEventListener('mouseenter', () => actualizarBoton(input, btn));
    input.addEventListener('focus', () => actualizarBoton(input, btn));
    botones.push([input, btn]);
  }

  // Confirmación visual breve: icono ✓ en verde durante 1,2 s.
  function confirmar(btn) {
    const icono = btn.querySelector('i');
    btn.classList.add('cx-ok');
    if (icono) icono.className = 'bi bi-clipboard-check';
    clearTimeout(btn._t);
    btn._t = setTimeout(() => {
      btn.classList.remove('cx-ok');
      if (icono) icono.className = 'bi bi-clipboard';
    }, 1200);
  }

  // «Copiar fila»: un botón con data-copiar-ids="id1,id2,..." copia esos
  // valores separados por tabulador, para pegarlos en celdas contiguas de
  // Excel. Si un campo está vacío deja la celda vacía (mantiene columnas).
  // Con data-copiar-encabezados="A,B,..." y Mayús+clic agrega la fila de títulos.
  document.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('[data-copiar-ids]');
    if (!btn) return;
    const valores = btn.dataset.copiarIds.split(',').map(id => {
      const el = document.getElementById(id.trim());
      return el ? String(el.value != null ? el.value : el.textContent).trim() : '';
    });
    if (!valores.some(Boolean)) return;
    const TAB = '\t', SALTO = '\r\n';
    let texto = valores.join(TAB);
    if (e.shiftKey && btn.dataset.copiarEncabezados) texto = btn.dataset.copiarEncabezados.split(',').join(TAB) + SALTO + texto;
    copiarParaExcel(texto).then(() => confirmar(btn)).catch((err) => console.error('No se pudo copiar:', err));
  });
  window.confirmarCopia = confirmar;

  const botones = [];
  function revisarValores() {
    for (const [input, btn] of botones) {
      const vacio = !String(input.value || '').trim();
      if (btn.disabled !== vacio) btn.disabled = vacio;
    }
  }

  function escanear(raiz) {
    (raiz || document).querySelectorAll('input[readonly]').forEach(agregarBoton);
  }

  // Separador decimal de lo que se copia y se escribe (menú lateral, «Decimal al
  // copiar»): Punto (por defecto), Coma o Auto (configuración regional del equipo). Incluye
  // una prueba de copiado y pegado con un valor de ejemplo.
  const MUESTRA = '1.584.218,035896';
  function iniciarSelectorDecimal() {
    const sel = document.getElementById('ms-sep-decimal');
    if (!sel || sel.dataset.listo) return;
    sel.dataset.listo = '1';
    const pintar = () => {
      const efectivo = separadorDecimalCopia() === ',' ? 'coma' : 'punto';
      sel.innerHTML = '<option value=".">Punto (1.5)</option><option value=",">Coma (1,5)</option><option value="auto">Auto (' + efectivo + ')</option>';
      sel.value = modoSeparadorDecimal();
    };
    sel.addEventListener('change', () => {
      const antes = separadorDecimalCopia();
      fijarSeparadorDecimalCopia(sel.value);
      // Los resultados que ya están a la vista pasan al formato elegido.
      const despues = separadorDecimalCopia();
      if (antes !== despues) {
        document.dispatchEvent(new CustomEvent('ms:decimal-cambiado'));
        document.querySelectorAll('input[readonly]').forEach((el) => {
          const nuevo = reformatearPantalla(el.value, antes, despues);
          if (nuevo !== el.value) el.value = nuevo;
        });
      }
      try {
        localStorage.setItem('msSepDecimal', sel.value);
      } catch (e) { /* sin almacenamiento */ }
      pintar();
    });
    pintar();

    const det = document.getElementById('ms-menu-decimal');
    try { if (det && localStorage.getItem('msDecimalAbierto') === '1') det.open = true; } catch (e) {}
    if (det) det.addEventListener('toggle', () => { try { localStorage.setItem('msDecimalAbierto', det.open ? '1' : '0'); } catch (e) {} });

    const salida = document.getElementById('ms-sep-resultado');
    const caja = document.getElementById('ms-sep-prueba');
    const esperado = 1584218.035896;
    document.getElementById('ms-sep-probar').addEventListener('click', () => {
      caja.value = '';
      copiarParaExcel(MUESTRA).then((t) => {
        salida.textContent = 'Copiado: ' + t + '. Pégalo aquí con Ctrl+V (y también en Excel).';
        caja.focus();
      }).catch(() => { salida.textContent = 'No se pudo copiar.'; });
    });
    const revisar = () => {
      const v = caja.value.trim();
      if (!v) { salida.textContent = ''; return; }
      const n = parseNumero(v);
      const ok = Math.abs(n - esperado) < 1e-9 && /[.,]\d{6}$/.test(v);
      salida.textContent = ok ? 'Correcto: ' + v + ' se lee como número con 6 decimales.' : 'No coincide con el valor de ejemplo (' + v + ').';
    };
    caja.addEventListener('input', revisar);
    caja.addEventListener('paste', () => setTimeout(revisar, 0));
  }

  function iniciar() {
    escanear(document);
    iniciarSelectorDecimal();
    // Resultados creados después (tarjetas que se muestran al calcular).
    new MutationObserver((cambios) => {
      for (const c of cambios) {
        c.addedNodes.forEach(n => {
          // Filas de tablas masivas: no tienen campos; se saltan para no
          // recorrer miles de nodos al cargar resultados.
          if (n.nodeType !== 1 || /^(TR|TD|TH|TBODY|OPTION)$/.test(n.tagName)) return;
          if (n.matches('input[readonly]')) agregarBoton(n); else escanear(n);
        });
      }
    }).observe(document.body, { childList: true, subtree: true });
    setInterval(revisarValores, 400);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
