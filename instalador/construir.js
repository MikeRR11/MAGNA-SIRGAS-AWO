#!/usr/bin/env node
'use strict';
// Genera el instalador de Windows (.exe, NSIS) de MAGNA-SIRGAS AWO a partir
// de la carpeta ya empaquetada por tools/empaquetar.js.
//
//   node instalador/construir.js --paquete <carpeta MagnaSirgasAWO-win32-x64> [--app <repo de la app>] [--salida <carpeta>]
//
// --app sirve para leer la versión (package.json) y el icono (src/img/logo.ico).
// No toca el repo de la app ni la carpeta empaquetada: solo las lee.
// Requiere electron-builder, instalado en esta carpeta (npm install).
// La primera vez descarga los binarios de NSIS a la caché del usuario.
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h') || args.includes('--ayuda')) {
  // La ayuda es el comentario de cabecera de este archivo.
  const lineasAyuda = require('fs').readFileSync(__filename, 'utf8').split('\n').map(l => l.replace('\r', ''));
  const primera = lineasAyuda.findIndex(l => l.startsWith('//'));
  const ultima = lineasAyuda.findIndex((l, i) => i > primera && !l.startsWith('//'));
  const cabecera = lineasAyuda.slice(primera, ultima).map(l => l.replace('// ', '').replace('//', ''));
  console.log(cabecera.join('\n'));
  process.exit(0);
}
const opcion = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const PAQUETE = opcion('--paquete') && path.resolve(opcion('--paquete'));
const APP = path.resolve(opcion('--app') || path.join(__dirname, '..'));
const SALIDA = path.resolve(opcion('--salida') || path.join(__dirname, 'salida'));

if (!PAQUETE || !fs.existsSync(path.join(PAQUETE, 'MagnaSirgasAWO.exe'))) {
  console.error('Indique --paquete con la carpeta que contiene MagnaSirgasAWO.exe (la que genera tools/empaquetar.js).');
  process.exit(2);
}
const pkgApp = JSON.parse(fs.readFileSync(path.join(APP, 'package.json'), 'utf8'));
const version = opcion('--version') || pkgApp.version || '1.0.0';
// El instalador exige un icono con una imagen de 256×256 o mayor. Se usa --icono si se indica;
// si no, el primero de la app que la tenga (logo.ico hoy solo llega a 64×64).
function tamanoMaximoIco(ruta) {
  try {
    const b = fs.readFileSync(ruta);
    let max = 0;
    for (let k = 0; k < b.readUInt16LE(4); k++) max = Math.max(max, b[6 + 16 * k] || 256);
    return max;
  } catch (_) { return 0; }
}
const candidatos = [opcion('--icono') && path.resolve(opcion('--icono'))].concat(['logo.ico', 'favicon.ico'].map(n => path.join(APP, 'src', 'img', n))).filter(Boolean);
const icono = candidatos.find(c => tamanoMaximoIco(c) >= 256) || '';
console.log(icono ? `Icono: ${icono}` : 'Icono: ninguno de 256×256; se usará el de Electron por defecto');
const electronVersion = fs.existsSync(path.join(PAQUETE, 'version')) ? fs.readFileSync(path.join(PAQUETE, 'version'), 'utf8').trim().replace(/^v/, '') : undefined;

// Página de licencia del asistente: NOTICE.md (con los términos adicionales) y LICENSE.md (GPL)
// de la app, en un .txt UTF-8 con BOM: sin BOM, NSIS lo lee como ANSI y las tildes salen
// rotas («versiÃ³n»), comprobado en el asistente el 11-dic-2026. La licencia exige entregar
// sus términos con cada copia.
const LICENCIA_TXT = path.join(SALIDA, 'licencia-instalador.txt');
{
  const partes = ['NOTICE.md', 'LICENSE.md'].map(n => path.join(APP, n)).filter(f => fs.existsSync(f));
  if (partes.length < 2) { console.error('Faltan LICENSE.md o NOTICE.md en la app: el instalador debe llevar la licencia.'); process.exit(2); }
  fs.mkdirSync(SALIDA, { recursive: true });
  const texto = partes.map(f => fs.readFileSync(f, 'utf8').replace(/^﻿/, '').replace(/\r?\n/g, '\r\n')).join('\r\n\r\n' + '-'.repeat(72) + '\r\n\r\n');
  fs.writeFileSync(LICENCIA_TXT, '﻿' + texto, 'utf8');
}

const builder = require('electron-builder');

(async () => {
  console.log(`Paquete: ${PAQUETE}\nVersión: ${version} · Electron ${electronVersion || '?'}\nSalida:  ${SALIDA}\n`);
  const archivos = await builder.build({
    targets: builder.Platform.WINDOWS.createTarget('nsis', builder.Arch.x64),
    prepackaged: PAQUETE,
    projectDir: __dirname,
    publish: 'never',
    config: {
      // El mismo que fija main.js con setAppUserModelId. Propio de esta versión derivada: la
      // oficial del IGAC usa co.gov.igac.magnasirgas7. Hasta la 1.5.1 era com.igac.magnasirgas7 y en la
      // 1.5.2, io.github.mikerr11.magnasirgaspro7 (con el nombre anterior).
      appId: 'io.github.mikerr11.magnasirgasawo',
      productName: 'MagnaSirgasAWO',           // debe coincidir con el nombre del .exe empaquetado
      // Titularidad del código (avisos del IGAC de LICENSE.md, término adicional 1); versión derivada no oficial.
      copyright: 'Copyright Instituto Geográfico Agustín Codazzi (IGAC); modificaciones (C) 2026 Michael Rojas. GPL-3.0-or-later',
      electronVersion,
      extraMetadata: { name: 'magnasirgas7', version, description: pkgApp.description || 'MAGNA-SIRGAS AWO, basada en MAGNA-SIRGAS PRO 7 del IGAC (no oficial)', author: pkgApp.author || 'Instituto Geográfico Agustín Codazzi (IGAC)' },
      directories: { output: SALIDA },
      win: { target: [{ target: 'nsis', arch: ['x64'] }], icon: fs.existsSync(icono) ? icono : undefined },
      nsis: {
        oneClick: false,                          // asistente clásico, con elección de carpeta
        license: LICENCIA_TXT,                    // el usuario ve la licencia y el aviso antes de instalar
        perMachine: false,                        // por usuario: no exige permisos de administrador
        allowElevation: true,
        allowToChangeInstallationDirectory: true,
        createDesktopShortcut: true,
        createStartMenuShortcut: true,
        shortcutName: 'MAGNA-SIRGAS AWO',
        uninstallDisplayName: 'MAGNA-SIRGAS AWO ${version}',
        installerLanguages: ['es_ES'],
        language: '3082',
        deleteAppDataOnUninstall: false,          // conserva los orígenes creados por el usuario
        artifactName: 'MAGNA-SIRGAS-AWO-Instalador-${version}.${ext}',
      },
    },
  });
  console.log('\nGenerado:');
  for (const a of archivos) if (fs.existsSync(a)) console.log(`  ${a}  (${(fs.statSync(a).size / 1048576).toFixed(1)} MB)`);
})().catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
