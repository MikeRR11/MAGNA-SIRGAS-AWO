const fs = require('fs');
const os = require('os');
const path = require('path');

const SISTEMAS = {
  'BOGOTÁ': 1,
  'BOGOTA': 1,
  'MAGNA-SIRGAS': 2,
};

function directorioBaseDatosUsuario() {
  const base = process.env.APPDATA
    || (process.platform === 'darwin'
      ? path.join(os.homedir(), 'Library', 'Application Support')
      : path.join(os.homedir(), '.config'));
  return base;
}

function directoriosDatosUsuario() {
  const base = directorioBaseDatosUsuario();
  return [
    process.env.MAGNA_SIRGAS_USERDATA,
    path.join(base, 'magnasirgas7'),
    path.join(base, 'Magna Sirgas 7'),
  ].filter(Boolean).filter((dir, index, lista) => lista.indexOf(dir) === index);
}

function directorioDatosUsuario() {
  return directoriosDatosUsuario()[0];
}

function rutaArchivo() {
  return path.join(directorioDatosUsuario(), 'origenes_cartesianos_usuario.json');
}

function rutasArchivos() {
  return directoriosDatosUsuario().map(dir => path.join(dir, 'origenes_cartesianos_usuario.json'));
}

function leerArchivo() {
  const encontrados = new Map();
  let pudoLeer = false;
  for (const archivo of rutasArchivos()) {
    if (!fs.existsSync(archivo)) continue;
    pudoLeer = true;
    try {
      const data = JSON.parse(fs.readFileSync(archivo, 'utf8'));
      if (!Array.isArray(data)) continue;
      data.forEach(origen => {
        if (origen && esIdUsuario(origen.id)) encontrados.set(origen.id, origen);
      });
    } catch (err) {
      console.error('No se pudo leer origenes_cartesianos_usuario.json:', err);
    }
  }
  if (!pudoLeer) return [];
  return Array.from(encontrados.values());
}

function guardarArchivo(origenes) {
  const contenido = JSON.stringify(origenes, null, 2);
  for (const archivo of rutasArchivos()) {
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    fs.writeFileSync(archivo, contenido, 'utf8');
  }
}

function esIdUsuario(id) {
  return /^user:[a-z0-9_-]+$/i.test(String(id || '').trim());
}

function normalizarTexto(valor) {
  return String(valor || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function numero(valor, campo) {
  const n = Number(String(valor ?? '').trim().replace(',', '.'));
  if (!Number.isFinite(n)) throw new Error(`El campo ${campo} debe ser numérico.`);
  return n;
}

function sistemaNormalizado(valor) {
  const nombre = String(valor || 'MAGNA-SIRGAS').trim().toUpperCase();
  const id = SISTEMAS[nombre];
  if (!id) throw new Error('Sistema de referencia inválido.');
  return nombre === 'BOGOTA' ? 'BOGOTÁ' : nombre;
}

function prepararOrigen(input, idExistente) {
  const sistema = sistemaNormalizado(input.sistema_referencia);
  const detalle = String(input.detalle || '').trim();
  if (!detalle) throw new Error('El nombre/detalle del origen es obligatorio.');
  const latitud = numero(input.latitud, 'latitud');
  const longitud = numero(input.longitud, 'longitud');
  if (latitud < -90 || latitud > 90) throw new Error('La latitud debe estar entre -90 y 90 grados.');
  if (longitud < -180 || longitud > 180) throw new Error('La longitud debe estar entre -180 y 180 grados.');

  return {
    id: idExistente || `user:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    fk_sistema: SISTEMAS[sistema],
    sistema_referencia: sistema,
    detalle,
    anio: String(input.anio || '').trim(),
    departamento: String(input.departamento || '').trim(),
    municipio: String(input.municipio || '').trim(),
    corregimiento: String(input.corregimiento || '').trim(),
    codigo_municipio: String(input.codigo_municipio || '').trim(),
    codigo_centro_poblado: String(input.codigo_centro_poblado || '').trim(),
    tipo_centro_poblado: String(input.tipo_centro_poblado || '').trim(),
    latitud,
    longitud,
    norte: numero(input.norte, 'falso norte'),
    este: numero(input.este, 'falso este'),
    plano_proyeccion: numero(input.plano_proyeccion, 'plano de proyección'),
    descripcion: String(input.descripcion || '').trim(),
    oficial: 0,
    usuario: true,
    actualizado_en: new Date().toISOString(),
  };
}

function listarOrigenesUsuario(sistema) {
  const sistemaFiltro = sistema ? sistemaNormalizado(sistema) : '';
  return leerArchivo()
    .filter(o => !sistemaFiltro || o.sistema_referencia === sistemaFiltro)
    .sort((a, b) => String(a.detalle).localeCompare(String(b.detalle), 'es'));
}

function obtenerOrigenUsuario(id) {
  const key = String(id || '').trim();
  if (!esIdUsuario(key)) return null;
  return leerArchivo().find(o => o.id === key) || null;
}

function buscarOrigenUsuario(valor, sistema) {
  const key = String(valor || '').trim();
  if (!key) return null;
  if (esIdUsuario(key)) return obtenerOrigenUsuario(key);

  const normalizado = normalizarTexto(key);
  const candidatos = listarOrigenesUsuario(sistema);
  return candidatos.find(o => normalizarTexto(o.detalle) === normalizado)
    || candidatos.find(o => normalizarTexto(o.detalle).includes(normalizado))
    || null;
}

function guardarOrigenUsuario(input) {
  const origenes = leerArchivo();
  const origen = prepararOrigen(input, input.id && esIdUsuario(input.id) ? input.id : null);
  const idx = origenes.findIndex(o => o.id === origen.id);
  if (idx >= 0) origenes[idx] = origen;
  else origenes.push(origen);
  guardarArchivo(origenes);
  return origen;
}

function eliminarOrigenUsuario(id) {
  const key = String(id || '').trim();
  if (!esIdUsuario(key)) return false;
  const origenes = leerArchivo();
  const restantes = origenes.filter(o => o.id !== key);
  if (restantes.length === origenes.length) return false;
  guardarArchivo(restantes);
  return true;
}

module.exports = {
  esIdUsuario,
  normalizarTexto,
  listarOrigenesUsuario,
  obtenerOrigenUsuario,
  buscarOrigenUsuario,
  guardarOrigenUsuario,
  eliminarOrigenUsuario,
  rutaArchivo,
  rutasArchivos,
};
