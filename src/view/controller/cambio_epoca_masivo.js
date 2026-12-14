const { ETIQUETA_ORIGEN_SQL } = require('../db/etiqueta_origen.js');
const coord_planas_cartesianas = require("../class/coord_planas_cartesianas.js");
const coord_planas = require("../class/coord_planas.js");
const coord_curvilineas = require("../class/coord_curvilineas.js");
const coord_geocentricas = require("../class/coord_geocentricas.js");
const conexion = require('../db/conexion.js');
const { formatoNumero } = require('../class/formato.js');
// Lectura de números como la 7.0.1: punto o coma decimal, miles y notación científica.
const { parseNumeroFlexible } = require('./controller/numero_utils.js');
const parseFloat = parseNumeroFlexible;
const { resolverOrigenCartesianoMasivo, completarFilaPlanaCartesiana } = require('./controller/origen_cartesiano_masivo.js');
const {
    cargarSelectOrigenesUsuario,
    obtenerDetalleOrigenCartesiano,
    htmlDetalleOrigen,
} = require('./controller/origen_cartesiano_ui.js');
//importación de modulos matemáticos
const { planas_cartesianas_a_curvilineas, geocentricas_a_curvilineas, curvilineas_a_geocentricas, planas_a_curvilineas, curvilineas_a_planas, curvilineas_a_planas_cartesianas } = require('../controller/conversion_coordenadas.js');
const { origen_nacional, gauss_kruger, origen_UTM, origen_UTM_planas_a_curvilienas } = require('../controller/origen.js');

const DECIMALES_RESULTADO_XYZ = 6;

document.addEventListener('DOMContentLoaded', () => {

    document.getElementById('calcular').addEventListener('click', calcularCambioEpocaMasivo);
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
                headers = ['ID', 'Latitud', 'Longitud', 'Altura'];
                break;
            case 'utm':
                headers = ['ID', 'Este', 'Norte', 'Zona', 'Altura'];
                break;
            case 'geocentrica':
                headers = ['ID', 'X', 'Y', 'Z'];
                break;
            case 'plana-cartesiana':
                headers = ['ID', 'X', 'Y', 'Altura', 'Origen'];
                break;
            case 'origen-usuario':
                headers = ['ID', 'X', 'Y', 'Altura'];
                break;
            case 'gauss-kruger':
                headers = ['ID', 'Este', 'Norte', 'Zona', 'Altura'];
                break;
            case 'origen-nacional':
                headers = ['ID', 'Este', 'Norte', 'Altura'];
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
                // El encabezado define el delimitador (7.0.1): una coma en una coordenada
                // decimal no debe confundirse con una separación de columnas.
                const sep = _detectSep(lines[0]);
                const filas = lines.slice(1).map(l => _splitLine(l, sep));
                const esperadas = document.querySelectorAll('#tabla-datos thead th').length;
                if (sep === ',' && filas.some(fila => fila.length !== esperadas)) {
                    alert('El archivo usa coma como delimitador y contiene columnas ambiguas. Use punto decimal en CSV separados por coma, o use punto y coma/tabulador cuando los decimales lleven coma.');
                    return;
                }
                _setFormatLabel(ext, sep);
                poblarTabla(filas);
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
            if (tipoActual !== 'geocentrica' && tipoActual !== 'plana-cartesiana' && columnsCount === cols.length + 1) {
                cols = cols.concat(['0']);
            }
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
            if (celdas.length < 5) return;
            const actual = celdas[4].textContent.trim();
            if (!actual || actual.toUpperCase() === 'ID_ORIGEN_O_DETALLE') {
                celdas[4].textContent = origen;
            }
        });
    }

    async function calcularCambioEpocaMasivo() {
        console.log("Iniciando cálculo masivo de cambio de época...");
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

        const fechaInicio = parseFechaCalendario(document.getElementById('fecha-inicio').value);
        const fechaDestino = parseFechaCalendario(document.getElementById('fecha-destino').value);
        console.log("Fecha inicio:", fechaInicio, "Fecha destino:", fechaDestino);

        if (isNaN(fechaInicio) || isNaN(fechaDestino)) {
            alert("Verifique que las fechas sean válidas.");
            return;
        }

        const resultados = [];
        let procesados = 0;

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const cells = row.querySelectorAll('td');
            const id = cells[0].textContent.trim();
            console.log(`Procesando fila #${i + 1}, ID: ${id}`);

            const coords = await convertirCoordenadas(tipoCoordenada, cells);
            const { lat, lon } = coords;
            console.log(`Coordenadas convertidas para ID ${id}: lat=${lat}, lon=${lon}`);

            if (isNaN(lat) || isNaN(lon)) {
                console.error(`Coordenadas inválidas en la fila ${i + 1}, ID:${id}`);
                procesados++;
                if (procesados === rows.length) {
                    console.log("Todos los puntos procesados. Generando archivo CSV...");
                    generarArchivoCSV(resultados, fechaInicio, fechaDestino, tipoCoordenada);
                }
                continue;
            }

            try {
                console.log(`Llamando a realizarCambioDeEpocaPorModelos para ID ${id}`);
                const resultadoFinal = await realizarCambioDeEpocaPorModelos(fechaInicio, fechaDestino, lat, lon, coords.x0, coords.y0, coords.z0);
                console.log(`Resultado para ID ${id}:`, resultadoFinal);

                if (resultadoFinal) {
                    resultados.push({
                        id,
                        lat: formatoNumero(lat, 10),
                        lon: formatoNumero(lon, 10),
                        finalX: formatoNumero(resultadoFinal.coordX, DECIMALES_RESULTADO_XYZ),
                        finalY: formatoNumero(resultadoFinal.coordY, DECIMALES_RESULTADO_XYZ),
                        finalZ: formatoNumero(resultadoFinal.coordZ, DECIMALES_RESULTADO_XYZ),
                        tramos: resultadoFinal.tramos || [],
                    });
                } else {
                    console.warn(`No se pudo calcular el cambio de época para ID ${id}`);
                }
            } catch (error) {
                console.error(`Error en ID ${id}:`, error);
            } finally {
                procesados++;
                console.log(`Procesados: ${procesados}/${rows.length}`);
                if (procesados === rows.length) {
                    console.log("Todos los puntos procesados. Generando archivo CSV...");
                    generarArchivoCSV(resultados, fechaInicio, fechaDestino, tipoCoordenada);
                }
            }
        }
    }

    function limpiarTabla() {
        console.log("Limpiando tabla y reseteando formulario...");
        document.querySelector('#tabla-datos thead').innerHTML = '';
        document.querySelector('#tabla-datos tbody').innerHTML = '';
        document.getElementById('cargar-archivo').value = '';
        document.getElementById('tipo-coordenada').value = '';
        document.getElementById('fecha-inicio').value = '';
        document.getElementById('fecha-destino').value = '2018-01-01'; // época 2018,0 por defecto
        actualizarPanelesOrigenPlana();
    }

    function generarArchivoCSV(resultados, fechaInicio, fechaDestino, tipoCoordenada) {
        console.log("Generando archivo CSV con resultados:", resultados);
        const headers = ['ID', 'Latitud', 'Longitud', 'FinalX', 'FinalY', 'FinalZ', 'FechaDestino'];
        const filas = resultados.map(r => [
            r.id,
            r.lat,
            r.lon,
            r.finalX,
            r.finalY,
            r.finalZ,
            fechaDestino.toLocaleDateString()
        ]);

        if (typeof window.mostrarResultados === 'function') {
            window.mostrarResultados(headers, filas);
        }
        if (typeof window.mostrarTrazabilidadCambioEpoca === 'function') {
            window.mostrarTrazabilidadCambioEpoca(crearResumenTrazabilidad(resultados, fechaInicio, fechaDestino, tipoCoordenada));
        }

        if (resultados.length === 0) {
            alert('No se generaron resultados válidos. Revise fechas, coordenadas y cobertura de los modelos de velocidad.');
        }
    }

    // ======================================
    // LÓGICA DE CAMBIO DE ÉPOCA (ADAPTADA) CON LOGS
    // ======================================

    const a = 6378137.0;
    const f = 1 / 298.257223563;

    function parseFechaCalendario(valor) {
        const texto = String(valor || '').trim();
        const match = texto.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!match) return new Date(NaN);

        const anio = Number(match[1]);
        const mes = Number(match[2]);
        const dia = Number(match[3]);
        const fecha = new Date(anio, mes - 1, dia);

        if (
            fecha.getFullYear() !== anio ||
            fecha.getMonth() !== mes - 1 ||
            fecha.getDate() !== dia
        ) {
            return new Date(NaN);
        }

        return fecha;
    }

    function fechaISO(fecha) {
        if (!(fecha instanceof Date) || isNaN(fecha)) return '';
        const y = fecha.getFullYear();
        const m = String(fecha.getMonth() + 1).padStart(2, '0');
        const d = String(fecha.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function crearResumenTrazabilidad(resultados, fechaInicio, fechaDestino, tipoCoordenada) {
        const segmentos = new Map();
        const modelos = new Map();

        resultados.forEach(resultado => {
            (resultado.tramos || []).forEach(tramo => {
                modelos.set(tramo.modelo, tramo.archivo);
                const key = [tramo.modelo, tramo.archivo, tramo.desde, tramo.hasta, tramo.deltaAnios].join('|');
                if (!segmentos.has(key)) {
                    segmentos.set(key, {
                        modelo: tramo.modelo,
                        archivo: tramo.archivo,
                        desde: tramo.desde,
                        hasta: tramo.hasta,
                        deltaAnios: tramo.deltaAnios,
                        extrapolado: !!tramo.extrapolado,
                        puntos: 0,
                        sumaX: 0,
                        sumaY: 0,
                        sumaZ: 0,
                        sumaMagnitud: 0,
                        maxMagnitud: 0,
                    });
                }
                const item = segmentos.get(key);
                item.puntos += 1;
                item.sumaX += tramo.saltoX;
                item.sumaY += tramo.saltoY;
                item.sumaZ += tramo.saltoZ;
                item.sumaMagnitud += tramo.magnitudSalto;
                item.maxMagnitud = Math.max(item.maxMagnitud, tramo.magnitudSalto);
            });
        });

        const tramos = Array.from(segmentos.values()).map(item => ({
            modelo: item.modelo,
            archivo: item.archivo,
            desde: item.desde,
            hasta: item.hasta,
            deltaAnios: item.deltaAnios,
            extrapolado: item.extrapolado,
            puntos: item.puntos,
            saltoPromedioX: item.puntos ? item.sumaX / item.puntos : 0,
            saltoPromedioY: item.puntos ? item.sumaY / item.puntos : 0,
            saltoPromedioZ: item.puntos ? item.sumaZ / item.puntos : 0,
            magnitudPromedio: item.puntos ? item.sumaMagnitud / item.puntos : 0,
            magnitudMaxima: item.maxMagnitud,
        }));

        return {
            fechaInicio: fechaISO(fechaInicio),
            fechaDestino: fechaISO(fechaDestino),
            sentido: fechaInicio > fechaDestino ? 'Retroceso de época' : 'Avance de época',
            tipoCoordenada,
            puntosCalculados: resultados.length,
            modelos: Array.from(modelos.entries()).map(([nombre, archivo]) => ({ nombre, archivo })),
            tieneExtrapolacion: tramos.some(t => t.extrapolado),
            tramos,
        };
    }

    const modelosVelocidad = [
        { nombre: "VEMOS 2022", inicio: parseFechaCalendario("2017-02-01"), fin: parseFechaCalendario("2022-04-30"), archivo: "grids/Velogrid2022.txt" },
        { nombre: "VEMOS 2017", inicio: parseFechaCalendario("2014-01-01"), fin: parseFechaCalendario("2017-01-28"), archivo: "grids/Velogrid2017.txt" },
        { nombre: "VEMOS 2015", inicio: parseFechaCalendario("2010-03-14"), fin: parseFechaCalendario("2015-04-11"), archivo: "grids/Velogrid2015.txt" },
        { nombre: "VEMOS 2009", inicio: parseFechaCalendario("2000-01-02"), fin: parseFechaCalendario("2009-06-30"), archivo: "grids/Velogrid2010.txt" },
        { nombre: "VEMOS 2003", inicio: null, fin: parseFechaCalendario("1999-12-31"), archivo: "grids/Velogrid2003.txt" }
    ];

    function elipsoidalToCartesian(lat, lon, h = 0) {
        const e2 = 2 * f - f ** 2;
        const phi = (Math.PI / 180) * lat;
        const lambda = (Math.PI / 180) * lon;
        const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
        const X = (N + h) * Math.cos(phi) * Math.cos(lambda);
        const Y = (N + h) * Math.cos(phi) * Math.sin(lambda);
        const Z = ((1 - e2) * N + h) * Math.sin(phi);
        return { X, Y, Z };
    }

    function vincentyDistance(lat1, lon1, lat2, lon2) {
        const aV = 6378137.0, fV = 1 / 298.257223563, bV = aV * (1 - fV);
        const phi1 = lat1 * Math.PI / 180, phi2 = lat2 * Math.PI / 180;
        const L = (lon2 - lon1) * Math.PI / 180;
        const U1 = Math.atan((1 - fV) * Math.tan(phi1));
        const U2 = Math.atan((1 - fV) * Math.tan(phi2));
        let lambda = L, iterLimit = 100;
        let sinSigma, cosSigma, sigma, sinAlpha, cos2SigmaM, cosSqAlpha, lambdaP, cosLambda, sinLambda;
        do {
            sinLambda = Math.sin(lambda); cosLambda = Math.cos(lambda);
            sinSigma = Math.sqrt((Math.cos(U2)*sinLambda)**2 + (Math.cos(U1)*Math.sin(U2) - Math.sin(U1)*Math.cos(U2)*cosLambda)**2);
            if (sinSigma === 0) return 0;
            cosSigma = Math.sin(U1)*Math.sin(U2) + Math.cos(U1)*Math.cos(U2)*cosLambda;
            sigma = Math.atan2(sinSigma, cosSigma);
            sinAlpha = Math.cos(U1)*Math.cos(U2)*sinLambda/sinSigma;
            cosSqAlpha = 1 - sinAlpha**2;
            cos2SigmaM = cosSigma - 2*Math.sin(U1)*Math.sin(U2)/cosSqAlpha;
            if (isNaN(cos2SigmaM)) cos2SigmaM = 0;
            const C = fV/16*cosSqAlpha*(4 + fV*(4 - 3*cosSqAlpha));
            lambdaP = lambda;
            lambda = L + (1-C)*fV*sinAlpha*(sigma + C*sinSigma*(cos2SigmaM + C*cosSigma*(-1 + 2*cos2SigmaM**2)));
        } while (Math.abs(lambda - lambdaP) > 1e-12 && --iterLimit > 0);
        if (iterLimit === 0) return NaN;
        const uSq = cosSqAlpha*(aV**2 - bV**2)/(bV**2);
        const Ac = 1 + uSq/16384*(4096 + uSq*(-768 + uSq*(320 - 175*uSq)));
        const Bc = uSq/1024*(256 + uSq*(-128 + uSq*(74 - 47*uSq)));
        const dSig = Bc*sinSigma*(cos2SigmaM + Bc/4*(cosSigma*(-1 + 2*cos2SigmaM**2) - Bc/6*cos2SigmaM*(-3 + 4*sinSigma**2)*(-3 + 4*cos2SigmaM**2)));
        return bV * Ac * (sigma - dSig);
    }

    // Texto de cada grilla VEMOS leído una sola vez (antes se releía por fila
    // y por modelo). El análisis y la interpolación no cambian.
    const textosGrilla = new Map();
    async function textoGrilla(archivo) {
        if (!textosGrilla.has(archivo)) {
            const promesa = fetch(archivo).then(response => {
                if (!response.ok) {
                    console.error("No se pudo cargar el archivo de grilla:", archivo);
                    throw new Error("No se pudo cargar el archivo de grilla.");
                }
                return response.text();
            });
            promesa.catch(() => textosGrilla.delete(archivo));
            textosGrilla.set(archivo, promesa);
        }
        return textosGrilla.get(archivo);
    }

    // Grilla analizada (puntos, paso y mapa de búsqueda) por archivo.
    const grillasAnalizadas = new Map();
    function analizarGrilla(archivo, textData) {
        if (grillasAnalizadas.has(archivo)) return grillasAnalizadas.get(archivo);
        const lines = textData.trim().split('\n');
        console.log(`Archivo ${archivo} cargado con ${lines.length} líneas.`);

        // Parse grid points, skip non-numeric header lines
        const puntos = [];
        for (const line of lines) {
            const parts = line.trim().split(';');
            if (parts.length < 4) continue;
            const pLat = parseFloat(parts[0]);
            const pLon = parseFloat(parts[1]);
            const vSN  = parseFloat(parts[2]);
            const vWE  = parseFloat(parts[3]);
            if (isNaN(pLat) || isNaN(pLon) || isNaN(vSN) || isNaN(vWE)) continue;
            puntos.push([pLat, pLon, vSN, vWE]);
        }

        if (puntos.length === 0) throw new Error("No se encontraron puntos válidos en la grilla.");

        // Derive grid step
        const latsU = [...new Set(puntos.map(p => p[0]))].sort((a, b) => a - b);
        const lonsU = [...new Set(puntos.map(p => p[1]))].sort((a, b) => a - b);
        if (latsU.length < 2 || lonsU.length < 2) throw new Error("Grilla insuficiente para interpolación.");

        const stepLat = Math.round((latsU[1] - latsU[0]) * 1e6) / 1e6;
        const stepLon = Math.round((lonsU[1] - lonsU[0]) * 1e6) / 1e6;

        // Build lookup map
        const map = new Map();
        for (const [pLat, pLon, vSN, vWE] of puntos) {
            map.set(`${pLat.toFixed(6)},${pLon.toFixed(6)}`, { vSN, vWE });
        }
        const resultado = { stepLat, stepLon, map };
        grillasAnalizadas.set(archivo, resultado);
        return resultado;
    }

    async function calculateVelocitiesNSWE(lat, lon, archivo) {
        const textData = await textoGrilla(archivo);
        const { stepLat, stepLon, map } = analizarGrilla(archivo, textData);

        // Check exact match
        const keyExact = `${lat.toFixed(6)},${lon.toFixed(6)}`;
        if (map.has(keyExact)) {
            const v = map.get(keyExact);
            return { velocityNS: v.vSN, velocityWE: v.vWE };
        }

        // Find bounding cell corners
        const latS = Math.round(Math.floor(lat / stepLat) * stepLat * 1e6) / 1e6;
        const latN = Math.round((latS + stepLat) * 1e6) / 1e6;
        const lonW = Math.round(Math.floor(lon / stepLon) * stepLon * 1e6) / 1e6;
        const lonE = Math.round((lonW + stepLon) * 1e6) / 1e6;

        const pSO = map.get(`${latS.toFixed(6)},${lonW.toFixed(6)}`);
        const pSE = map.get(`${latS.toFixed(6)},${lonE.toFixed(6)}`);
        const pNO = map.get(`${latN.toFixed(6)},${lonW.toFixed(6)}`);
        const pNE = map.get(`${latN.toFixed(6)},${lonE.toFixed(6)}`);

        if (!pNO && !pNE && !pSO && !pSE) throw new Error(`Sin nodos de grilla para lat=${lat}, lon=${lon}`);

        // IDW with Vincenty distances — only available corners contribute
        const dNO = pNO ? vincentyDistance(lat, lon, latN, lonW) : null;
        const dNE = pNE ? vincentyDistance(lat, lon, latN, lonE) : null;
        const dSO = pSO ? vincentyDistance(lat, lon, latS, lonW) : null;
        const dSE = pSE ? vincentyDistance(lat, lon, latS, lonE) : null;

        let numSN = 0, numWE = 0, denom = 0;
        if (pNO && dNO && !isNaN(dNO)) { numSN += pNO.vSN/dNO; numWE += pNO.vWE/dNO; denom += 1/dNO; }
        if (pNE && dNE && !isNaN(dNE)) { numSN += pNE.vSN/dNE; numWE += pNE.vWE/dNE; denom += 1/dNE; }
        if (pSO && dSO && !isNaN(dSO)) { numSN += pSO.vSN/dSO; numWE += pSO.vWE/dSO; denom += 1/dSO; }
        if (pSE && dSE && !isNaN(dSE)) { numSN += pSE.vSN/dSE; numWE += pSE.vWE/dSE; denom += 1/dSE; }

        if (denom === 0) throw new Error(`IDW sin denominador para lat=${lat}, lon=${lon}`);
        const velocityNS = numSN / denom;
        const velocityWE = numWE / denom;
        console.log(`Velocidades IDW (4 esquinas) obtenidas: NS=${velocityNS.toFixed(6)}, WE=${velocityWE.toFixed(6)}`);
        return { velocityNS, velocityWE };
    }

    function convertVelocitiesToXYZ(velNS, velWE, lat, lon) {
        console.log(`convertVelocitiesToXYZ() - velNS:${velNS}, velWE:${velWE}, lat:${lat}, lon:${lon}`);
        const phi = (Math.PI / 180) * lat;
        const oneSecond = 1 / 3600;
        const d = vincentyDistance(lat, lon, lat, lon + oneSecond);

        if (!Number.isFinite(d) || d === 0 || Math.abs(Math.cos(phi)) < 1e-15) {
            return { velX: NaN, velY: NaN, velZ: NaN };
        }

        const sn = velNS / (3600 * d);
        const we = velWE / (3600 * d * Math.cos(phi));
        const p = elipsoidalToCartesian(lat, lon, 0);
        const p3 = elipsoidalToCartesian(lat + sn, lon + we, 0);
        const velX = p3.X - p.X;
        const velY = p3.Y - p.Y;
        const velZ = p3.Z - p.Z;
        console.log(`Velocidades en XYZ: X:${velX.toFixed(6)}, Y:${velY.toFixed(6)}, Z:${velZ.toFixed(6)}`);
        return { velX, velY, velZ };
    }

    function construirTramosModelos(fechaInicio, fechaDestino) {
        console.log("construirTramosModelos() - Fecha inicio:", fechaInicio, "Fecha destino:", fechaDestino);
        const startAbs = fechaInicio < fechaDestino ? fechaInicio : fechaDestino;
        const endAbs = fechaInicio < fechaDestino ? fechaDestino : fechaInicio;
        const minDate = new Date(-8640000000000000);
        const maxDate = new Date(8640000000000000);
        const tramos = [];
        let cursor = new Date(startAbs.getTime());
        const modelosOrdenados = modelosVelocidad
            .slice()
            .sort((a, b) => (a.inicio || minDate) - (b.inicio || minDate));
        const primerModelo = modelosOrdenados[0];
        const ultimoModelo = modelosOrdenados[modelosOrdenados.length - 1];

        while (cursor < endAbs) {
            const activos = modelosVelocidad
                .filter(modelo => {
                    const inicio = modelo.inicio || minDate;
                    const fin = modelo.fin || maxDate;
                    return inicio <= cursor && fin > cursor;
                })
                .sort((a, b) => (b.inicio || minDate) - (a.inicio || minDate));

            if (activos.length === 0) {
                const siguienteInicio = modelosVelocidad
                    .map(modelo => modelo.inicio || minDate)
                    .filter(inicio => inicio > cursor)
                    .sort((a, b) => a - b)[0];
                const finHueco = siguienteInicio && siguienteInicio < endAbs ? siguienteInicio : endAbs;
                const modeloExtrapolado = siguienteInicio ? primerModelo : ultimoModelo;
                tramos.push({
                    modelo: modeloExtrapolado,
                    desde: new Date(cursor.getTime()),
                    hasta: new Date(finHueco.getTime()),
                    extrapolado: true,
                    motivo: `Sin cobertura oficial entre ${fechaISO(cursor)} y ${fechaISO(finHueco)}.`,
                });
                cursor = new Date(finHueco.getTime());
                continue;
            }

            const modelo = activos[0];
            const finModelo = modelo.fin || maxDate;
            const siguienteInicio = modelosVelocidad
                .map(m => m.inicio || minDate)
                .filter(inicio => inicio > cursor && inicio < finModelo)
                .sort((a, b) => a - b)[0];
            const finTramo = new Date(Math.min(
                endAbs.getTime(),
                finModelo.getTime(),
                siguienteInicio ? siguienteInicio.getTime() : maxDate.getTime()
            ));

            if (!(finTramo > cursor)) {
                throw new Error(`No se pudo construir un tramo temporal válido desde ${fechaISO(cursor)}.`);
            }

            tramos.push({ modelo, desde: new Date(cursor.getTime()), hasta: finTramo, extrapolado: false, motivo: '' });
            cursor = new Date(finTramo.getTime());
        }

        console.log("Tramos de modelo construidos:", tramos.map(t => `${t.modelo.nombre}:${fechaISO(t.desde)}-${fechaISO(t.hasta)}`));
        return tramos;
    }

    function calcularCambioDeEpoca(x, y, z, velX, velY, velZ, deltaTiempo) {
        console.log(`calcularCambioDeEpoca() - x:${x}, y:${y}, z:${z}, velX:${velX}, velY:${velY}, velZ:${velZ}, deltaTiempo:${deltaTiempo}`);
        const nuevaX = x + (deltaTiempo * velX);
        const nuevaY = y + (deltaTiempo * velY);
        const nuevaZ = z + (deltaTiempo * velZ);
        console.log(`Nuevas coordenadas: X:${nuevaX.toFixed(6)}, Y:${nuevaY.toFixed(6)}, Z:${nuevaZ.toFixed(6)}`);
        return { nuevaX, nuevaY, nuevaZ };
    }

    async function realizarCambioDeEpocaPorModelos(fechaInicio, fechaDestino, lat, lon, x0, y0, z0) {
        console.log("realizarCambioDeEpocaPorModelos() - Inicio:", fechaInicio, "Destino:", fechaDestino, "lat:", lat, "lon:", lon);
        const inicial = [x0, y0, z0].every(Number.isFinite) ? { X: x0, Y: y0, Z: z0 } : elipsoidalToCartesian(lat, lon, 0);
        const { X: xInicial, Y: yInicial, Z: zInicial } = inicial;
        let coordX = xInicial, coordY = yInicial, coordZ = zInicial;
        console.log(`Posición inicial: X=${coordX.toFixed(6)}, Y=${coordY.toFixed(6)}, Z=${coordZ.toFixed(6)}`);

        const goingBackwards = fechaInicio > fechaDestino;
        const segmentos = construirTramosModelos(fechaInicio, fechaDestino);
        const segmentosProceso = goingBackwards ? segmentos.slice().reverse() : segmentos;
        const tramos = [];

        for (const segmento of segmentosProceso) {
            const modelo = segmento.modelo;
            const fechaDesde = goingBackwards ? segmento.hasta : segmento.desde;
            const fechaHasta = goingBackwards ? segmento.desde : segmento.hasta;
            const deltaTiempoMs = fechaHasta - fechaDesde;
            const deltaTiempo = deltaTiempoMs / (1000 * 60 * 60 * 24 * 365.25);
            console.log(`Procesando ${modelo.nombre}: ${fechaISO(fechaDesde)} -> ${fechaISO(fechaHasta)}, deltaTiempo=${deltaTiempo.toFixed(4)}`);

            const velocities = await calculateVelocitiesNSWE(lat, lon, modelo.archivo);
            const { velX, velY, velZ } = convertVelocitiesToXYZ(velocities.velocityNS, velocities.velocityWE, lat, lon);
            const coordAntes = { x: coordX, y: coordY, z: coordZ };
            const nuevaPosicion = calcularCambioDeEpoca(coordX, coordY, coordZ, velX, velY, velZ, deltaTiempo);
            coordX = nuevaPosicion.nuevaX;
            coordY = nuevaPosicion.nuevaY;
            coordZ = nuevaPosicion.nuevaZ;
            const saltoX = coordX - coordAntes.x;
            const saltoY = coordY - coordAntes.y;
            const saltoZ = coordZ - coordAntes.z;
            tramos.push({
                modelo: modelo.nombre,
                archivo: modelo.archivo,
                desde: fechaISO(fechaDesde),
                hasta: fechaISO(fechaHasta),
                deltaAnios: deltaTiempo,
                extrapolado: !!segmento.extrapolado,
                motivo: segmento.motivo || '',
                velocidadNS: velocities.velocityNS,
                velocidadWE: velocities.velocityWE,
                velX,
                velY,
                velZ,
                saltoX,
                saltoY,
                saltoZ,
                magnitudSalto: Math.sqrt(saltoX ** 2 + saltoY ** 2 + saltoZ ** 2),
            });
        }

        console.log(`Posición final: X=${coordX.toFixed(6)}, Y=${coordY.toFixed(6)}, Z=${coordZ.toFixed(6)}`);
        return { coordX, coordY, coordZ, tramos };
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
        function numCell(index, defecto = 0) {
            const cell = cells[index];
            const text = cell && cell.textContent != null ? cell.textContent : '';
            const num = parseFloat(String(text).trim().replace(',', '.'));
            return Number.isFinite(num) ? num : defecto;
        }
        function salidaDesdeElipsoidal(latitud, longitud, altura) {
            const cart = elipsoidalToCartesian(latitud, longitud, altura || 0);
            return { lat: latitud, lon: longitud, h: altura || 0, x0: cart.X, y0: cart.Y, z0: cart.Z };
        }

        let lat = null, lon = null, h = 0, x = null, y = null, z = null;
        switch (tipo) {
            case 'elipsoidal':
            case 'elipsoidales-grados':
                lat = parseAngleValue(cells[1].textContent.trim());
                lon = parseAngleValue(cells[2].textContent.trim());
                h = numCell(3, 0);
                break;
            case 'utm':
                var nutm = numCell(2);
                var eutm = numCell(1);
                var huso_pre = cells[3].textContent.trim();
                var huso = huso_pre.substring(0, 2); 
                var hemisferio = huso_pre.charAt(huso_pre.length - 1);
                h = numCell(4, 0);

                var c_utm = new coord_planas(nutm, eutm, h)
                var origen_utm = await origen_UTM_planas_a_curvilienas(huso, hemisferio);

                let cutm = await planas_a_curvilineas(c_utm, origen_utm, 'MAGNA-SIRGAS');
                var cc = new coord_curvilineas(cutm.phi, cutm.lambda, cutm.h);

                lat = cc.phi;
                lon = cc.lambda;
                h = Number.isFinite(cc.h) ? cc.h : h;
                break;
            case 'gauss-kruger':
                var ngk = numCell(2);
                var egk = numCell(1);
                var origen_gauss_partida = document.getElementById('origen-gauss').value;
                h = numCell(4, 0);
                var c_gk = new coord_planas(ngk, egk, h);

                var o = await gauss_kruger(origen_gauss_partida, 'MAGNA-SIRGAS');

                let cgk = await planas_a_curvilineas(c_gk, o, 'MAGNA-SIRGAS');
                var cc = new coord_curvilineas(cgk.phi, cgk.lambda, cgk.h);

                lat = cc.phi;
                lon = cc.lambda;
                h = Number.isFinite(cc.h) ? cc.h : h;

                break;

            case 'origen-nacional':
                var norte_on = numCell(2);
                var este_on = numCell(1);
                h = numCell(3, 0);
                var cp_on = new coord_planas(norte_on, este_on, h);
                let on = await origen_nacional('MAGNA-SIRGAS');
                var ccr = await planas_a_curvilineas(cp_on, on, 'MAGNA-SIRGAS');
                var cc = new coord_curvilineas(ccr.phi, ccr.lambda, ccr.h);


                lat = cc.phi;
                lon = cc.lambda;
                h = Number.isFinite(cc.h) ? cc.h : h;


                break;
            case 'plana-cartesiana':
                var npc = numCell(2);
                var epc = numCell(1);
                h = cells.length >= 5 ? numCell(3, 0) : 0;
                var indiceOrigen = cells.length >= 5 ? 4 : 3;

                var origen_cartesiano = await resolverOrigenCartesianoMasivo(cells, indiceOrigen);
                var c_p = new coord_planas(npc, epc, h);
                let c_cc_m = await planas_cartesianas_a_curvilineas(c_p, origen_cartesiano);

                var cc = new coord_curvilineas(c_cc_m.phi, c_cc_m.lambda, c_cc_m.h);

                lat = cc.phi;
                lon = cc.lambda;
                h = Number.isFinite(cc.h) ? cc.h : h;
                console.log('coordenadas planas', lat, lon)


                break;
            case 'origen-usuario':
                var npc_usuario = numCell(2);
                var epc_usuario = numCell(1);
                h = numCell(3, 0);
                var origen_usuario = document.getElementById('origenes-cartesianos-usuario').value;
                if (!origen_usuario || origen_usuario === 'defecto') {
                    throw new Error('Debe seleccionar un origen creado por el usuario.');
                }
                var c_p_usuario = new coord_planas(npc_usuario, epc_usuario, h);
                let c_cc_usuario = await planas_cartesianas_a_curvilineas(c_p_usuario, origen_usuario);
                var cc_usuario = new coord_curvilineas(c_cc_usuario.phi, c_cc_usuario.lambda, c_cc_usuario.h);
                lat = cc_usuario.phi;
                lon = cc_usuario.lambda;
                h = Number.isFinite(cc_usuario.h) ? cc_usuario.h : h;
                break;
            case 'geocentrica':
                x = numCell(1, NaN);
                y = numCell(2, NaN);
                z = numCell(3, NaN);
                const ellipsoidal = geocentricToEllipsoidal(x, y, z);
                lat = ellipsoidal.latitude;
                lon = ellipsoidal.longitude;
                h = ellipsoidal.height;
                return { lat, lon, h, x0: x, y0: y, z0: z };
        }
        return salidaDesdeElipsoidal(lat, lon, h);
    }

    function parseAngleValue(value) {
        const text = String(value || '').trim();
        const decimal = parseFloat(text.replace(',', '.'));
        if (!/[°'"]|[NSEW]/i.test(text)) return decimal;

        const hemi = (text.match(/[NSEW]/i) || [''])[0].toUpperCase();
        const nums = text.match(/-?\d+(?:[.,]\d+)?/g);
        if (!nums || nums.length === 0) return NaN;

        const deg = Math.abs(parseFloat(nums[0].replace(',', '.')));
        const min = nums[1] ? parseFloat(nums[1].replace(',', '.')) : 0;
        const sec = nums[2] ? parseFloat(nums[2].replace(',', '.')) : 0;
        let result = deg + min / 60 + sec / 3600;
        if (text.trim().startsWith('-') || hemi === 'S' || hemi === 'W') result *= -1;
        return result;
    }

    function geocentricToEllipsoidal(x, y, z) {
        console.log("geocentricToEllipsoidal() - X:", x, "Y:", y, "Z:", z);
        const e2 = 2 * f - f ** 2;
        const b = a * (1 - f);
        const ep2 = (a * a - b * b) / (b * b);
        const p = Math.sqrt(x * x + y * y);
        const theta = Math.atan2(z * a, p * b);
        const lon = Math.atan2(y, x);
        const lat = Math.atan2(z + ep2 * b * Math.sin(theta) ** 3, p - e2 * a * Math.cos(theta) ** 3);
        const N = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
        const h = p / Math.cos(lat) - N;

        const latDeg = lat * (180 / Math.PI);
        const lonDeg = lon * (180 / Math.PI);
        console.log(`Convertido a elipsoidales: Lat:${latDeg.toFixed(6)}, Lon:${lonDeg.toFixed(6)}, h:${h.toFixed(3)}`);
        return {
            latitude: latDeg,
            longitude: lonDeg,
            height: h
        };
    }

});
