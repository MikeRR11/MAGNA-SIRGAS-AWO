// Flujo de trabajo en todas las pantallas (se carga desde partials/menu.ejs):
//   1. Enter en un campo calcula (botón principal de la pantalla).
//   2. Lo escrito se conserva al cambiar de módulo y volver (solo durante la
//      sesión del programa; los resultados no se guardan, se recalculan).
//   3. Se recuerdan las pestañas de sistema elegidas; en Conversión, si no hay
//      elección previa, el destino es Origen Nacional (el caso más común).
// «Limpiar» borra también lo guardado de esa pantalla.
// Todo es por pantalla: ningún módulo lee lo que se escribió o calculó en otro
// (test/aislamiento.test.js). Solo se comparten las preferencias del usuario.
(function () {
  if (window.__atajosActivos) return;
  window.__atajosActivos = true;

  const pagina = (location.pathname.split('/').pop() || '').replace(/\.\w+$/, '');

  // Botón principal por pantalla (los masivos trabajan con archivos y los
  // cálculos elipsoidales ya usan <form>, donde Enter funciona solo).
  const BOTON_CALCULAR = {
    conver_trans: 'calcular_trans_cover',
    vel_in: 'calcular',
    ondulacion: 'calcular',
    velocidades: 'calcular',
    IND_ITRF: 'processBtn',
  };
  // Barras de pestañas cuyo estado se recuerda, y valor por defecto.
  const PESTANAS = {
    conver_trans: { myTabPartida: null, myTabDestino: 'origen-nacional-tab-destino' },
    vel_in: { myTab: null },
    ondulacion: { myTab: null },
    velocidades: { myTab: null },
  };

  const CLAVE_CAMPOS = 'msCampos:' + pagina;
  const CLAVE_PESTANAS = 'msPestanas:' + pagina;
  const leer = (alm, k) => { try { return JSON.parse(alm.getItem(k) || 'null'); } catch (e) { return null; } };
  const escribir = (alm, k, v) => { try { alm.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };

  // ── 1. Enter calcula ──────────────────────────────────────────────
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const el = e.target;
    if (!el || el.tagName !== 'INPUT' || el.readOnly || el.form) return;
    if (!/^(text|search|tel|)$/i.test(el.type || '')) return;
    const id = BOTON_CALCULAR[pagina];
    const btn = id && document.getElementById(id);
    if (!btn || btn.disabled || !btn.offsetParent) return;
    e.preventDefault();
    btn.click();
  });

  // ── 2. Conservar lo escrito ───────────────────────────────────────
  function campoGuardable(el) {
    if (!el.id || el.readOnly || el.disabled) return false;
    if (el.tagName === 'SELECT') return true;
    if (el.tagName !== 'INPUT') return false;
    return /^(text|search|tel|date|radio|checkbox|)$/i.test(el.type || '');
  }

  function guardarCampo(el) {
    if (!campoGuardable(el)) return;
    const datos = leer(sessionStorage, CLAVE_CAMPOS) || {};
    datos[el.id] = (el.type === 'radio' || el.type === 'checkbox') ? el.checked : el.value;
    escribir(sessionStorage, CLAVE_CAMPOS, datos);
  }
  document.addEventListener('input', (e) => guardarCampo(e.target), true);
  document.addEventListener('change', (e) => guardarCampo(e.target), true);

  function restaurarCampos() {
    const datos = leer(sessionStorage, CLAVE_CAMPOS);
    if (!datos) return;
    for (const [id, valor] of Object.entries(datos)) {
      const el = document.getElementById(id);
      if (!el || !campoGuardable(el)) continue;
      if (el.type === 'radio' || el.type === 'checkbox') {
        if (el.checked === valor) continue;
        el.checked = valor;
        if (valor) el.dispatchEvent(new Event('change', { bubbles: true }));
      } else if (el.tagName === 'SELECT') {
        // Solo opciones fijas; las listas que se llenan desde la base
        // (departamentos, orígenes) no se restauran.
        if (el.value === valor || ![...el.options].some(o => o.value === valor)) continue;
        el.value = valor;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      } else if (el.value !== valor) {
        el.value = valor;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  }

  // ── 3. Recordar pestañas ──────────────────────────────────────────
  function restaurarPestanas() {
    const conf = PESTANAS[pagina];
    if (!conf) return;
    const guardadas = leer(localStorage, CLAVE_PESTANAS) || {};
    for (const [barra, porDefecto] of Object.entries(conf)) {
      const id = guardadas[barra] || porDefecto;
      const btn = id && document.querySelector(`#${barra} #${CSS.escape(id)}`);
      if (btn && !btn.disabled && !btn.classList.contains('active')) {
        if (window.bootstrap && window.bootstrap.Tab) window.bootstrap.Tab.getOrCreateInstance(btn).show();
        else btn.click();
      }
    }
    document.querySelectorAll(Object.keys(conf).map(b => `#${b} [data-bs-toggle="tab"]`).join(','))
      .forEach(btn => btn.addEventListener('shown.bs.tab', () => {
        const g = leer(localStorage, CLAVE_PESTANAS) || {};
        const barra = btn.closest('[role="tablist"], .nav');
        if (!barra || !barra.id) return;
        g[barra.id] = btn.id;
        escribir(localStorage, CLAVE_PESTANAS, g);
      }));
  }

  // «Limpiar» de la pantalla borra lo guardado (después de su propio manejador).
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button');
    if (!b) return;
    const nombre = (b.id + ' ' + b.className).toLowerCase();
    if (/limpiar/.test(nombre)) setTimeout(() => { try { sessionStorage.removeItem(CLAVE_CAMPOS); } catch (err) {} }, 0);
  });

  // Después de que los scripts de la vista registraron sus manejadores.
  window.addEventListener('load', () => {
    restaurarPestanas();
    restaurarCampos();
  });
})();
