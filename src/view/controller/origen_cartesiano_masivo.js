const conexion = require('../../db/conexion.js');
const { ETIQUETA_ORIGEN_SQL } = require('../../db/etiqueta_origen.js');
const { buscarOrigenUsuario, esIdUsuario } = require('../../controller/origen_cartesiano_usuario.js');

const cacheOrigenes = new Map();
const SISTEMA_REFERENCIA_CARTESIANO = 'MAGNA-SIRGAS';

function textoCelda(cell) {
  if (!cell) return '';
  if (typeof cell === 'string') return cell.trim();
  if (cell.textContent != null) return String(cell.textContent).trim();
  return String(cell || '').trim();
}

function esMarcadorPlantilla(valor) {
  const normalizado = String(valor || '').trim().toUpperCase();
  return normalizado === 'ID_ORIGEN_O_DETALLE' || normalizado === 'ORIGEN' || normalizado === 'ID_ORIGEN';
}

function normalizarTextoOrigen(valor) {
  return String(valor || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function origenSeleccionadoGlobal() {
  const select = document.getElementById('origenes-cartesianos');
  if (!select || !select.value || select.value === 'defecto') return '';
  return String(select.value).trim();
}

function textoOrigenSeleccionadoGlobal() {
  const select = document.getElementById('origenes-cartesianos');
  if (!select || !select.value || select.value === 'defecto') return '';
  const option = select.options[select.selectedIndex];
  return option && option.textContent ? option.textContent.trim() : String(select.value).trim();
}

function sistemaReferenciaCartesianoActivo() {
  if (typeof document === 'undefined') return SISTEMA_REFERENCIA_CARTESIANO;
  const radioOrigen = document.querySelector('input[name="sistemaRefOrigen"]:checked');
  if (radioOrigen && radioOrigen.value) return radioOrigen.value;
  return SISTEMA_REFERENCIA_CARTESIANO;
}

async function buscarOrigenCartesiano(valor, sistemaReferencia = SISTEMA_REFERENCIA_CARTESIANO) {
  const key = String(valor || '').trim();
  if (!key) return '';
  const sistema = sistemaReferencia || SISTEMA_REFERENCIA_CARTESIANO;
  const cacheKey = `${sistema}:${normalizarTextoOrigen(key)}`;
  if (cacheOrigenes.has(cacheKey)) return cacheOrigenes.get(cacheKey);

  const usuarioDirecto = buscarOrigenUsuario(key, sistema);
  if (usuarioDirecto && usuarioDirecto.id) {
    cacheOrigenes.set(cacheKey, usuarioDirecto.id);
    return usuarioDirecto.id;
  }

  const con = new conexion();
  try {
    await con.open();

    if (/^\d+$/.test(key) && !esIdUsuario(key)) {
      const porId = await con.getOne(
        'select o.id from origen_cartografico o inner join sistema_referencia s on s.id = o.fk_sistema where o.id = ? and s.nombre = ?',
        [key, sistema]
      );
      if (porId && porId.id != null) {
        const id = String(porId.id);
        cacheOrigenes.set(cacheKey, id);
        return id;
      }
    }

    const origenes = await con.getAll(
      `select o.id, o.detalle, ${ETIQUETA_ORIGEN_SQL} as etiqueta from origen_cartografico o inner join sistema_referencia s on s.id = o.fk_sistema where s.nombre = ? order by o.detalle, o.id`,
      [sistema]
    );
    const keyTexto = normalizarTextoOrigen(key);

    // 1) Texto exacto de la lista (incluye el sufijo [N ... | plano ... | id ...] cuando hay homónimos).
    let row = origenes.find(origen => normalizarTextoOrigen(origen.etiqueta) === keyTexto);

    // 2) Detalle exacto: si es ambiguo NO se elige uno al azar, se pide el ID.
    if (!row) {
      const iguales = origenes.filter(origen => normalizarTextoOrigen(origen.detalle) === keyTexto);
      if (iguales.length > 1) {
        throw new Error(`El origen cartesiano ${sistema} "${key}" es ambiguo: hay ${iguales.length} orígenes con ese nombre (IDs: ${iguales.map(o => o.id).join(', ')}). Use el ID del origen o el texto completo de la lista.`);
      }
      row = iguales[0];
    }

    // 3) Coincidencia parcial (solo si es única).
    if (!row) {
      const parciales = origenes.filter(origen => normalizarTextoOrigen(origen.detalle).includes(keyTexto));
      if (parciales.length > 1 && new Set(parciales.map(o => normalizarTextoOrigen(o.detalle))).size > 1) {
        row = parciales[0];
      } else if (parciales.length > 1) {
        throw new Error(`El origen cartesiano ${sistema} "${key}" es ambiguo: hay ${parciales.length} orígenes con ese nombre (IDs: ${parciales.map(o => o.id).join(', ')}). Use el ID del origen o el texto completo de la lista.`);
      } else {
        row = parciales[0];
      }
    }
    if (!row || row.id == null) {
      throw new Error(`No se encontró el origen cartesiano ${sistema} "${key}". Use el ID del origen o el texto de "detalle" como aparece en la lista de orígenes.`);
    }

    const id = String(row.id);
    cacheOrigenes.set(cacheKey, id);
    return id;
  } finally {
    await con.close();
  }
}

async function resolverOrigenCartesianoMasivo(cells, indiceOrigen) {
  const valorFila = textoCelda(cells[indiceOrigen]);
  if (valorFila && !esMarcadorPlantilla(valorFila)) return buscarOrigenCartesiano(valorFila, sistemaReferenciaCartesianoActivo());

  const global = origenSeleccionadoGlobal();
  if (global) return global;

  throw new Error('Debe seleccionar un origen cartesiano en la interfaz o incluir la columna Origen en el archivo.');
}

function completarFilaPlanaCartesiana(row, columnasEsperadas) {
  if (!Array.isArray(row)) return row;
  const origenPorDefecto = textoOrigenSeleccionadoGlobal();
  if (columnasEsperadas === 4 && row.length === 3) return row.concat([origenPorDefecto]);
  if (columnasEsperadas === 4 && row.length >= 4 && (!row[3] || esMarcadorPlantilla(row[3]))) {
    const copia = row.slice();
    copia[3] = origenPorDefecto;
    return copia;
  }
  if (columnasEsperadas === 5 && row.length === 3) return row.concat(['0', origenPorDefecto]);
  if (columnasEsperadas === 5 && row.length === 4) {
    const posibleAltura = Number(String(row[3] || '').replace(',', '.'));
    if (Number.isFinite(posibleAltura)) return row.concat([origenPorDefecto]);
    return [row[0], row[1], row[2], '0', row[3] || origenPorDefecto];
  }
  if (columnasEsperadas === 5 && row.length >= 5 && (!row[4] || esMarcadorPlantilla(row[4]))) {
    const copia = row.slice();
    copia[4] = origenPorDefecto;
    return copia;
  }
  return row;
}

module.exports = {
  resolverOrigenCartesianoMasivo,
  completarFilaPlanaCartesiana,
};
