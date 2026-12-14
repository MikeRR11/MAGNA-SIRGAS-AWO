const conexion = require('../../db/conexion.js');
const {
  esIdUsuario,
  listarOrigenesUsuario,
  obtenerOrigenUsuario,
} = require('../../controller/origen_cartesiano_usuario.js');

function escapeHtml(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatoDmsOrigen(valor, esLatitud) {
  const dec = Number(valor);
  if (!Number.isFinite(dec)) return `${escapeHtml(valor)} grados`;

  const abs = Math.abs(dec);
  const grados = Math.floor(abs);
  const minutosDec = (abs - grados) * 60;
  const minutos = Math.floor(minutosDec);
  const segundos = ((minutosDec - minutos) * 60).toFixed(6).replace('.', require('../../class/formato.js').separadorDecimalCopia());
  const direccion = esLatitud
    ? (dec >= 0 ? 'AL NORTE DEL ECUADOR' : 'AL SUR DEL ECUADOR')
    : (dec >= 0 ? 'AL ESTE DE GREENWICH' : 'AL OESTE DE GREENWICH');

  return `${grados}&deg; ${minutos}' ${segundos}" ${direccion}`;
}

function cargarOrigenesUsuarioEnSelect(selectOrId, sistema = 'MAGNA-SIRGAS') {
  const select = typeof selectOrId === 'string' ? document.getElementById(selectOrId) : selectOrId;
  if (!select) return;
  select.querySelectorAll('optgroup[data-origenes-usuario="1"]').forEach(g => g.remove());
  select.querySelectorAll('option[data-origenes-usuario-empty="1"]').forEach(o => o.remove());

  const origenes = listarOrigenesUsuario(sistema);
  const grupo = document.createElement('optgroup');
  grupo.label = 'Orígenes creados por el usuario';
  grupo.dataset.origenesUsuario = '1';

  if (!origenes.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'Sin orígenes de usuario guardados';
    option.disabled = true;
    option.dataset.origenesUsuarioEmpty = '1';
    grupo.appendChild(option);
    select.appendChild(grupo);
    return;
  }

  origenes.forEach(origen => {
    const option = document.createElement('option');
    option.value = origen.id;
    option.textContent = origen.detalle;
    option.dataset.origenUsuario = '1';
    grupo.appendChild(option);
  });
  select.appendChild(grupo);
}

function cargarSelectOrigenesUsuario(selectOrId, sistema = 'MAGNA-SIRGAS') {
  const select = typeof selectOrId === 'string' ? document.getElementById(selectOrId) : selectOrId;
  if (!select) return;

  select.innerHTML = '<option value="defecto">Seleccione un origen creado por el usuario</option>';
  const origenes = listarOrigenesUsuario();

  if (!origenes.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No hay orígenes de usuario guardados';
    option.disabled = true;
    select.appendChild(option);
    return;
  }

  origenes.forEach(origen => {
    const option = document.createElement('option');
    option.value = origen.id;
    option.textContent = `${origen.detalle} (${origen.sistema_referencia || sistema})`;
    option.dataset.origenUsuario = '1';
    select.appendChild(option);
  });
}

async function obtenerDetalleOrigenCartesiano(id) {
  if (esIdUsuario(id)) {
    const origen = obtenerOrigenUsuario(id);
    if (!origen) return null;
    return {
      id: origen.id,
      departamento: origen.departamento || 'Usuario',
      municipio: origen.municipio || 'Usuario',
      corregimiento: origen.corregimiento || '',
      detalle: origen.detalle,
      descripcion: origen.descripcion || '',
      sistema_referencia: origen.sistema_referencia,
      latitud: origen.latitud,
      longitud: origen.longitud,
      norte: origen.norte,
      este: origen.este,
      plano_proyeccion: origen.plano_proyeccion,
      usuario: true,
    };
  }

  const con = new conexion();
  try {
    await con.open();
    return con.getOne(
      `select o.id, d.nombre as departamento, m.nombre as municipio, c.nombre as corregimiento,
              o.detalle, o.descripcion, s.nombre as sistema_referencia,
              o.latitud, o.longitud, o.norte, o.este, o.plano_proyeccion
       from departamento d
       inner join municipio m on d.id = m.fk_departamento
       inner join origen_cartografico o on m.id = o.fk_municipio
       left join corregimiento c on c.id = o.fk_corregimiento
       inner join sistema_referencia s on s.id = o.fk_sistema
       where o.id = ?`,
      [id]
    );
  } finally {
    await con.close();
  }
}

function htmlDetalleOrigen(roc) {
  if (!roc) return '<h4>No se encontró el origen de coordenadas cartesianas</h4>';
  return `Departamento: ${escapeHtml(roc.departamento || '')} <br>
Municipio: ${escapeHtml(roc.municipio || '')} <br>
${roc.corregimiento ? `Corregimiento: ${escapeHtml(roc.corregimiento)} <br>` : ''}
Sistema de referencia: ${escapeHtml(roc.sistema_referencia || '')}<br>
${roc.usuario ? '<strong>Origen creado por usuario</strong><br>' : ''}
<h4>Elipsoidales</h4>
Latitud de origen: ${formatoDmsOrigen(roc.latitud, true)}<br>
Longitud de origen: ${formatoDmsOrigen(roc.longitud, false)}<br>
<h4>Planas</h4>
Falso norte: ${escapeHtml(roc.norte)} m<br>
Falso este: ${escapeHtml(roc.este)} m<br>
Plano de proyección: ${escapeHtml(roc.plano_proyeccion)} m<br>
<h4>Descripción</h4>
${escapeHtml(roc.descripcion || '')}`;
}

module.exports = {
  cargarOrigenesUsuarioEnSelect,
  cargarSelectOrigenesUsuario,
  obtenerDetalleOrigenCartesiano,
  htmlDetalleOrigen,
  escapeHtml,
};
