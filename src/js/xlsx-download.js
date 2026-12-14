(function () {
  var PLANTILLAS_COORDENADAS = {
    'elipsoidal': {
      nombre: 'elipsoidal',
      rows: [['ID','Latitud','Longitud'],['PT001','4.598056','-74.075833'],['PT002','3.420833','-76.520000'],['PT003','6.244167','-75.574167']]
    },
    'elipsoidales-grados': {
      nombre: 'elipsoidales-grados',
      rows: [['ID','Latitud','Longitud'],['PT001','4°35\'53.00"N','74°04\'33.00"W'],['PT002','3°25\'15.00"N','76°31\'12.00"W'],['PT003','6°14\'39.00"N','75°34\'27.00"W']]
    },
    'utm': {
      nombre: 'utm',
      rows: [['ID','Este','Norte','Zona'],['PT001','973721.234','508649.456','18N'],['PT002','1018234.567','378456.789','18N'],['PT003','835678.901','689234.123','18N']]
    },
    'geocentrica': {
      nombre: 'geocentrica',
      rows: [['ID','X','Y','Z'],['PT001','1752050.123','-6234783.456','495423.789'],['PT002','1694567.890','-6256789.012','378901.234'],['PT003','1823456.789','-6198765.012','667890.123']]
    },
    'plana-cartesiana': {
      nombre: 'plana-cartesiana',
      rows: [['ID','X','Y','Origen'],['PT001','1023456.789','987654.321',''],['PT002','876543.210','1103456.789',''],['PT003','1198765.432','864321.098','']]
    },
    'gauss-kruger': {
      nombre: 'gauss-kruger',
      rows: [['ID','Este','Norte','Zona'],['PT001','1034567.890','1012345.678','Central'],['PT002','987654.321','1089765.432','Central'],['PT003','1078901.234','934567.890','Central']]
    },
    'origen-nacional': {
      nombre: 'origen-nacional',
      rows: [['ID','Este','Norte'],['PT001','5123456.789','2345678.901'],['PT002','4987654.321','2456789.012'],['PT003','5234567.890','2098765.432']]
    },
    'itrf': {
      nombre: 'itrf',
      rows: [['ID','X','Y','Z'],['PT001','1752050.1234','-6234783.4567','495423.7890'],['PT002','1694567.8901','-6256789.0123','378901.2340'],['PT003','1823456.7890','-6198765.0123','667890.1230']]
    }
  };

  var MAPA_CONVERSION = {
    'Geocentrica': 'geocentrica',
    'ElipsoidalSexagesimal': 'elipsoidales-grados',
    'ElipsoidalDecimal': 'elipsoidal',
    'PlanaCartesiana': 'plana-cartesiana',
    'UTM': 'utm',
    'GaussKruger': 'gauss-kruger',
    'OrigenNacional': 'origen-nacional'
  };

  function getXLSX() {
    if (typeof window !== 'undefined' && window.XLSX) return window.XLSX;
    if (typeof require === 'function') {
      try {
        window.XLSX = require('xlsx');
        return window.XLSX;
      } catch (e) {}
    }
    return null;
  }

  function notify(message, type) {
    if (typeof window !== 'undefined' && typeof window.msNotify === 'function') {
      window.msNotify(message, type);
      return;
    }
    if (typeof alert === 'function') alert(message);
  }

  async function descargarConIpc(rows, filename, sheetName) {
    if (typeof require !== 'function') return false;
    try {
      var electron = require('electron');
      if (!electron.ipcRenderer || !electron.ipcRenderer.invoke) return false;
      var res = await electron.ipcRenderer.invoke('guardar-xlsx', {
        rows: rows,
        filename: filename,
        sheetName: sheetName || 'Hoja1',
        autoSave: /^resultados/i.test(filename || '')
      });
      if (res && res.ok) {
        notify('Archivo XLSX guardado:\n' + res.path, 'success');
        return true;
      }
      if (res && res.canceled) return 'cancelado';
      if (res && res.error) console.error('No se pudo guardar XLSX por IPC:', res.error);
    } catch (e) {
      console.error('No se pudo guardar XLSX por IPC:', e);
    }
    return false;
  }

  function descargarConNode(XLSX, wb, filename) {
    if (typeof require !== 'function') return false;
    try {
      var fs = require('fs');
      var path = require('path');
      var os = require('os');
      var downloadsDir = path.join(os.homedir(), 'Downloads');
      if (!fs.existsSync(downloadsDir)) downloadsDir = os.homedir();

      var parsed = path.parse(filename);
      var target = path.join(downloadsDir, filename);
      var i = 1;
      while (fs.existsSync(target)) {
        target = path.join(downloadsDir, parsed.name + '_' + i + parsed.ext);
        i += 1;
      }

      var buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
      fs.writeFileSync(target, buffer);

      notify('Archivo XLSX guardado en Descargas:\n' + path.basename(target), 'success');

      try {
        var electron = require('electron');
        if (electron.shell && electron.shell.showItemInFolder) {
          electron.shell.showItemInFolder(target);
        }
      } catch (e) {}

      return true;
    } catch (e) {
      console.error('No se pudo guardar XLSX con Node/Electron:', e);
      return false;
    }
  }

  function descargarConBlob(XLSX, wb, filename) {
    var data = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    var blob = new Blob([data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    return true;
  }

  // Resultados con coma decimal ("1584218,035896", "-74,0758") se guardan como
  // números en el XLSX, no como texto. Se excluyen códigos con ceros a la
  // izquierda ("007") y valores con punto (plantillas de ejemplo).
  function celdaNumerica(valor) {
    if (typeof valor !== 'string') return valor;
    var s = window.limpiarTextoCopia ? window.limpiarTextoCopia(valor, ',') : valor.trim();
    if (!/^-?(0|[1-9]\d*)[,.]\d+$/.test(s)) return valor;
    var n = Number(s.replace(',', '.'));
    return Number.isFinite(n) ? n : valor;
  }

  window.descargarXlsx = async function (rows, filename, sheetName) {
    var XLSX = getXLSX();
    if (!XLSX) {
      notify('Librería XLSX no disponible.', 'error');
      return false;
    }
    if (!rows || !rows.length) return false;
    if (/^resultados/i.test(filename || '')) {
      rows = rows.map(function (fila, i) { return i === 0 ? fila : fila.map(celdaNumerica); });
    }

    var ipcResult = await descargarConIpc(rows, filename, sheetName);
    if (ipcResult !== false) return ipcResult === true;

    var wb = XLSX.utils.book_new();
    var ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, sheetName || 'Hoja1');

    if (descargarConNode(XLSX, wb, filename)) return true;
    return descargarConBlob(XLSX, wb, filename);
  };

  async function filasPlanaCartesiana(rows) {
    if (typeof require !== 'function') return rows;
    try {
      var helper = require('../view/controller/plantilla_cartesiana.js');
      if (helper && helper.filasPlantillaPlanaCartesiana) {
        return await helper.filasPlantillaPlanaCartesiana(rows);
      }
    } catch (e) {
      console.error('No se pudo generar plantilla cartesiana dinámica:', e);
    }
    return rows;
  }

  async function plantillaDesdePantalla() {
    var key = 'elipsoidal';
    var tipoSelect = document.getElementById('tipo-coordenada');
    if (tipoSelect && tipoSelect.value) key = tipoSelect.value;

    var conversionOrigen = document.querySelector('input[name="sistemaCoordOrigen"]:checked');
    if (conversionOrigen && MAPA_CONVERSION[conversionOrigen.value]) {
      key = MAPA_CONVERSION[conversionOrigen.value];
    }

    if (/ITRF\.ejs|itrf/i.test(window.location.pathname)) key = 'itrf';

    var plantilla = PLANTILLAS_COORDENADAS[key] || PLANTILLAS_COORDENADAS.elipsoidal;
    if (key === 'plana-cartesiana') {
      return {
        nombre: plantilla.nombre,
        rows: await filasPlanaCartesiana(plantilla.rows)
      };
    }
    return plantilla;
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('click', async function (event) {
      var btn = event.target && event.target.closest ? event.target.closest('#dl-xlsx') : null;
      if (!btn) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      var plantilla = await plantillaDesdePantalla();
      window.descargarXlsx(plantilla.rows, 'plantilla_' + plantilla.nombre + '.xlsx', 'Plantilla');
    }, true);
  }
})();
