const { formatoNumero } = require('../class/formato.js');
const { parseNumeroFlexible } = require('./controller/numero_utils.js');

document.addEventListener('DOMContentLoaded', function () {
    var fileInput   = document.getElementById('cargar-archivo');
    var calcularBtn = document.getElementById('calcular');
    var limpiarBtn  = document.getElementById('limpiar');

    if (fileInput)   fileInput.addEventListener('change', handleFileSelect);
    if (calcularBtn) calcularBtn.addEventListener('click', processFile);
    if (limpiarBtn)  limpiarBtn.addEventListener('click', limpiar);
    vincularFechaEpoca();
});

// Fecha de las coordenadas → época GNSS decimal, como la 7.0.1 (365 o 366 días; 6 decimales).
function actualizarEpocaDesdeFecha() {
    var fecha = document.getElementById('itrfFecha'), epoca = document.getElementById('itrfEpoca');
    if (!fecha || !epoca) return;
    var t = window.ITRF_TRANSFORMATIONS.fechaAEpoca(fecha.value);
    if (Number.isFinite(t)) epoca.value = t.toFixed(6);
}
function vincularFechaEpoca() {
    var fecha = document.getElementById('itrfFecha');
    if (!fecha) return;
    fecha.addEventListener('change', actualizarEpocaDesdeFecha);
    fecha.addEventListener('input', actualizarEpocaDesdeFecha);
    actualizarEpocaDesdeFecha();
}

var sourceData     = [];
var transformedData = [];

function handleFileSelect(event) {
    var file = event.target.files[0];
    if (!file) return;

    var det   = document.getElementById('archivo-detalles');
    var nomEl = document.getElementById('nombre-archivo');
    var tamEl = document.getElementById('tamaño-archivo');
    var fmtEl = document.getElementById('formato-detectado');
    if (det)   det.style.display = 'block';
    if (nomEl) nomEl.textContent = file.name;
    if (tamEl) tamEl.textContent = (file.size / 1024).toFixed(2) + ' KB';

    var ext   = file.name.split('.').pop().toLowerCase();
    var SEP_N = { '\t': 'tabulador', ';': 'punto y coma', ',': 'coma' };

    if (ext === 'xlsx' || ext === 'xls') {
        if (typeof XLSX === 'undefined') { alert('Librería Excel no disponible. Use CSV o TXT.'); return; }
        var r = new FileReader();
        r.onload = function (e) {
            try {
                var wb   = XLSX.read(e.target.result, { type: 'array' });
                var ws   = wb.Sheets[wb.SheetNames[0]];
                var rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' })
                               .slice(1)
                               .map(function (row) { return row.map(function (c) { return String(c).trim(); }); });
                if (delim === ',' && rows.some(function (row) { return row.length !== 4; })) {
                alert('CSV ambiguo: use punto decimal con columnas separadas por coma, o punto y coma/tabulador para valores con coma decimal.');
                return;
            }
            sourceData = rows;
                if (fmtEl) fmtEl.textContent = 'Excel (.' + ext + ')';
                llenarTablaDatos(rows);
            } catch (err) { alert('No se pudo leer el archivo Excel.'); }
        };
        r.readAsArrayBuffer(file);
    } else {
        var reader = new FileReader();
        reader.onload = function (e) {
            var lines = e.target.result
                .split('\n')
                .map(function (l) { return l.replace(/\r/g, '').trim(); })
                .filter(function (l) { return l !== ''; });
            if (lines.length < 2) return;
            // El encabezado evita tomar una coma decimal de los datos como delimitador (7.0.1).
            var delim   = detectDelimiter([lines[0]]);
            var sepName = delim ? (SEP_N[delim] || 'espacios') : 'espacios';
            if (fmtEl) fmtEl.textContent = ext.toUpperCase() + ' — sep: ' + sepName;
            var rows = lines.slice(1).map(function (l) {
                return splitDelimitedLine(l, delim).map(function (c) { return c.trim(); });
            });
            sourceData = rows;
            llenarTablaDatos(rows);
        };
        reader.readAsText(file, 'UTF-8');
    }
}

function llenarTablaDatos(rows) {
    var tabla = document.getElementById('tabla-datos');
    var vacia = document.getElementById('tabla-vacia');
    if (!tabla) return;
    var headers = ['ID', 'X', 'Y', 'Z'];
    tabla.querySelector('thead').innerHTML = '<tr>' + headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>';
    var tbody = tabla.querySelector('tbody');
    tbody.innerHTML = '';
    var ok = 0;
    rows.forEach(function (row) {
        if (row.length >= 4) {
            var tr = document.createElement('tr');
            row.slice(0, 4).forEach(function (c) {
                var td = document.createElement('td'); td.textContent = c; tr.appendChild(td);
            });
            tbody.appendChild(tr);
            ok++;
        }
    });
    tabla.style.display = ok > 0 ? '' : 'none';
    if (vacia) vacia.style.display = ok > 0 ? 'none' : '';
}

function processFile() {
    if (!sourceData.length) { alert('Por favor, cargue un archivo primero.'); return; }

    var sEl = document.getElementById('itrfStart');
    var eEl = document.getElementById('itrfEnd');
    var itrfStart = sEl ? sEl.value : '';
    var itrfEnd   = eEl ? eEl.value : '';

    if (!itrfStart) { alert('Seleccione el ITRF de partida.'); return; }
    if (!itrfEnd)   { alert('Seleccione el ITRF de destino.'); return; }
    if (itrfStart === itrfEnd) { alert('El ITRF de partida y de destino no pueden ser iguales.'); return; }

    var epEl = document.getElementById('itrfEpoca');
    var epoca = epEl ? parseNumeroFlexible(epEl.value) : window.ITRF_TRANSFORMATIONS.EPOCA_REFERENCIA;
    if (!(epoca >= 1980 && epoca <= 2100)) {
        if (window.msErrorCampo && epEl) { window.msErrorCampo(epEl, 'Época en años decimales, por ejemplo 2015.0 (entre 1980 y 2100).'); epEl.focus(); }
        alert('Revise la época de las coordenadas.');
        return;
    }
    var transformFn = getTransformationFunction(itrfStart, itrfEnd, epoca);
    if (!transformFn) {
        alert('No existe transformación disponible para el par ' + itrfStart + ' → ' + itrfEnd + '.');
        return;
    }

    transformedData = sourceData.map(function (row, i) {
        var id = row[0];
        var x  = parseNumber(row[1]);
        var y  = parseNumber(row[2]);
        var z  = parseNumber(row[3]);
        if ([x, y, z].some(isNaN)) return [id || ('Fila ' + (i + 1)), 'ERROR', 'ERROR', 'ERROR'];
        var res = transformFn(x, y, z);
        return [id, formatoNumero(res[0], 4), formatoNumero(res[1], 4), formatoNumero(res[2], 4)];
    });

    if (typeof window.mostrarResultados === 'function') {
        window.mostrarResultados(
            ['ID', 'X (' + itrfEnd + ')', 'Y (' + itrfEnd + ')', 'Z (' + itrfEnd + ')'],
            transformedData
        );
    }
}

function limpiar() {
    sourceData      = [];
    transformedData = [];

    var fi = document.getElementById('cargar-archivo');
    if (fi) fi.value = '';

    var det = document.getElementById('archivo-detalles');
    if (det) det.style.display = 'none';

    var tD = document.getElementById('tabla-datos');
    var vD = document.getElementById('tabla-vacia');
    if (tD) { tD.querySelector('thead').innerHTML = ''; tD.querySelector('tbody').innerHTML = ''; tD.style.display = 'none'; }
    if (vD) vD.style.display = '';

    var tR  = document.getElementById('tabla-resultados');
    var vR  = document.getElementById('resultados-vacio');
    var rBt = document.getElementById('res-btns');
    if (tR)  { tR.querySelector('thead').innerHTML = ''; tR.querySelector('tbody').innerHTML = ''; tR.style.display = 'none'; }
    if (vR)  vR.style.display  = '';
    if (rBt) rBt.style.display = 'none';

    var sEl = document.getElementById('itrfStart'); if (sEl) sEl.value = '';
    var eEl = document.getElementById('itrfEnd');   if (eEl) eEl.value = '';
}

// --- helpers ---

// Lectura de números como la 7.0.1 (numero_utils.js): punto o coma decimal, miles y notación científica.
function parseNumber(value) { return parseNumeroFlexible(value); }

function detectDelimiter(lines) {
    var sample = lines.slice(0, Math.min(lines.length, 5)).join('\n');
    var candidates = [';', '\t', ','];
    var best = null, bestCount = 0;
    candidates.forEach(function (c) {
        var cnt = (sample.match(new RegExp(c === '\t' ? '\\t' : escapeRegExp(c), 'g')) || []).length;
        if (cnt > bestCount) { best = c; bestCount = cnt; }
    });
    return bestCount > 0 ? best : null;
}

function escapeRegExp(v) { return v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function splitDelimitedLine(line, delimiter) {
    if (!delimiter) return line.split(/\s+/);
    var cells = [], current = '', quoted = false;
    for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (ch === '"') {
            if (quoted && line[i + 1] === '"') { current += '"'; i++; }
            else { quoted = !quoted; }
        } else if (ch === delimiter && !quoted) {
            cells.push(current); current = '';
        } else { current += ch; }
    }
    cells.push(current);
    return cells;
}

function getTransformationFunction(itrfStart, itrfEnd, epoca) {
    if (!window.ITRF_TRANSFORMATIONS) return null;
    return window.ITRF_TRANSFORMATIONS.getTransformationFunction(itrfStart, itrfEnd, epoca);
}
