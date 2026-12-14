const { ETIQUETA_ORIGEN_SQL } = require('../db/etiqueta_origen.js');
const coord_planas_cartesianas = require("../class/coord_planas_cartesianas.js");
const coord_planas = require("../class/coord_planas.js");
const coord_curvilineas = require("../class/coord_curvilineas.js");
const coord_geocentricas = require("../class/coord_geocentricas.js");
const conexion = require('../db/conexion.js');
const { formatoNumero } = require('../class/formato.js');
const { parseNumeroFlexible, parseAnguloFlexible } = require('./controller/numero_utils.js');
const { resolverOrigenCartesianoMasivo, completarFilaPlanaCartesiana } = require('./controller/origen_cartesiano_masivo.js');
const {
    cargarSelectOrigenesUsuario,
    obtenerDetalleOrigenCartesiano,
    htmlDetalleOrigen,
} = require('./controller/origen_cartesiano_ui.js');
//importación de modulos matemáticos
const { planas_cartesianas_a_curvilineas, geocentricas_a_curvilineas, curvilineas_a_geocentricas, planas_a_curvilineas, curvilineas_a_planas, curvilineas_a_planas_cartesianas } = require('../controller/conversion_coordenadas.js');
const { origen_nacional, gauss_kruger, origen_UTM, origen_UTM_planas_a_curvilienas } = require('../controller/origen.js');
const origen = require('../class/origen.js');


document.addEventListener('DOMContentLoaded', () => {
    // Configuración de eventos
    document.getElementById('calcular').addEventListener('click', calcularOndulaciones);
    document.getElementById('limpiar').addEventListener('click', limpiarTabla);
    document.getElementById('tipo-coordenada').addEventListener('change', generarCabeceras);
    document.getElementById('cargar-archivo').addEventListener('change', cargarArchivo);
    window.__ondulacionMasivoCargaExterna = true;
    const origenesCartesianosSelect = document.getElementById('origenes-cartesianos');
    if (origenesCartesianosSelect) origenesCartesianosSelect.addEventListener('change', completarOrigenVisibleTabla);
    const modoOrigenPlanaSelect = document.getElementById('modo-origen-plana');
    if (modoOrigenPlanaSelect) {
        modoOrigenPlanaSelect.addEventListener('change', () => {
            actualizarPanelesOrigenPlana();
            generarCabeceras();
        });
    }

    function usaOrigenUsuarioPlana() {
        return document.getElementById('modo-origen-plana')?.value === 'usuario';
    }

    function tipoCoordenadaEfectivo() {
        const tipo = document.getElementById('tipo-coordenada').value;
        return tipo === 'plana-cartesiana' && usaOrigenUsuarioPlana() ? 'origen-usuario' : tipo;
    }

    // Función para generar cabeceras dinámicas según el tipo de coordenada
    function generarCabeceras() {
        const tipo = tipoCoordenadaEfectivo();
        console.log("Tipo de coordenada seleccionado:", tipo);

        const thead = document.querySelector('#tabla-datos thead');
        thead.innerHTML = '';

        let headers = [];
        switch (tipo) {
            case 'elipsoidal':
            case 'elipsoidales-grados':
                headers = ['ID', 'Latitud', 'Longitud'];
                break;
            case 'utm':
                headers = ['ID', 'Este', 'Norte', 'Zona'];
                break;
            case 'geocentrica':
                headers = ['ID', 'X', 'Y', 'Z'];
                break;
            case 'plana-cartesiana':
                headers = ['ID', 'X', 'Y', 'Origen'];
                break;
            case 'origen-usuario':
                headers = ['ID', 'X', 'Y'];
                break;
            case 'gauss-kruger':
                headers = ['ID', 'Este', 'Norte', 'Zona'];
                break;
            case 'origen-nacional':
                headers = ['ID', 'Este', 'Norte'];
                break;
            default:
                headers = ['ID'];
                break;
        }

        console.log("Cabeceras generadas:", headers);

        const tr = document.createElement('tr');
        headers.forEach(h => {
            const th = document.createElement('th');
            th.textContent = h;
            tr.appendChild(th);
        });
        thead.appendChild(tr);
    }

    // Función para cargar un archivo CSV
    function esXLSXValido(lib) {
        return lib
            && typeof lib.read === 'function'
            && lib.utils
            && typeof lib.utils.sheet_to_json === 'function';
    }

    function obtenerXLSX() {
        if (typeof XLSX !== 'undefined' && esXLSXValido(XLSX)) return XLSX;
        if (typeof window !== 'undefined' && esXLSXValido(window.XLSX)) return window.XLSX;
        if (typeof require === 'function') {
            try {
                const lib = require('xlsx');
                if (esXLSXValido(lib)) return lib;
            } catch (e) {}
        }
        return null;
    }

    function cargarArchivo(event) {
        const tipoCoordenada = document.getElementById('tipo-coordenada').value;
        if (!tipoCoordenada) {
            alert('Por favor seleccione un tipo de coordenada antes de cargar el archivo.');
            this.value = '';
            return;
        }
        if (document.querySelectorAll('#tabla-datos thead th').length === 0) generarCabeceras();
        const file = event.target.files[0];
        if (!file) { console.warn('No se seleccionó ningún archivo.'); return; }

        const infoEl = document.getElementById('archivo-detalles');
        const nombreEl = document.getElementById('nombre-archivo');
        const tamañoEl = document.getElementById('tamaño-archivo');
        if (infoEl) {
            infoEl.style.display = 'block';
            if (nombreEl) nombreEl.textContent = file.name;
            if (tamañoEl) tamañoEl.textContent = formatoNumero(file.size / 1024, 2) + ' KB';
        }

        const ext = file.name.split('.').pop().toLowerCase();
        console.log('Cargando archivo:', file.name, '| Extensión:', ext);

        if (ext === 'xlsx' || ext === 'xls') {
            const XLSXLib = obtenerXLSX();
            if (!XLSXLib) {
                alert('Librería Excel no disponible. Use CSV, TXT o DAT.'); return;
            }
            const reader = new FileReader();
            reader.onload = function (e) {
                try {
                    const wb = XLSXLib.read(e.target.result, { type: 'array' });
                    const ws = wb.Sheets[wb.SheetNames[0]];
                    const filas = XLSXLib.utils.sheet_to_json(ws, { header: 1, defval: '' });
                    poblarTabla(filas.slice(1).map(r => r.map(c => String(c).trim())));
                    _setFormatLabel(ext, null);
                } catch (err) {
                    console.error('Error leyendo Excel:', err);
                    alert('No se pudo leer el archivo Excel: ' + (err && err.message ? err.message : err));
                }
            };
            reader.readAsArrayBuffer(file);
        } else {
            const reader = new FileReader();
            reader.onload = function (e) {
                const lines = e.target.result.split('\n')
                    .map(l => l.replace(/\r/g, '').trim())
                    .filter(l => l !== '');
                if (lines.length < 2) { console.warn('Archivo sin datos.'); return; }
                const sep = _detectSep(lines[1] || lines[0]);
                _setFormatLabel(ext, sep);
                poblarTabla(lines.slice(1).map(l => _splitLine(l, sep)));
            };
            reader.readAsText(file, 'UTF-8');
        }
    }

    function _detectSep(linea) {
        if (/\t/.test(linea)) return '\t';
        if (/;/.test(linea)) return ';';
        if (/,/.test(linea)) return ',';
        return null;
    }

    function _splitLine(linea, sep) {
        if (!sep) return linea.trim().split(/\s+/);
        return linea.split(sep).map(c => c.trim());
    }

    function _setFormatLabel(ext, sep) {
        const SEP_N = { '\t': 'tabulador', ';': 'punto y coma', ',': 'coma' };
        const label = (ext === 'xlsx' || ext === 'xls') ? `Excel (.${ext})` : `${ext.toUpperCase()} — sep: ${SEP_N[sep] || 'espacios'}`;
        const el = document.getElementById('formato-detectado');
        if (el) el.textContent = label;
    }

    function poblarTabla(filas) {
        const columnsCount = document.querySelectorAll('#tabla-datos thead th').length;
        const tbody = document.querySelector('#tabla-datos tbody');
        const tabla = document.getElementById('tabla-datos');
        const tablaVacia = document.getElementById('tabla-vacia');
        tbody.innerHTML = '';
        let cargadas = 0;
        let omitidas = 0;
        const tipoActual = tipoCoordenadaEfectivo();
        filas.forEach((cols, idx) => {
            if (tipoActual === 'plana-cartesiana') cols = completarFilaPlanaCartesiana(cols, columnsCount);
            if (cols.length === columnsCount) {
                const tr = document.createElement('tr');
                cols.forEach(c => {
                    const td = document.createElement('td');
                    td.textContent = c;
                    tr.appendChild(td);
                });
                tbody.appendChild(tr);
                cargadas++;
            } else {
                omitidas++;
                console.warn(`Fila ${idx + 2}: ${cols.length} campos, esperados ${columnsCount}`);
            }
        });
        if (tabla) tabla.style.display = cargadas > 0 ? '' : 'none';
        if (tablaVacia) tablaVacia.style.display = cargadas > 0 ? 'none' : '';
        completarOrigenVisibleTabla();
        const formatoEl = document.getElementById('formato-detectado');
        if (formatoEl && omitidas > 0) {
            formatoEl.textContent += ` | ${omitidas} fila(s) omitidas`;
        }
        if (cargadas === 0 && filas.length > 0) {
            alert(`No se cargó ninguna fila. Revise que el archivo tenga ${columnsCount} columnas en el orden esperado.`);
        }
        console.log(`Datos cargados: ${cargadas} filas.`);
    }

    function textoOrigenPorDefecto() {
        const select = document.getElementById('origenes-cartesianos');
        if (!select || !select.value || select.value === 'defecto') return '';
        const option = select.options[select.selectedIndex];
        return option && option.textContent ? option.textContent.trim() : String(select.value).trim();
    }

    function completarOrigenVisibleTabla() {
        if (tipoCoordenadaEfectivo() !== 'plana-cartesiana') return;
        const origen = textoOrigenPorDefecto();
        if (!origen) return;
        document.querySelectorAll('#tabla-datos tbody tr').forEach(tr => {
            const celdas = tr.querySelectorAll('td');
            if (celdas.length < 4) return;
            const actual = celdas[3].textContent.trim();
            if (!actual || actual.toUpperCase() === 'ID_ORIGEN_O_DETALLE') {
                celdas[3].textContent = origen;
            }
        });
    }

    // Función para calcular ondulaciones
    async function calcularOndulaciones() {
        const rows = document.querySelectorAll('#tabla-datos tbody tr');
        if (rows.length === 0) { alert('No hay datos cargados para procesar.'); return; }

        const tipoCoordenada = tipoCoordenadaEfectivo();
        if (!tipoCoordenada) { alert("Por favor seleccione un tipo de coordenada."); return; }

        const filas = [];

        for (let i = 0; i < rows.length; i++) {
            const cells = rows[i].querySelectorAll('td');
            const id = cells[0].textContent.trim();
            try {
                const { lat, lon } = await convertirCoordenadas(tipoCoordenada, cells);
                if (isNaN(lat) || isNaN(lon)) {
                    filas.push([id, 'ERROR', 'ERROR', 'N/D']);
                    console.warn(`Fila ${i + 1}: coordenadas inválidas`);
                } else {
                    const ondulacion = await calcularOndulacionGeoidal(lat, lon);
                    filas.push([id, formatoNumero(lat, 10), formatoNumero(lon, 10), formatoNumero(ondulacion, 6)]);
                }
            } catch (err) {
                console.error(`Error en fila ${i + 1}:`, err);
                filas.push([id, 'ERROR', 'ERROR', 'ERROR']);
            }
        }

        if (typeof window.mostrarResultados === 'function') {
            window.mostrarResultados(['ID', 'Latitud', 'Longitud', 'N (m)'], filas);
        }
    }

    // Función para limpiar la tabla
    function limpiarTabla() {
        console.log("Limpiando tabla...");
        document.querySelector('#tabla-datos thead').innerHTML = '';
        document.querySelector('#tabla-datos tbody').innerHTML = '';
        document.getElementById('cargar-archivo').value = '';
        document.getElementById('tipo-coordenada').value = '';
        actualizarPanelesOrigenPlana();
    }

    // Función principal para calcular la ondulación geoidal
    function calcularOndulacionGeoidal(latitud, longitud) {
        console.log(`Calculando ondulación para lat:${latitud}, lon:${longitud}`);
        return new Promise((resolve, reject) => {
            cargarGrillaGeoidal()
                .then(datosGrilla => {
                    if (latitud < datosGrilla.minLatitud || latitud > datosGrilla.maxLatitud) {
                        return reject("Latitud fuera del rango permitido.");
                    }
                    if (longitud < datosGrilla.minLongitud || longitud > datosGrilla.maxLongitud) {
                        return reject("Longitud fuera del rango permitido.");
                    }

                    const rawI = Math.floor((datosGrilla.maxLatitud - latitud) / datosGrilla.incrementoLat);
                    const rawJ = Math.floor((longitud - datosGrilla.minLongitud) / datosGrilla.incrementoLon);
                    const maxI = datosGrilla.data.length - 2;
                    const maxJ = datosGrilla.data[0] ? datosGrilla.data[0].length - 2 : -1;
                    const i = Math.max(0, Math.min(rawI, maxI));
                    const j = Math.max(0, Math.min(rawJ, maxJ));

                    if (i < 0 || j < 0 || !datosGrilla.data[i] || !datosGrilla.data[i + 1]) {
                        return reject("La grilla geoidal está incompleta o el punto está fuera de cobertura.");
                    }

                    const norteOeste = datosGrilla.data[i][j];
                    const norteEste = datosGrilla.data[i][j + 1];
                    const surOeste = datosGrilla.data[i + 1][j];
                    const surEste = datosGrilla.data[i + 1][j + 1];

                    if ([norteOeste, norteEste, surOeste, surEste].some(v => typeof v !== 'number' || isNaN(v))) {
                        return reject("La grilla geoidal está incompleta para la celda de interpolación.");
                    }

                    const latNorte = datosGrilla.maxLatitud - i * datosGrilla.incrementoLat;
                    const latSur = latNorte - datosGrilla.incrementoLat;
                    const lonOeste = datosGrilla.minLongitud + j * datosGrilla.incrementoLon;
                    const lonEste = lonOeste + datosGrilla.incrementoLon;

                    console.log("Puntos para interpolación bilineal:", {
                        latNorte, latSur, lonOeste, lonEste,
                        norteOeste, norteEste, surOeste, surEste
                    });

                    const ondulacion = interpolacionBilineal(
                        latitud, longitud,
                        latNorte, latSur, lonOeste, lonEste,
                        norteOeste, norteEste, surOeste, surEste
                    );

                    resolve(ondulacion);
                })
                .catch(err => {
                    console.error("Error al cargar la grilla geoidal:", err);
                    reject(`Error al cargar la grilla geoidal: ${err}`);
                });
        });
    }

    // Función para cargar la grilla geoidal. Se lee y analiza una sola vez por
    // modelo: antes se releía el archivo completo en cada fila (≈33 ms por
    // fila con GEOCOL2004). Los valores interpolados no cambian.
    const grillasCargadas = new Map();
    function cargarGrillaGeoidal() {
        var sel = document.getElementById('modelo-grilla');
        var archivo = (sel && sel.value === 'geocol2023')
            ? 'grids/Gravimetric_QGeoidCOL2023.txt'
            : 'grids/Geocol2004.txt';
        if (!grillasCargadas.has(archivo)) {
            const promesa = leerGrillaGeoidal(archivo);
            promesa.catch(() => grillasCargadas.delete(archivo));
            grillasCargadas.set(archivo, promesa);
        }
        return grillasCargadas.get(archivo);
    }

    function leerGrillaGeoidal(archivo) {
        return new Promise((resolve, reject) => {
            fetch(archivo)
                .then(response => {
                    if (!response.ok) {
                        throw new Error(`Error al cargar el archivo: ${response.statusText}`);
                    }
                    return response.text();
                })
                .then(data => {
                    const lineas = data.split('\n').filter(linea => linea.trim() !== '');
                    if (lineas.length < 2) {
                        throw new Error("El archivo de grilla no contiene datos suficientes.");
                    }

                    const cabecera = lineas[0].trim().split(/\s+/).map(parseFloat);
                    const minLatitud    = cabecera[0];
                    const maxLatitud    = cabecera[1];
                    const minLongitud   = cabecera[2];
                    const maxLongitud   = cabecera[3];
                    const incrementoLat = cabecera[4];
                    const incrementoLon = cabecera[5];

                    const dataGrilla = lineas.slice(1).map(linea =>
                        linea.trim().split(/\s+/).map(parseFloat)
                    );

                    resolve({
                        minLatitud,
                        maxLatitud,
                        minLongitud,
                        maxLongitud,
                        incrementoLat,
                        incrementoLon,
                        data: dataGrilla
                    });
                })
                .catch(err => {
                    reject(err);
                });
        });
    }

    // Interpolación bilineal
    function interpolacionBilineal(
        lat, lon, latNorte, latSur, lonOeste, lonEste,
        norteOeste, norteEste, surOeste, surEste
    ) {
        console.log("Interpolando con bilineal:");
        const deltaLat = latNorte - lat;
        const deltaLon = lon - lonOeste;

        const t = deltaLat / (latNorte - latSur);
        const u = deltaLon / (lonEste - lonOeste);

        const resultado = (
            (1 - t) * (1 - u) * norteOeste +
            (1 - t) * u * norteEste +
            t * (1 - u) * surOeste +
            t * u * surEste
        );

        console.log("Resultado de interpolación:", resultado);
        return resultado;
    }


    // funcion para mostrar el origen de coordenadas cuando este se seleccione
    document.getElementById('tipo-coordenada').addEventListener('change', async function () {
        var opcion = document.getElementById('tipo-coordenada').value;
        actualizarPanelesOrigenPlana();
        var div_planas = document.getElementById('origen-cartesiano-tab');
        var div_usuario = document.getElementById('origen-usuario-tab');
        var div_origen_gauss = document.getElementById('origen-gauss-tab');
        if (opcion == 'plana-cartesiana') {
            div_origen_gauss.hidden = true;
            const usarUsuario = usaOrigenUsuarioPlana();
            if (div_usuario) div_usuario.hidden = !usarUsuario;
            div_planas.hidden = usarUsuario;
            if (usarUsuario) {
                cargarSelectOrigenesUsuario('origenes-cartesianos-usuario', 'MAGNA-SIRGAS');
                return;
            }
            var con = new conexion();

            console.log('dentro de planas cartesianas')


            var sist_refe = 'MAGNA-SIRGAS';
            try {
                await con.open();

                //seleccionar a todos los departamentos
                var query_departamentos = "select DISTINCT d.id, d.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where sr.nombre = ? order by d.nombre asc";
                var result_departamento = await con.getAll(query_departamentos, [sist_refe]);



                var select_departamento_planas_destino = document.getElementById('departamento');
                select_departamento_planas_destino.innerHTML = '<option value="defecto" >Seleccione Departamento</option>';

                result_departamento.forEach(i => {

                    var option_departamento = document.createElement('option');
                    option_departamento.value = i.id,
                        option_departamento.textContent = i.nombre;


                    select_departamento_planas_destino.appendChild(option_departamento);


                });



                //funcion para mostrar los municipios segun el departamento que se encuentre activo

                document.getElementById('departamento').addEventListener("change", async function () {
                    //seleccionar a todos los departamentos

                    try {
                        var sist_refe = 'MAGNA-SIRGAS';
                        await con.open();
                        var id_departamento = document.getElementById('departamento').value;
                        var query_municipios = "select DISTINCT  m.id, m.nombre from departamento d inner join municipio m on m.fk_departamento = d.id inner join origen_cartografico oc on oc.fk_municipio = m.id inner join sistema_referencia sr on sr.id = oc.fk_sistema where m.fk_departamento = ? and sr.nombre = ? order by m.nombre asc";
                        var parametros_municipio = [id_departamento.toString(), sist_refe]
                        var result_municipio = await con.getAll(query_municipios, parametros_municipio);

                        var select_municipios = document.getElementById('municipio');

                        select_municipios.innerHTML = '<option value="defecto">Seleccione Municipio</option>';


                        result_municipio.forEach(i => {

                            var option_municipio = document.createElement('option');
                            option_municipio.value = i.id,
                                option_municipio.textContent = i.nombre;


                            select_municipios.appendChild(option_municipio);
                        });



                        console.log(result_municipio)

                    } catch (error) {
                        console.error("Ocurrió un error:", error);
                        return null;
                    } finally {
                        await con.close();
                    }





                });


                document.getElementById('municipio').addEventListener("change", async function () {

                    try {
                        await con.open();
                        var select_municipio_detalle = document.getElementById('municipio').value;

                        //traer todos los datos del origen cartografico
                        var query_origen = "select o.id, d.nombre as departamento, m.nombre as municipio, c.nombre as corregimiento, " + ETIQUETA_ORIGEN_SQL + " as detalle , o.descripcion as descripcion, s.nombre as sistema_referencia  from departamento d inner join municipio m on d.id = m.fk_departamento  inner join origen_cartografico o on m.id = o.fk_municipio LEFT join  corregimiento c on c.id = o.fk_corregimiento  inner join sistema_referencia s on s.id = o.fk_sistema where m.id = ? and s.nombre = ? ";
                        var sist_refe = 'MAGNA-SIRGAS'



                        var parametros_detalle = [select_municipio_detalle, sist_refe]
                        var result_origen_detalle = await con.getAll(query_origen, parametros_detalle);

                        var detalle_select_origen = document.getElementById('origenes-cartesianos');
                        detalle_select_origen.innerHTML = '<option value="defecto">Seleccione año, municipio y/o corregimiento</option>';

                        result_origen_detalle.forEach(i => {

                            var option_detalle = document.createElement('option');
                            option_detalle.value = i.id,
                                option_detalle.textContent = i.detalle;


                            detalle_select_origen.appendChild(option_detalle);
                        });
                        console.log(result_origen_detalle)

                    } catch (error) {
                        console.error("Ocurrió un error:", error);
                        return null;
                    } finally {
                        await con.close();
                    }
                })
            } catch (error) {
                console.error("Ocurrió un error:", error);
                return null;
            } finally {
                await con.close();
            }
        } else if (opcion == 'gauss-kruger') {
            div_origen_gauss.hidden = false;
            div_planas.hidden = true;
            if (div_usuario) div_usuario.hidden = true;
        } else if (opcion == 'origen-usuario') {
            div_origen_gauss.hidden = true;
            div_planas.hidden = true;
            if (div_usuario) {
                div_usuario.hidden = false;
                cargarSelectOrigenesUsuario('origenes-cartesianos-usuario', 'MAGNA-SIRGAS');
            }
        } else {
            div_origen_gauss.hidden = true;
            div_planas.hidden = true;
            if (div_usuario) div_usuario.hidden = true;
        }
    });

    function actualizarPanelesOrigenPlana() {
        const tipo = document.getElementById('tipo-coordenada')?.value || '';
        const modoPanel = document.getElementById('modo-plana-cartesiana-tab');
        const divPlanas = document.getElementById('origen-cartesiano-tab');
        const divUsuario = document.getElementById('origen-usuario-tab');
        const esPlana = tipo === 'plana-cartesiana';
        const esUsuario = esPlana && usaOrigenUsuarioPlana();
        if (modoPanel) modoPanel.hidden = !esPlana;
        if (divPlanas) divPlanas.hidden = !esPlana || esUsuario;
        if (divUsuario) divUsuario.hidden = !esUsuario;
        if (esUsuario) cargarSelectOrigenesUsuario('origenes-cartesianos-usuario', 'MAGNA-SIRGAS');
    }



    //funcion para mostrar informacion de planas cartesianas
    const detalle_origen = document.getElementById('informacion_origen');
    if (detalle_origen) {
        detalle_origen.addEventListener('show.bs.modal', async function () {
            const modalBodyContent = document.getElementById('modal-body-content');

            var id_origen_cartesiano = document.getElementById('origenes-cartesianos').value;
            console.log(id_origen_cartesiano);
            var mensaje_detalle = '';
            if (id_origen_cartesiano == 'defecto') {
                mensaje_detalle = '<h4>No has escogido origen de coordenadas cartesianas</h4>';

            } else {
                try {
                    var select_detalle_id = document.getElementById('origenes-cartesianos').value;
                    var roc = await obtenerDetalleOrigenCartesiano(select_detalle_id);

                    var headModal = document.getElementById('informacion_origen_Label')
                    headModal.textContent = roc.detalle;

                    mensaje_detalle = htmlDetalleOrigen(roc);

                    console.log("info", roc)

                } catch (error) {
                    console.error("Ocurrió un error:", error);
                    return null;
                }
            }

            if (modalBodyContent) {

                modalBodyContent.innerHTML = mensaje_detalle;

            }
        });
    }


    // Función para convertir según tipo (placeholder)
    async function convertirCoordenadas(tipo, cells) {

        let lat = null, lon = null;
        switch (tipo) {
            case 'elipsoidal':
            case 'elipsoidales-grados':
                lat = parseAngleValue(cells[1].textContent.trim());
                lon = parseAngleValue(cells[2].textContent.trim());
                break;
            case 'utm':
                var nutm = parseNumeroFlexible(cells[2].textContent.trim());
                var eutm = parseNumeroFlexible(cells[1].textContent.trim());
                var huso_pre = cells[3].textContent.trim();
                var huso = parseInt(huso_pre, 10);
                var hemisferio = huso_pre.slice(-1).toUpperCase();

                var c_utm = new coord_planas(nutm, eutm, 0)
                var origen_utm = await origen_UTM_planas_a_curvilienas(huso, hemisferio);

                let cutm = await planas_a_curvilineas(c_utm, origen_utm, 'MAGNA-SIRGAS');
                var cc = new coord_curvilineas(cutm.phi, cutm.lambda, cutm.h);

                lat = cc.phi;
                lon = cc.lambda;
                break;
            case 'gauss-kruger':
                var ngk = parseNumeroFlexible(cells[2].textContent.trim());
                var egk = parseNumeroFlexible(cells[1].textContent.trim());
                var origen_gauss_partida = document.getElementById('origen-gauss').value;
                var c_gk = new coord_planas(ngk, egk, 0);

                var o = await gauss_kruger(origen_gauss_partida, 'MAGNA-SIRGAS');

                let cgk = await planas_a_curvilineas(c_gk, o, 'MAGNA-SIRGAS');
                var cc = new coord_curvilineas(cgk.phi, cgk.lambda, cgk.h);

                lat = cc.phi;
                lon = cc.lambda;

                break;

            case 'origen-nacional':
                var norte_on = parseNumeroFlexible(cells[2].textContent.trim());
                var este_on = parseNumeroFlexible(cells[1].textContent.trim());
                var cp_on = new coord_planas(norte_on, este_on, 0);
                let on = await origen_nacional('MAGNA-SIRGAS');
                var ccr = await planas_a_curvilineas(cp_on, on, 'MAGNA-SIRGAS');
                var cc = new coord_curvilineas(ccr.phi, ccr.lambda, 0);


                lat = cc.phi;
                lon = cc.lambda;


                break;
            case 'plana-cartesiana':
                var npc = parseNumeroFlexible(cells[2].textContent.trim());
                var epc = parseNumeroFlexible(cells[1].textContent.trim());

                var origen_cartesiano = await resolverOrigenCartesianoMasivo(cells, 3);
                var c_p = new coord_planas(npc, epc, 0);
                let c_cc_m = await planas_cartesianas_a_curvilineas(c_p, origen_cartesiano);

                var cc = new coord_curvilineas(c_cc_m.phi, c_cc_m.lambda, c_cc_m.h);

                lat = cc.phi;
                lon = cc.lambda;
                console.log('coordenadas planas', lat, lon)


                break;
            case 'origen-usuario':
                var npc_usuario = parseNumeroFlexible(cells[2].textContent.trim());
                var epc_usuario = parseNumeroFlexible(cells[1].textContent.trim());
                var origen_usuario = document.getElementById('origenes-cartesianos-usuario').value;
                if (!origen_usuario || origen_usuario === 'defecto') {
                    throw new Error('Debe seleccionar un origen creado por el usuario.');
                }
                var c_p_usuario = new coord_planas(npc_usuario, epc_usuario, 0);
                let c_cc_usuario = await planas_cartesianas_a_curvilineas(c_p_usuario, origen_usuario);
                var cc_usuario = new coord_curvilineas(c_cc_usuario.phi, c_cc_usuario.lambda, c_cc_usuario.h);
                lat = cc_usuario.phi;
                lon = cc_usuario.lambda;
                break;
            case 'geocentrica': {
                const gcX = parseNumeroFlexible(cells[1].textContent.trim());
                const gcY = parseNumeroFlexible(cells[2].textContent.trim());
                const gcZ = parseNumeroFlexible(cells[3].textContent.trim());
                const gcCurv = await geocentricas_a_curvilineas(new coord_geocentricas(gcX, gcY, gcZ), 'MAGNA-SIRGAS');
                lat = gcCurv.phi;
                lon = gcCurv.lambda;
                break;
            }
        }
        return { lat, lon };
    }

    function parseAngleValue(value) {
        return parseAnguloFlexible(value);
    }




});
