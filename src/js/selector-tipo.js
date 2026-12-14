// Conversión: lista desplegable «Tipo de coordenada» en lugar de la fila de
// pestañas (diseño compacto). Las pestañas de Bootstrap siguen existiendo,
// ocultas, porque la lógica de cálculo (conver_trans.js) lee la pestaña
// activa; la lista solo las maneja y se sincroniza con ellas.
(function () {
  const NOMBRES = {
    'elipsoidal': 'Geográficas sexagesimales (latitud, longitud)',
    'elipsoidal-decimal': 'Geográficas decimales (latitud, longitud)',
    'origen-nacional': 'Origen Nacional (CTM-12)',
    'geocentrica': 'Geocéntricas (X, Y, Z)',
    'plana-cartesiana': 'Plana cartesiana (origen municipal)',
    'utm': 'UTM',
    'gauss-kruger': 'Gauss-Krüger',
    'origen-usuario': 'Orígenes del usuario',
  };

  function enlazar(barraId, selectId) {
    const barra = document.getElementById(barraId);
    const select = document.getElementById(selectId);
    if (!barra || !select) return;
    const botones = [...barra.querySelectorAll('button[data-bs-toggle="tab"]')];
    botones.forEach(b => {
      if (b.closest('[hidden]')) return;              // pestañas ocultas por la app
      const clave = b.id.replace(/-tab-(partida|destino)$/, '');
      const op = new Option(NOMBRES[clave] || b.textContent.trim(), b.id);
      select.add(op);
    });
    const sincronizar = () => {
      const activa = barra.querySelector('.nav-link.active');
      if (activa && select.value !== activa.id) select.value = activa.id;
      botones.forEach(b => {
        const op = [...select.options].find(o => o.value === b.id);
        if (op) { op.disabled = b.disabled; op.title = b.title || ''; }
      });
    };
    select.addEventListener('change', () => {
      const b = document.getElementById(select.value);
      if (!b || b.disabled) { sincronizar(); return; }
      if (window.bootstrap && window.bootstrap.Tab) window.bootstrap.Tab.getOrCreateInstance(b).show();
      else b.click();
    });
    botones.forEach(b => b.addEventListener('shown.bs.tab', sincronizar));
    // La app habilita o deshabilita destinos según la partida: reflejarlo.
    new MutationObserver(sincronizar).observe(barra, { subtree: true, attributes: true, attributeFilter: ['disabled', 'class'] });
    sincronizar();
  }

  function iniciar() {
    enlazar('myTabPartida', 'ct-tipo-partida');
    enlazar('myTabDestino', 'ct-tipo-destino');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
