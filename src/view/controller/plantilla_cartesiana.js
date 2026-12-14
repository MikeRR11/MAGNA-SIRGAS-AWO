const conexion = require('../../db/conexion.js');
const { esIdUsuario, obtenerOrigenUsuario } = require('../../controller/origen_cartesiano_usuario.js');

const FILAS_VACIAS = [
  ['ID', 'X', 'Y', 'Altura', 'Origen'],
  ['PT001', '', '', '0', ''],
  ['PT002', '', '', '0', ''],
  ['PT003', '', '', '0', ''],
];

function origenSeleccionado() {
  const select = document.getElementById('origenes-cartesianos');
  if (!select || !select.value || select.value === 'defecto') return '';
  return String(select.value).trim();
}

async function obtenerOrigen(idOrigen) {
  if (esIdUsuario(idOrigen)) {
    const origen = obtenerOrigenUsuario(idOrigen);
    if (!origen) return null;
    return origen;
  }

  const con = new conexion();
  try {
    await con.open();
    return con.getOne('select id, detalle, norte, este from origen_cartografico where id = ?', [idOrigen]);
  } finally {
    await con.close();
  }
}

async function filasPlantillaPlanaCartesiana(fallbackRows) {
  const idOrigen = origenSeleccionado();
  if (!idOrigen) return fallbackRows || FILAS_VACIAS;

  const origen = await obtenerOrigen(idOrigen);
  if (!origen || origen.este == null || origen.norte == null) return fallbackRows || FILAS_VACIAS;

  const este = Number(origen.este);
  const norte = Number(origen.norte);
  const detalle = origen.detalle || idOrigen;
  const offsets = [
    [10, 10],
    [25, -15],
    [-20, 30],
  ];

  return [['ID', 'X', 'Y', 'Altura', 'Origen']].concat(offsets.map((offset, index) => [
    `PT${String(index + 1).padStart(3, '0')}`,
    (este + offset[0]).toFixed(3),
    (norte + offset[1]).toFixed(3),
    '0.000',
    detalle,
  ]));
}

module.exports = { filasPlantillaPlanaCartesiana };
