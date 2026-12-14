// Copia a la planilla de Excel (Conversión y Cambio de época).
// Pensado para quien llena la hoja de «Coordenadas puntos materializados»
// punto por punto: Punto | Latitud | Longitud | Norte GK | Este GK | h | ALT
// (modelo geoidal) | X | Y | Z, y la tabla CTM-12: Punto | Norte | Este | ALT.
//   - «Copiar fila para la planilla»: el punto en el orden de columnas
//     elegido, separado por tabuladores (una celda por valor).
//   - Plantillas de columnas, orden y formato configurables (se recuerdan).
//   - Columnas sin dato en esta pantalla (p. ej. ALT en Cambio de época)
//     quedan como celda vacía para no correr las columnas de la hoja.
//   - Puntos de la sesión: cada cálculo se agrega; «Copiar todas las filas».
// Números: coma decimal, sin puntos de miles ni unidades (formato.js).
(function () {
  const $ = (id) => document.getElementById(id);
  if (!$('pl-planilla')) return;

  const { parseNumero, formatoCopia, formatoDMS, conSeparador } = require('../class/formato.js');
  const pagina = (location.pathname.split('/').pop() || '').replace(/\.\w+$/, '');

  // Campo de la pantalla que alimenta cada columna.
  const CAMPOS = {
    conver_trans: {
      lat: 'ct-todos-lat', lon: 'ct-todos-lon', latdms: 'ct-todos-lat-dms', londms: 'ct-todos-lon-dms', h: 'ct-todos-h', n: 'ct-geoide-n', hort: 'ct-geoide-h',
      gkn: 'ct-todos-gk-n', gke: 'ct-todos-gk-e', gko: 'ct-todos-gk-o', onn: 'ct-todos-on-n', one: 'ct-todos-on-e',
      utmn: 'ct-todos-utm-n', utme: 'ct-todos-utm-e', utmz: 'ct-todos-utm-z', x: 'ct-todos-x', y: 'ct-todos-y', z: 'ct-todos-z',
      pcn: 'ct-pc-n', pce: 'ct-pc-e', pco: 'ct-pc-o',
    },
    vel_in: {
      lat: 'resultado-lat', lon: 'resultado-lon', latdms: 'resultado-lat-dms', londms: 'resultado-lon-dms', h: 'resultado-h',
      gkn: 'resultado-gk-norte', gke: 'resultado-gk-este', gko: 'resultado-gk-origen', onn: 'resultado-on-norte', one: 'resultado-on-este',
      utmn: 'resultado-utm-norte', utme: 'resultado-utm-este', utmz: 'resultado-utm-zona', x: 'resultado-x', y: 'resultado-y', z: 'resultado-z',
      pcn: 'resultado-pc-norte', pce: 'resultado-pc-este', pco: 'resultado-pc-origen',
    },
  }[pagina] || {};

  // tipo: 'texto' | 'metros' (se redondea según la opción) | 'lat' | 'lon' | 'n' (4 decimales)
  const COLUMNAS = [
    { id: 'nombre', titulo: 'Punto', tipo: 'texto' },
    { id: 'lat', titulo: 'Latitud', tipo: 'lat' },
    { id: 'lon', titulo: 'Longitud', tipo: 'lon' },
    { id: 'gkn', titulo: 'Norte GK', tipo: 'metros' },
    { id: 'gke', titulo: 'Este GK', tipo: 'metros' },
    { id: 'gko', titulo: 'Origen GK', tipo: 'texto' },
    { id: 'h', titulo: 'Altura elipsoidal', tipo: 'metros' },
    { id: 'hort', titulo: 'ALT (modelo geoidal)', tipo: 'metros' },
    { id: 'n', titulo: 'N o ζ', tipo: 'n' },
    { id: 'x', titulo: 'X', tipo: 'metros' },
    { id: 'y', titulo: 'Y', tipo: 'metros' },
    { id: 'z', titulo: 'Z', tipo: 'metros' },
    { id: 'onn', titulo: 'Norte CTM-12', tipo: 'metros' },
    { id: 'one', titulo: 'Este CTM-12', tipo: 'metros' },
    { id: 'utmn', titulo: 'Norte UTM', tipo: 'metros' },
    { id: 'utme', titulo: 'Este UTM', tipo: 'metros' },
    { id: 'utmz', titulo: 'Zona UTM', tipo: 'texto' },
    { id: 'pcn', titulo: 'Norte plana cartesiana', tipo: 'metros' },
    { id: 'pce', titulo: 'Este plana cartesiana', tipo: 'metros' },
    { id: 'pco', titulo: 'Origen plana cartesiana', tipo: 'texto' },
  ];
  const PLANTILLAS = {
    gk: ['nombre', 'lat', 'lon', 'gkn', 'gke', 'h', 'hort', 'x', 'y', 'z'],
    ctm12: ['nombre', 'onn', 'one', 'hort'],
    todo: COLUMNAS.map(c => c.id),
  };
  const CLAVE = 'msPlanilla';            // { columnas:[{id,activa}], geo, seg, dec }
  const CLAVE_PUNTOS = 'msPuntos:' + pagina;
  const MAX_PUNTOS = 500;

  const leer = (alm, k, def) => { try { const v = JSON.parse(alm.getItem(k)); return v == null ? def : v; } catch (e) { return def; } };
  const guardar = (alm, k, v) => { try { alm.setItem(k, JSON.stringify(v)); } catch (e) {} };

  function desdePlantilla(nombre) {
    const ids = PLANTILLAS[nombre];
    return ids.map(id => ({ id, activa: true })).concat(COLUMNAS.filter(c => !ids.includes(c.id)).map(c => ({ id: c.id, activa: false })));
  }
  function config() {
    const c = leer(localStorage, CLAVE, {}) || {};
    let cols = Array.isArray(c.columnas) ? c.columnas.filter(x => COLUMNAS.some(k => k.id === x.id)) : desdePlantilla('gk');
    COLUMNAS.forEach(k => { if (!cols.some(x => x.id === k.id)) cols.push({ id: k.id, activa: false }); });
    return { columnas: cols, geo: c.geo || 'planilla', seg: c.seg || '8', dec: c.dec || 'completo' };
  }
  const guardarConfig = (c) => guardar(localStorage, CLAVE, c);
  const activas = (c) => c.columnas.filter(x => x.activa).map(x => COLUMNAS.find(k => k.id === x.id));

  // Valores crudos del punto en pantalla (texto tal como se muestra).
  function puntoActual() {
    const p = { nombre: '' };
    for (const [id, campo] of Object.entries(CAMPOS)) { const el = $(campo); p[id] = el ? String(el.value || '').trim() : ''; }
    // El nombre se escribe en la tabla de puntos de la sesión: si el punto en
    // pantalla es el último de la lista (mismas coordenadas), conserva su nombre.
    const lista = puntos();
    const ultimo = lista[lista.length - 1];
    if (ultimo && ['lat', 'lon'].every(k => (ultimo[k] || '') === (p[k] || ''))) p.nombre = ultimo.nombre || '';
    return p;
  }

  // Formato de una celda para Excel según la columna y la configuración.
  // Por defecto se copia el valor VERDADERO tal como lo calcula y muestra la
  // app (sin redondear): solo se quitan los puntos de miles. Redondear es una
  // opción explícita (metros a 3 decimales, segundos a 5).
  // La celda con el separador decimal elegido (selector «Decimal al copiar»): es
  // lo que se ve en la tabla de la sesión y lo que se copia. Los textos (nombre,
  // origen) no se tocan.
  function celda(p, col, c) {
    const r = celdaBase(p, col, c);
    return (col.tipo === 'texto' || !r) ? r : conSeparador(String(r));
  }
  function celdaBase(p, col, c) {
    const v = p[col.id] || '';
    if (col.tipo === 'texto' || !v) return v.replace(/[\t\r\n]+/g, ' ');
    const num = parseNumero(v);
    if (!Number.isFinite(num)) return v;
    // Completo: mismo número de decimales que trae el texto de pantalla, con
    // coma y sin miles (idéntico al mostrado; también protege un valor que no
    // venga con formato de pantalla, p. ej. "1168882.2794").
    // Sin espacios: en pantalla los decimales largos van agrupados ("035 896").
    const decTexto = (String(v).replace(/\s/g, '').match(/[.,](\d+)[^\d.,]*$/) || ['', ''])[1].length;
    const completo = () => formatoCopia(num, decTexto);
    if (col.tipo === 'metros') return c.dec === '3' ? formatoCopia(num, 3) : completo();
    if (col.tipo === 'n') return completo();
    // Geográficas: el campo trae grados decimales (12 decimales en Conversión)
    if (c.geo === 'decimal') return completo();
    const esLat = col.tipo === 'lat';
    const hem = esLat ? (num >= 0 ? 'N' : 'S') : (num >= 0 ? 'E' : (c.geo === 'planilla' ? 'O' : 'W'));
    // Con segundos completos se usa el texto sexagesimal exacto que muestra la
    // pantalla (calculado con todos los decimales), no uno rehecho desde el
    // valor decimal redondeado: así lo copiado es idéntico a lo mostrado.
    const exacto = String(p[esLat ? 'latdms' : 'londms'] || '').match(/^((\d+)°(\d{2})'(\d{2}[.,]\d+)")([NSEW])$/);
    let gms;
    if (exacto && c.seg !== '5') gms = exacto[1];
    else if (exacto) gms = redondearGms(Number(exacto[2]), Number(exacto[3]), exacto[4], 5);
    else gms = formatoDMS(Math.abs(num), c.seg === '5' ? 5 : 8);
    return c.geo === 'planilla' ? hem + gms : gms + hem;
  }

  // Redondea los segundos desde su TEXTO (p. ej. "29,84365499") a n decimales,
  // en decimal exacto (mitad hacia arriba), con acarreo a minutos y grados.
  function redondearGms(g, m, segTexto, n) {
    const [ent, dec = ''] = segTexto.split(/[.,]/);
    const digitos = (ent + dec.padEnd(n + 1, '0').slice(0, n + 1)).replace(/^0+(?=\d)/, '');
    let entero = BigInt(digitos.slice(0, digitos.length - 1)) + (Number(digitos.slice(-1)) >= 5 ? 1n : 0n);
    const base = 10n ** BigInt(n);
    let segInt = entero / base, segFrac = entero % base;
    if (segInt >= 60n) { segInt -= 60n; m += 1; }
    if (m >= 60) { m -= 60; g += 1; }
    return `${g}°${String(m).padStart(2, '0')}'${String(segInt).padStart(2, '0')},${String(segFrac).padStart(n, '0')}"`;
  }
  const fila = (p, c) => activas(c).map(col => celda(p, col, c)).join('\t');
  const titulos = (c) => activas(c).map(col => col.titulo).join('\t');

  function anunciar(msg) {
    const a = $('pl-aviso');
    a.textContent = '';
    setTimeout(() => { a.textContent = msg; }, 30);
  }
  function copiar(texto, btn, msg) {
    window.copiarParaExcel(texto)
      .then(() => { if (window.confirmarCopia) window.confirmarCopia(btn); anunciar(msg); })
      .catch(e => console.error('No se pudo copiar:', e));
  }

  // ── Copiar fila del punto actual ─────────────────────────────────────
  $('pl-copiar-fila').addEventListener('click', (e) => {
    const c = config();
    const p = puntoActual();
    if (!Object.entries(p).some(([k, v]) => k !== 'nombre' && v)) { anunciar('Calcule un punto antes de copiar.'); return; }
    copiar((e.shiftKey ? titulos(c) + '\r\n' : '') + fila(p, c), e.currentTarget, 'Fila copiada para la planilla.');
  });

  // ── Configuración ───────────────────────────────────────────────────
  function pintarConfig() {
    const c = config();
    $('pl-fmt-geo').value = c.geo;
    $('pl-fmt-dec').value = c.dec;
    $('pl-fmt-seg').value = c.seg;
    $('pl-orden').textContent = activas(c).map(k => k.titulo).join(' · ') || '(ninguna)';
    const nCol = activas(c).length;
    if ($('pl-num-columnas')) $('pl-num-columnas').textContent = '· ' + nCol + (nCol === 1 ? ' columna' : ' columnas');
    const lista = $('pl-columnas');
    lista.innerHTML = '';
    c.columnas.forEach((x, i) => {
      const def = COLUMNAS.find(k => k.id === x.id);
      const sinDato = x.id !== 'nombre' && !CAMPOS[x.id];
      const li = document.createElement('li');
      li.className = 'ms-col-item';
      li.innerHTML =
        `<label class="ms-col-check"><input type="checkbox" data-col="${x.id}" ${x.activa ? 'checked' : ''}> ${def.titulo}` +
        (sinDato ? ' <small class="ms-texto-suave">(sin dato aquí: celda vacía)</small>' : '') + '</label>' +
        `<span class="ms-col-mover">` +
        `<button type="button" class="ms-btn-icono" data-mover="-1" data-i="${i}" aria-label="Subir ${def.titulo}" ${i === 0 ? 'disabled' : ''}><i class="bi bi-arrow-up" aria-hidden="true"></i></button>` +
        `<button type="button" class="ms-btn-icono" data-mover="1" data-i="${i}" aria-label="Bajar ${def.titulo}" ${i === c.columnas.length - 1 ? 'disabled' : ''}><i class="bi bi-arrow-down" aria-hidden="true"></i></button></span>`;
      lista.appendChild(li);
    });
    pintarPuntos();
  }

  $('pl-columnas').addEventListener('change', (e) => {
    const id = e.target.dataset.col;
    if (!id) return;
    const c = config();
    c.columnas.find(x => x.id === id).activa = e.target.checked;
    guardarConfig(c); pintarConfig();
    const el = $('pl-columnas').querySelector(`[data-col="${id}"]`); if (el) el.focus();
  });
  $('pl-columnas').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mover]');
    if (!b) return;
    const c = config();
    const i = Number(b.dataset.i), j = i + Number(b.dataset.mover);
    if (j < 0 || j >= c.columnas.length) return;
    [c.columnas[i], c.columnas[j]] = [c.columnas[j], c.columnas[i]];
    guardarConfig(c); pintarConfig();
    const sig = $('pl-columnas').querySelector(`button[data-mover="${b.dataset.mover}"][data-i="${j}"]`);
    (sig && !sig.disabled ? sig : $('pl-columnas').querySelectorAll('li')[j].querySelector('input')).focus();
  });
  document.querySelectorAll('#pl-planilla [data-plantilla]').forEach(b => b.addEventListener('click', () => {
    const c = config(); c.columnas = desdePlantilla(b.dataset.plantilla); guardarConfig(c); pintarConfig();
    anunciar('Columnas: ' + activas(c).map(k => k.titulo).join(', ') + '.');
  }));
  $('pl-fmt-geo').addEventListener('change', (e) => { const c = config(); c.geo = e.target.value; guardarConfig(c); pintarConfig(); });
  $('pl-fmt-dec').addEventListener('change', (e) => { const c = config(); c.dec = e.target.value; guardarConfig(c); pintarConfig(); });
  $('pl-fmt-seg').addEventListener('change', (e) => { const c = config(); c.seg = e.target.value; guardarConfig(c); pintarConfig(); });
  $('pl-restablecer').addEventListener('click', () => { try { localStorage.removeItem(CLAVE); } catch (e) {} pintarConfig(); });

  // ── Puntos de la sesión ─────────────────────────────────────────────
  const puntos = () => leer(sessionStorage, CLAVE_PUNTOS, []);
  function pintarPuntos() {
    const c = config();
    const lista = puntos();
    $('pl-puntos').hidden = lista.length === 0;
    $('pl-puntos-cuenta').textContent = lista.length;
    const cols = activas(c);
    const tabla = $('pl-puntos-tabla');
    tabla.querySelector('thead').innerHTML = '<tr>' + cols.map(k => `<th scope="col">${k.titulo}</th>`).join('') +
      '<th scope="col"><span class="visually-hidden">Acciones</span></th></tr>';
    const tbody = tabla.querySelector('tbody');
    tbody.innerHTML = '';
    lista.forEach((p, i) => {
      const tr = document.createElement('tr');
      cols.forEach(k => {
        const td = document.createElement('td');
        if (k.id === 'nombre') {
          // Espacio para escribir el nombre del punto; se incluye al copiar.
          const val = String(p.nombre || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
          td.innerHTML = `<input type="text" class="form-control form-control-sm ms-punto-nombre" placeholder="Nombre" autocomplete="off" value="${val}" data-nombre="${i}" aria-label="Nombre del punto ${i + 1}">`;
        } else td.textContent = celda(p, k, c);
        tr.appendChild(td);
      });
      const td = document.createElement('td');
      td.className = 'ms-celda-acciones';
      const nombre = p.nombre || `punto ${i + 1}`;
      td.innerHTML = `<button type="button" class="ms-btn-icono" data-copiar="${i}" aria-label="Copiar fila de ${nombre}"><i class="bi bi-clipboard" aria-hidden="true"></i></button>` +
        `<button type="button" class="ms-btn-icono" data-quitar="${i}" aria-label="Quitar ${nombre} de la lista"><i class="bi bi-x-lg" aria-hidden="true"></i></button>`;
      tr.appendChild(td);
      tbody.appendChild(tr);
    });
  }
  // Cada página avisa al terminar un cálculo con el evento ms:punto-calculado.
  // Al cambiar el selector decimal, la tabla de la sesión se vuelve a pintar.
  document.addEventListener('ms:decimal-cambiado', () => pintarPuntos());
  document.addEventListener('ms:punto-calculado', () => {
    const p = puntoActual();
    const lista = puntos();
    const ultimo = lista[lista.length - 1];
    if (ultimo && Object.keys(p).every(k => (ultimo[k] || '') === (p[k] || ''))) return; // nada cambió
    // Mismo punto (nombre, latitud y longitud) recalculado, p. ej. con otro
    // modelo geoidal: se actualiza su fila en lugar de agregar otra.
    if (ultimo && ['nombre', 'lat', 'lon'].every(k => (ultimo[k] || '') === (p[k] || ''))) lista[lista.length - 1] = p;
    else lista.push(p);
    while (lista.length > MAX_PUNTOS) lista.shift();
    guardar(sessionStorage, CLAVE_PUNTOS, lista);
    pintarPuntos();
  });
  $('pl-puntos-tabla').addEventListener('input', (e) => {
    const inp = e.target.closest('input[data-nombre]');
    if (!inp) return;
    const lista = puntos();
    const i = Number(inp.dataset.nombre);
    if (!lista[i]) return;
    lista[i].nombre = inp.value.trim();
    guardar(sessionStorage, CLAVE_PUNTOS, lista);
  });
  $('pl-puntos-tabla').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const lista = puntos();
    if (b.dataset.copiar != null) copiar(fila(lista[Number(b.dataset.copiar)], config()), b, 'Fila copiada para la planilla.');
    if (b.dataset.quitar != null) { lista.splice(Number(b.dataset.quitar), 1); guardar(sessionStorage, CLAVE_PUNTOS, lista); pintarPuntos(); }
  });
  $('pl-puntos-copiar').addEventListener('click', (e) => {
    const c = config();
    const filas = puntos().map(p => fila(p, c));
    if (!filas.length) return;
    if (e.shiftKey) filas.unshift(titulos(c));
    copiar(filas.join('\r\n'), e.currentTarget, `Copiadas ${puntos().length} filas para la planilla.`);
  });
  $('pl-puntos-vaciar').addEventListener('click', () => {
    if (!puntos().length) return;
    if (!window.confirm('¿Quitar todos los puntos de la lista de esta sesión? Lo ya pegado en Excel no cambia.')) return;
    try { sessionStorage.removeItem(CLAVE_PUNTOS); } catch (e) {}
    pintarPuntos();
  });

  window.planillaFila = () => fila(puntoActual(), config());   // para pruebas
  pintarConfig();
})();
