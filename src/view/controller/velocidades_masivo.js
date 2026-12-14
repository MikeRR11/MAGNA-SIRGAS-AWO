const { ETIQUETA_ORIGEN_SQL } = require('../db/etiqueta_origen.js');
const coord_planas_cartesianas = require("../class/coord_planas_cartesianas.js");
const coord_planas = require("../class/coord_planas.js");
const coord_curvilineas = require("../class/coord_curvilineas.js");
const coord_geocentricas = require("../class/coord_geocentricas.js");
const conexion = require('../db/conexion.js');
const { formatoNumero } = require('../class/formato.js');
const { resolverOrigenCartesianoMasivo, completarFilaPlanaCartesiana } = require('./controller/origen_cartesiano_masivo.js');
const {
    cargarSelectOrigenesUsuario,
    obtenerDetalleOrigenCartesiano,
    htmlDetalleOrigen,
} = require('./controller/origen_cartesiano_ui.js');
const { parseNumeroFlexible, parseAnguloFlexible } = require('./controller/numero_utils.js');
//importación de modulos matemáticos
const { planas_cartesianas_a_curvilineas, geocentricas_a_curvilineas, curvilineas_a_geocentricas, planas_a_curvilineas, curvilineas_a_planas, curvilineas_a_planas_cartesianas } = require('../controller/conversion_coordenadas.js');
const { origen_nacional, gauss_kruger, origen_UTM, origen_UTM_planas_a_curvilienas } = require('../controller/origen.js');
const origen = require('../class/origen.js');


document.addEventListener('DOMContentLoaded', () => {
    const modelosVelocidadInfo = {
        'Velogrid2022.txt': { nombre: 'VEMOS 2022', archivo: 'Velogrid2022.txt' },
        'Velogrid2017.txt': { nombre: 'VEMOS 2017', archivo: 'Velogrid2017.txt' },
        'Velogrid2015.txt': { nombre: 'VEMOS 2015', archivo: 'Velogrid2015.txt' },
        'Velogrid2010.txt': { nombre: 'VEMOS 2009', archivo: 'Velogrid2010.txt' },
        'Velogrid2003.txt': { nombre: 'VEMOS 2003', archivo: 'Velogrid2003.txt' },
    };
    const grillasVelocidadCache = new Map();

    // Configuración de eventos
    document.getElementById('calcular').addEventListener('click', calcularVelocidadesMasivas);
    document.getElementById('limpiar').addEventListener('click', limpiarTabla);
    document.getElementById('tipo-coordenada').addEventListener('change', generarCabeceras);
    document.getElementById('cargar-archivo').addEventListener('change', cargarArchivo);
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

    function generarCabeceras() {
        const tipo = tipoCoordenadaEfectivo();
        console.log("generarCabeceras() - Tipo de coordenada seleccionado:", tipo);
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

    function filasDesdeExcel(XLSXLib, data) {
        const wb = XLSXLib.read(data, { type: 'array' });
        for (const sheetName of wb.SheetNames || []) {
            const ws = wb.Sheets[sheetName];
            const filas = XLSXLib.utils.sheet_to_json(ws, { header: 1, defval: '' })
                .map(r => r.map(c => String(c).trim()))
                .filter(r => r.some(c => c !== ''));
            if (filas.length > 0) return filas;
        }
        return [];
    }

    function cargarArchivo(event) {
        event.stopImmediatePropagation();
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
                    const filas = filasDesdeExcel(XLSXLib, e.target.result);
                    if (filas.length < 2) {
                        alert('El archivo Excel no contiene encabezado y filas de datos.');
                        return;
                    }
                    poblarTabla(filas.slice(1));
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

    async function calcularVelocidadesMasivas() {
        console.log("Iniciando cálculo masivo de velocidades...");
        const rows = document.querySelectorAll('#tabla-datos tbody tr');
        console.log("Filas a procesar:", rows.length);

        if (rows.length === 0) {
            alert('No hay datos cargados para procesar.');
            return;
        }

        const tipoCoordenada = tipoCoordenadaEfectivo();
        console.log("Tipo de coordenada para el cálculo:", tipoCoordenada);

        if (!tipoCoordenada) {
            alert("Por favor seleccione un tipo de coordenada.");
            return;
        }

        const modeloSelect = document.getElementById("modelo-velocidades");
        const modelo = modeloSelect.value;

        const resultados = [];
        const fallidos = [];

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const cells = row.querySelectorAll('td');

            const id = cells[0].textContent.trim();
            console.log(`Procesando fila #${i + 1}, ID:${id}`);

            try {
                const coords = await convertirCoordenadas(tipoCoordenada, cells);
                const { lat, lon, x, y, z } = coords;
                console.log(`Coordenadas convertidas para ID ${id}: lat=${lat}, lon=${lon}, x=${x}, y=${y}, z=${z}`);

                if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
                    fallidos.push({ id, fila: i + 1, motivo: 'Coordenadas inválidas' });
                    console.warn(`Coordenadas inválidas en la fila ${i + 1}, ID:${id}`);
                    continue;
                }

                console.log(`Llamando a getVelocitiesFromFile() para ID ${id}`);
                const velocities = await getVelocitiesFromFile(lat, lon, modelo);
                console.log(`Velocidades obtenidas para ID ${id}:`, velocities);

                if (velocities) {
                    const meta = velocities.meta || {};
                    resultados.push({
                        id,
                        lat: formatoNumero(lat, 10),
                        lon: formatoNumero(lon, 10),
                        velocitySN: formatoNumero(velocities.velocitySN, 6),
                        velocityWE: formatoNumero(velocities.velocityWE, 6),
                        velocityX: formatoNumero(velocities.velocityX, 6),
                        velocityY: formatoNumero(velocities.velocityY, 6),
                        velocityZ: formatoNumero(velocities.velocityZ, 6),
                        modelo: modeloNombre(modelo),
                        archivoModelo: modelo,
                        metodo: meta.metodo || '',
                        nodosUsados: meta.nodosUsados || 0,
                        estado: meta.estado || 'Calculado',
                        meta,
                    });
                } else {
                    fallidos.push({ id, fila: i + 1, motivo: 'Sin cobertura de grilla' });
                    console.error(`No se pudo calcular velocidades para ID ${id}.`);
                }
            } catch (error) {
                fallidos.push({ id, fila: i + 1, motivo: error && error.message ? error.message : String(error) });
                console.error(`Error en ID ${id}:`, error);
            }
        }

        console.log("Todos los puntos procesados. Generando archivo CSV...");
        generarArchivoCSV(resultados, fallidos, tipoCoordenada, modelo, rows.length);
    }

    function limpiarTabla() {
        console.log("Limpiando tabla...");
        document.querySelector('#tabla-datos thead').innerHTML = '';
        document.querySelector('#tabla-datos tbody').innerHTML = '';
        document.getElementById('cargar-archivo').value = '';
        document.getElementById('tipo-coordenada').value = '';
        actualizarPanelesOrigenPlana();
    }

    function generarArchivoCSV(resultados, fallidos = [], tipoCoordenada = '', modelo = '', totalPuntos = resultados.length) {
        console.log("Generando archivo CSV con resultados:", resultados);
        const headers = ['ID', 'Latitud', 'Longitud', 'VelocidadSN', 'VelocidadWE', 'VelocidadX', 'VelocidadY', 'VelocidadZ', 'Modelo', 'Método', 'Nodos', 'Estado'];
        const filas = resultados.map(r => [
            r.id,
            r.lat,
            r.lon,
            r.velocitySN,
            r.velocityWE,
            r.velocityX,
            r.velocityY,
            r.velocityZ,
            r.modelo,
            r.metodo,
            r.nodosUsados,
            r.estado
        ]);

        if (typeof window.mostrarResultados === 'function') {
            window.mostrarResultados(headers, filas);
        }
        if (typeof window.mostrarTrazabilidadVelocidades === 'function') {
            const resumen = crearResumenTrazabilidadVelocidades(resultados, fallidos, tipoCoordenada, modelo, totalPuntos);
            window.mostrarTrazabilidadVelocidades(resumen);
        }

        if (resultados.length === 0) {
            alert('No se generaron resultados válidos. Revise las coordenadas y la cobertura de la grilla.');
        } else if (fallidos.length > 0) {
            alert(`Se calcularon ${resultados.length} punto(s) y ${fallidos.length} quedaron sin resultado. Revise la trazabilidad del lote.`);
        }
    }

    function modeloNombre(modeloArchivo) {
        return modelosVelocidadInfo[modeloArchivo]?.nombre || modeloArchivo || '';
    }

    function getFilePathByModel(modeloArchivo) {
        const modelSelect = document.getElementById("modelo-velocidades");
        const archivo = modeloArchivo || modelSelect.value;
        const filePath = `grids/${archivo}`;
        console.log("Modelo de velocidades seleccionado:", archivo, "Ruta:", filePath);
        return filePath;
    }

    function parsearLineaVelocidad(line, modeloArchivo) {
        const parts = line.trim().split(';');
        if (parts.length < 4) return null;
        const pLat = parseFloat(parts[0]);
        const pLon = parseFloat(parts[1]);
        const vSN  = parseFloat(parts[2]);
        const vWE  = parseFloat(parts[3]);
        if (isNaN(pLat) || isNaN(pLon) || isNaN(vSN) || isNaN(vWE)) return null;
        return [pLat, pLon, vSN, vWE];
    }

    async function cargarGrillaVelocidad(modeloArchivo) {
        const filePath = getFilePathByModel(modeloArchivo);
        if (grillasVelocidadCache.has(filePath)) return grillasVelocidadCache.get(filePath);

        const response = await fetch(filePath);
        if (!response.ok) throw new Error("No se pudo cargar el archivo de grilla.");

        const textData = await response.text();
        const lines = textData.trim().split('\n');

        // Parsear todos los puntos de la grilla
        const puntos = [];
        for (const line of lines) {
            const punto = parsearLineaVelocidad(line, modeloArchivo);
            if (punto) puntos.push(punto);
        }
        if (puntos.length === 0) throw new Error("La grilla de velocidades no contiene puntos válidos.");

        // Paso de la grilla
        const latsU   = [...new Set(puntos.map(p => p[0]))].sort((a, b) => a - b);
        const lonsU   = [...new Set(puntos.map(p => p[1]))].sort((a, b) => a - b);
        const stepLat = latsU.length > 1 ? Math.round((latsU[1] - latsU[0]) * 1e6) / 1e6 : 1.0;
        const stepLon = lonsU.length > 1 ? Math.round((lonsU[1] - lonsU[0]) * 1e6) / 1e6 : 1.0;

        // Mapa de búsqueda
        const grilla = new Map();
        for (const [pLat, pLon, vSN, vWE] of puntos) {
            grilla.set(`${pLat.toFixed(6)},${pLon.toFixed(6)}`, { vSN, vWE });
        }

        const grillaInfo = {
            archivo: modeloArchivo,
            ruta: filePath,
            puntos,
            latsU,
            lonsU,
            stepLat,
            stepLon,
            grilla,
            latMin: latsU[0],
            latMax: latsU[latsU.length - 1],
            lonMin: lonsU[0],
            lonMax: lonsU[lonsU.length - 1],
        };
        grillasVelocidadCache.set(filePath, grillaInfo);
        return grillaInfo;
    }

    async function getVelocitiesFromFile(lat, lon, modeloArchivo) {
        const grillaInfo = await cargarGrillaVelocidad(modeloArchivo);
        const {
            grilla,
            stepLat,
            stepLon,
            latMin,
            latMax,
            lonMin,
            lonMax,
            latsU,
            lonsU,
            ruta,
        } = grillaInfo;
        const k = (v) => v.toFixed(6);

        if (lat < latMin || lat > latMax || lon < lonMin || lon > lonMax) {
            return null;
        }

        // Coincidencia exacta con nodo
        const exact = grilla.get(`${k(lat)},${k(lon)}`);
        if (exact) {
            const vel = new Velocities();
            vel.setVelocitySN(exact.vSN);
            vel.setVelocityWE(exact.vWE);
            const resultado = calculateXYZ(vel, new EllipsoidalCoordinate(lat, lon, 0));
            resultado.meta = {
                modelo: modeloNombre(modeloArchivo),
                archivo: modeloArchivo,
                ruta,
                metodo: 'Nodo exacto',
                estado: 'Calculado en nodo de grilla',
                nodosUsados: 1,
                cobertura: { latMin, latMax, lonMin, lonMax, stepLat, stepLon, totalNodos: grilla.size },
                nodos: [{ lat, lon, velocitySN: exact.vSN, velocityWE: exact.vWE, distancia: 0 }],
            };
            return resultado;
        }

        // Nodos de la celda que rodea al punto
        const latS = Math.max(...latsU.filter(value => value <= lat));
        const latN = Math.min(...latsU.filter(value => value >= lat));
        const lonW = Math.max(...lonsU.filter(value => value <= lon));
        const lonE = Math.min(...lonsU.filter(value => value >= lon));

        const cornersMap = new Map();
        [
            { data: grilla.get(`${k(latN)},${k(lonW)}`), coordLat: latN, coordLon: lonW },
            { data: grilla.get(`${k(latN)},${k(lonE)}`), coordLat: latN, coordLon: lonE },
            { data: grilla.get(`${k(latS)},${k(lonW)}`), coordLat: latS, coordLon: lonW },
            { data: grilla.get(`${k(latS)},${k(lonE)}`), coordLat: latS, coordLon: lonE },
        ].forEach(corner => {
            if (!corner.data) return;
            cornersMap.set(`${k(corner.coordLat)},${k(corner.coordLon)}`, corner);
        });
        const corners = Array.from(cornersMap.values());

        if (corners.length === 0) return null;

        // IDW con los nodos de la celda disponibles (especificación IGAC)
        const qCoord = new EllipsoidalCoordinate(lat, lon);
        let numSN = 0, numWE = 0, denom = 0;
        const nodos = [];
        for (const corner of corners) {
            const [d] = calculateInverse(qCoord, new EllipsoidalCoordinate(corner.coordLat, corner.coordLon));
            if (isNaN(d) || d === 0) continue;
            numSN += corner.data.vSN / d;
            numWE += corner.data.vWE / d;
            denom += 1 / d;
            nodos.push({
                lat: corner.coordLat,
                lon: corner.coordLon,
                velocitySN: corner.data.vSN,
                velocityWE: corner.data.vWE,
                distancia: d,
            });
        }
        if (denom === 0) return null;

        const vel = new Velocities();
        vel.setVelocitySN(numSN / denom);
        vel.setVelocityWE(numWE / denom);
        const resultado = calculateXYZ(vel, new EllipsoidalCoordinate(lat, lon, 0));
        resultado.meta = {
            modelo: modeloNombre(modeloArchivo),
            archivo: modeloArchivo,
            ruta,
            metodo: corners.length === 4 ? 'IDW celda 4 nodos' : `IDW parcial ${corners.length} nodo(s)`,
            estado: corners.length === 4 ? 'Calculado dentro de celda' : 'Calculado en borde de cobertura',
            nodosUsados: corners.length,
            cobertura: { latMin, latMax, lonMin, lonMax, stepLat, stepLon, totalNodos: grilla.size },
            celda: { latSur: latS, latNorte: latN, lonOeste: lonW, lonEste: lonE },
            nodos,
        };
        return resultado;
    }

    function crearResumenTrazabilidadVelocidades(resultados, fallidos, tipoCoordenada, modeloArchivo, totalPuntos) {
        const infoModelo = modelosVelocidadInfo[modeloArchivo] || { nombre: modeloArchivo, archivo: modeloArchivo };
        const primero = resultados.find(r => r.meta && r.meta.cobertura);
        const cobertura = primero ? primero.meta.cobertura : null;
        const porMetodo = new Map();

        resultados.forEach(resultado => {
            const metodo = resultado.metodo || 'Sin método';
            if (!porMetodo.has(metodo)) {
                porMetodo.set(metodo, {
                    metodo,
                    puntos: 0,
                    nodos: 0,
                    sumaSN: 0,
                    sumaWE: 0,
                    sumaXYZ: 0,
                    estado: resultado.estado || '',
                });
            }
            const item = porMetodo.get(metodo);
            const vx = Number(String(resultado.velocityX).replace(',', '.')) || 0;
            const vy = Number(String(resultado.velocityY).replace(',', '.')) || 0;
            const vz = Number(String(resultado.velocityZ).replace(',', '.')) || 0;
            item.puntos += 1;
            item.nodos += Number(resultado.nodosUsados) || 0;
            item.sumaSN += Number(String(resultado.velocitySN).replace(',', '.')) || 0;
            item.sumaWE += Number(String(resultado.velocityWE).replace(',', '.')) || 0;
            item.sumaXYZ += Math.sqrt(vx * vx + vy * vy + vz * vz);
        });

        return {
            modelo: infoModelo.nombre,
            archivo: infoModelo.archivo,
            tipoCoordenada,
            totalPuntos,
            puntosCalculados: resultados.length,
            puntosSinResultado: fallidos.length,
            fallidos: fallidos.slice(0, 12),
            cobertura,
            metodos: Array.from(porMetodo.values()).map(item => ({
                metodo: item.metodo,
                estado: item.estado,
                puntos: item.puntos,
                nodosPromedio: item.puntos ? item.nodos / item.puntos : 0,
                velocidadSNPromedio: item.puntos ? item.sumaSN / item.puntos : 0,
                velocidadWEPromedio: item.puntos ? item.sumaWE / item.puntos : 0,
                magnitudXYZPromedio: item.puntos ? item.sumaXYZ / item.puntos : 0,
            })),
        };
    }

    class EllipsoidalCoordinate {
        constructor(latitude, longitude, ellipsoidalHeight = 0) {
            this.latitude = latitude;
            this.longitude = longitude;
            this.ellipsoidalHeight = ellipsoidalHeight;
        }
    }

    class Velocities {
        constructor() {
            this.velocitySN = 0;
            this.velocityWE = 0;
            this.velocityX = 0;
            this.velocityY = 0;
            this.velocityZ = 0;
        }

        setVelocitySN(v) { this.velocitySN = v; }
        setVelocityWE(v) { this.velocityWE = v; }
        setVelocityX(v) { this.velocityX = v; }
        setVelocityY(v) { this.velocityY = v; }
        setVelocityZ(v) { this.velocityZ = v; }
    }

    function calculateXYZ(vel, coordinate) {
        console.log("calculateXYZ() - Ajustando velocidades a XYZ");
        const sn = vel.velocitySN;
        const we = vel.velocityWE;
        const phi = coordinate.latitude * Math.PI / 180;
        const oneSecond = 1 / 3600;
        const d = calculateInverse(
            coordinate,
            new EllipsoidalCoordinate(coordinate.latitude, coordinate.longitude + oneSecond, 0)
        )[0];

        if (!Number.isFinite(d) || d === 0 || Math.abs(Math.cos(phi)) < 1e-15) {
            vel.setVelocityX(NaN);
            vel.setVelocityY(NaN);
            vel.setVelocityZ(NaN);
            return vel;
        }

        const deltaLat = sn / (3600 * d);
        const deltaLon = we / (3600 * d * Math.cos(phi));
        const p = cartesian3DConversion(new EllipsoidalCoordinate(coordinate.latitude, coordinate.longitude, 0));
        const p3 = cartesian3DConversion(new EllipsoidalCoordinate(
            coordinate.latitude + deltaLat,
            coordinate.longitude + deltaLon,
            0
        ));

        vel.setVelocityX(p3.X - p.X);
        vel.setVelocityY(p3.Y - p.Y);
        vel.setVelocityZ(p3.Z - p.Z);

        return vel;
    }

    function calculateInverse(coordinate1, coordinate2) {
        const a = 6378137.0;
        const f = 1 / 298.257223563;
        const b = a * (1 - f);

        const lat1 = coordinate1.latitude * (Math.PI / 180);
        const lon1 = coordinate1.longitude * (Math.PI / 180);
        const lat2 = coordinate2.latitude * (Math.PI / 180);
        const lon2 = coordinate2.longitude * (Math.PI / 180);

        const U1 = Math.atan((1 - f) * Math.tan(lat1));
        const U2 = Math.atan((1 - f) * Math.tan(lat2));
        const L = lon2 - lon1;
        let lambda = L;
        let iterLimit = 100;
        let sinSigma, cosSigma, sigma, sinAlpha, cos2SigmaM, cosSqAlpha;
        let lambdaP, cosLambda, sinLambda;

        do {
            sinLambda = Math.sin(lambda);
            cosLambda = Math.cos(lambda);
            sinSigma = Math.sqrt((Math.cos(U2) * sinLambda) ** 2 + (Math.cos(U1) * Math.sin(U2) - Math.sin(U1) * Math.cos(U2) * cosLambda) ** 2);
            if (sinSigma === 0) return [0, 0, 0];
            cosSigma = Math.sin(U1) * Math.sin(U2) + Math.cos(U1) * Math.cos(U2) * cosLambda;
            sigma = Math.atan2(sinSigma, cosSigma);
            sinAlpha = Math.cos(U1) * Math.cos(U2) * sinLambda / sinSigma;
            cosSqAlpha = 1 - sinAlpha ** 2;
            cos2SigmaM = cosSigma - 2 * Math.sin(U1) * Math.sin(U2) / cosSqAlpha;
            if (isNaN(cos2SigmaM)) cos2SigmaM = 0;
            const C = f / 16 * cosSqAlpha * (4 + f * (4 - 3 * cosSqAlpha));
            lambdaP = lambda;
            lambda = L + (1 - C) * f * sinAlpha * (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM ** 2)));
        } while (Math.abs(lambda - lambdaP) > 1e-12 && --iterLimit > 0);

        if (iterLimit === 0) return [NaN, 0, 0];

        const uSq = cosSqAlpha * (a ** 2 - b ** 2) / b ** 2;
        const A = 1 + uSq / 16384 * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
        const B = uSq / 1024 * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
        const deltaSigma = B * sinSigma * (cos2SigmaM + B / 4 * (cosSigma * (-1 + 2 * cos2SigmaM ** 2) - B / 6 * cos2SigmaM * (-3 + 4 * sinSigma ** 2) * (-3 + 4 * cos2SigmaM ** 2)));
        const s = b * A * (sigma - deltaSigma);

        return [s, 0, 0];
    }

    function cartesian3DConversion(coordinate) {
        const phi = coordinate.latitude * (Math.PI / 180);
        const lambda = coordinate.longitude * (Math.PI / 180);
        const h = coordinate.ellipsoidalHeight || 0.0;

        const a = 6378137.0;
        const f = 1 / 298.257223563;
        const e2 = 2 * f - f ** 2;

        const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);

        const X = (N + h) * Math.cos(phi) * Math.cos(lambda);
        const Y = (N + h) * Math.cos(phi) * Math.sin(lambda);
        const Z = ((1 - e2) * N + h) * Math.sin(phi);

        return { X, Y, Z };
    }

    // funcion para mostrar el origen de coordenadas cuando este se seleccione
    document.getElementById('tipo-coordenada').addEventListener('change', async function(){
        var opcion= document.getElementById('tipo-coordenada').value;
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
    }else if(opcion == 'gauss-kruger'){
        div_origen_gauss.hidden = false;
        div_planas.hidden = true;
        if (div_usuario) div_usuario.hidden = true;
    }else if(opcion == 'origen-usuario'){
        div_origen_gauss.hidden = true;
        div_planas.hidden = true;
        if (div_usuario) {
            div_usuario.hidden = false;
            cargarSelectOrigenesUsuario('origenes-cartesianos-usuario', 'MAGNA-SIRGAS');
        }
    }else{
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
    })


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
        console.log("convertirCoordenadas() - Tipo:", tipo);
        let lat = null, lon = null, x = null, y = null, z = null;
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
                var huso = huso_pre.substring(0, 2); 
                var hemisferio = huso_pre.charAt(huso_pre.length - 1);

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
            case 'geocentrica':
                x = parseNumeroFlexible(cells[1].textContent.trim());
                y = parseNumeroFlexible(cells[2].textContent.trim());
                z = parseNumeroFlexible(cells[3].textContent.trim());
                const ellipsoidal = geocentricToEllipsoidal(x, y, z);
                lat = ellipsoidal.latitude;
                lon = ellipsoidal.longitude;
                break;
        }
        return { lat, lon, x, y, z };
    }

    function parseAngleValue(value) {
        return parseAnguloFlexible(value);
    }

    function geocentricToEllipsoidal(x, y, z) {
        const a = 6378137.0;
        const f = 1 / 298.257223563;
        const b = a * (1 - f);
        const e2 = 2 * f - f ** 2;
        const ep2 = (a * a - b * b) / (b * b);

        const p = Math.sqrt(x * x + y * y);
        const theta = Math.atan2(z * a, p * b);
        const lon = Math.atan2(y, x);
        const lat = Math.atan2(z + ep2 * b * Math.sin(theta) ** 3, p - e2 * a * Math.cos(theta) ** 3);
        const N = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
        const h = p / Math.cos(lat) - N;

        return {
            latitude: lat * (180 / Math.PI),
            longitude: lon * (180 / Math.PI),
            height: h
        };
    }


