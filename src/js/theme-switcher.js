(function () {
  var THEMES = {
    oscuro:        '#00d4ff',
    institucional: '#1d4ed8',
    moderno:       '#0891b2',
    topografico:   '#15803d'
  };

  function buildCfg(color) {
    return {
      particles: {
        number: { value: 150 },
        color: { value: color },
        shape: { type: 'circle' },
        opacity: { value: 0.5 },
        size: { value: 3 },
        line_linked: { enable: true, distance: 200, color: color, opacity: 0.4, width: 1 },
        move: { enable: true, speed: 2 }
      },
      interactivity: {
        events: { onhover: { enable: true, mode: 'grab' }, onclick: { enable: true, mode: 'push' } },
        modes: { grab: { distance: 200, line_linked: { opacity: 1 } } }
      },
      retina_detect: true
    };
  }

  function applyTheme(theme, reinit) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('magnasirgas-tema', theme);
    document.querySelectorAll('.ct-theme-dot').forEach(function (b) {
      b.classList.toggle('active', b.dataset.theme === theme);
    });
    if (reinit) {
      var c = THEMES[theme] || '#00d4ff';
      try {
        if (window.pJSDom && window.pJSDom.length) {
          window.pJSDom.forEach(function (item) {
            if (item && item.pJS && item.pJS.fn && item.pJS.fn.vendors) {
              item.pJS.fn.vendors.destroypJS();
            }
          });
          window.pJSDom = [];
        }
      } catch (e) {}
      var particlesEl = document.getElementById('particles-js');
      if (particlesEl) particlesEl.innerHTML = '';
      if (typeof particlesJS !== 'undefined') particlesJS('particles-js', buildCfg(c));
    }
  }

  // Solo dos temas (pedido de Michael): oscuro y claro. El claro es el
  // «institucional»; quien tenía guardado otro tema claro pasa a ese.
  var TEMAS_VALIDOS = { oscuro: true, institucional: true };
  var saved = localStorage.getItem('magnasirgas-tema') || 'oscuro';
  if (!TEMAS_VALIDOS[saved]) { saved = 'oscuro'; try { localStorage.setItem('magnasirgas-tema', saved); } catch (e) {} }
  window.__particleColor = THEMES[saved] || '#00d4ff';
  applyTheme(saved, false);

  document.addEventListener('DOMContentLoaded', function () {
    applyTheme(saved, false);
    document.querySelectorAll('.ct-theme-dot').forEach(function (b) {
      if (!TEMAS_VALIDOS[b.dataset.theme]) { b.hidden = true; return; }
      var nombre = b.dataset.theme === 'oscuro' ? 'Tema oscuro' : 'Tema claro';
      b.title = nombre; b.setAttribute('aria-label', nombre);
      b.addEventListener('click', function () { applyTheme(this.dataset.theme, true); });
    });
  });
})();
