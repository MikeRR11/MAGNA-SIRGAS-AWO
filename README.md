<p align="center">
  <img src="src/img/logo_magna_pro7.png" width="112" alt="Ícono de MAGNA-SIRGAS AWO">
</p>

<h1 align="center">MAGNA-SIRGAS AWO</h1>

<p align="center">
  <b>Advanced Workbench for Operations</b><br>
  Herramientas geodésicas de escritorio para Colombia: conversión y transformación de coordenadas,
  ondulación geoidal, nivelación GNSS, velocidades, cambio de época e ITRF.
</p>

<p align="center">
  <a href="https://github.com/MikeRR11/magna-sirgas-awo/releases/latest"><img alt="Versión" src="https://img.shields.io/github/v/release/MikeRR11/magna-sirgas-awo?label=versi%C3%B3n&color=0ea5e9"></a>
  <a href="https://github.com/MikeRR11/magna-sirgas-awo/releases"><img alt="Descargas" src="https://img.shields.io/github/downloads/MikeRR11/magna-sirgas-awo/total?label=descargas&color=0ea5e9"></a>
  <img alt="Windows 10/11 de 64 bits" src="https://img.shields.io/badge/Windows-10%20%7C%2011%20(x64)-334155">
  <a href="LICENSE.md"><img alt="Licencia GPL-3.0 o posterior" src="https://img.shields.io/badge/licencia-GPL--3.0--or--later-334155"></a>
</p>

<p align="center">
  <a href="https://github.com/MikeRR11/magna-sirgas-awo/releases/latest/download/MAGNA-SIRGAS-AWO-Windows-x64.exe"><img alt="Descargar para Windows" src="https://img.shields.io/badge/Descargar_para_Windows-instalador_.exe-0284c7?style=for-the-badge"></a>
</p>

<p align="center"><sub>Gratis y de código abierto · Windows 10/11 de 64 bits · 136 MB ·
<a href="https://github.com/MikeRR11/magna-sirgas-awo/releases">todas las versiones</a> · <a href="#instalación">cómo instalar</a></sub></p>

<p align="center">
  <img src="docs/capturas/02-conversion.png" width="900" alt="Conversión de un punto en Bogotá: resultados en geográficas, alturas, Origen Nacional, Gauss-Krüger y UTM">
</p>

> [!IMPORTANT]
> **Esta no es la versión oficial del IGAC.** El IGAC no la distribuye, no la respalda ni le
> da soporte. La versión oficial está en
> [redgeodesica.igac.gov.co/magna-sirgas.html](https://redgeodesica.igac.gov.co/magna-sirgas.html).
>
> Es **software libre** bajo la [GNU GPL v3 o posterior](LICENSE.md), con los términos
> adicionales del IGAC (sección 7).

## Por qué usarla

- **Resultados en todos los sistemas a la vez.** Un punto de partida y obtienes geográficas
  (decimales y sexagesimales), Origen Nacional, Gauss-Krüger, UTM, geocéntricas y alturas, sin
  cambiar de pestaña.
- **Hecha para trabajar con Excel.** Copiar y pegar con el separador decimal que use tu Excel,
  filas listas para la planilla y exportación XLSX/CSV con números de verdad.
- **Cálculos verificados.** Coinciden con la 7.0.1 oficial (216 de 216 valores en pantalla) salvo
  cuatro correcciones documentadas, y cada versión pasa una red de miles de comprobaciones contra
  la literatura geodésica ([`tests/`](tests/README.md)).
- **Modelos vigentes.** QGeoidCOL2023 (Res. IGAC 0515 de 2026) por defecto y GEOCOL2004;
  velocidades VEMOS 2003–2022; ITRF1988 a ITRF2020 con 14 parámetros.
- **Por punto o por archivo.** Cada herramienta acepta un punto en pantalla o una planilla con
  miles de puntos.
- **Libre.** Úsala para cualquier fin, también trabajo profesional; el código está aquí.

## Capturas

| Inicio | Conversión, tema claro |
|---|---|
| <img src="docs/capturas/01-inicio.png" alt="Pantalla de inicio con los módulos"> | <img src="docs/capturas/03-conversion-claro.png" alt="Conversión con el tema claro"> |
| **Ondulación geoidal** | **Transformación ITRF** |
| <img src="docs/capturas/04-ondulacion.png" alt="Cálculo de ondulación geoidal con QGeoidCOL2023"> | <img src="docs/capturas/05-itrf.png" alt="Transformación ITRF con mapa de Colombia"> |

## Instalación

1. **Descarga** [`MAGNA-SIRGAS-AWO-Windows-x64.exe`](https://github.com/MikeRR11/magna-sirgas-awo/releases/latest/download/MAGNA-SIRGAS-AWO-Windows-x64.exe) (136 MB) desde la
   [última versión](https://github.com/MikeRR11/magna-sirgas-awo/releases/latest).
2. **Ábrelo.** El instalador no está firmado, así que Windows SmartScreen puede mostrar «Windows
   protegió su PC»: elige **Más información → Ejecutar de todas formas**.
3. **Sigue el asistente.** Muestra la licencia, deja elegir la carpeta y crea accesos directos en
   el escritorio y el menú Inicio. No pide permisos de administrador.

Para comprobar que el archivo es el publicado, compara su huella con la de `SHA256SUMS.txt` de la
misma versión:

```powershell
Get-FileHash .\MAGNA-SIRGAS-AWO-Windows-x64.exe -Algorithm SHA256
```

- Si tienes la 1.5.x («MAGNA-SIRGAS PRO 7 — versión depurada no oficial»), desinstálala antes:
  Windows la trata como otro programa.
- Puede convivir con la versión oficial del IGAC.
- Se desinstala desde **Configuración → Aplicaciones → MAGNA-SIRGAS AWO**. Los orígenes
  cartesianos que hayas creado se conservan.

## Origen

MAGNA-SIRGAS AWO parte del código del instalador de MAGNA-SIRGAS PRO 7 publicado por el IGAC
(`Magna Sirgas 7-1.0.0-x64`, septiembre de 2026) e integra la 7.0.1 oficial. Versión vigente:
**1.6.0**. El historial público empieza en la 1.6.0; los cambios anteriores están en
[`CHANGELOG.md`](CHANGELOG.md) y las cuatro correcciones de cálculo frente a la oficial, en
[`tests/HALLAZGOS.md`](tests/HALLAZGOS.md).

## Contenido

- [Instalación](#instalación)

- [Funciones](#funciones)
- [Requisitos](#requisitos)
- [Inicio rápido](#inicio-rápido)
- [Uso con Excel: copiar, pegar y exportar](#uso-con-excel-copiar-pegar-y-exportar)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Pruebas](#pruebas)
- [Linux](#linux)
- [Empaquetado e instalador](#empaquetado-e-instalador)
- [Convenciones para contribuir](#convenciones-para-contribuir)
- [Más documentación](#más-documentación)
- [Licencia y avisos](#licencia-y-avisos)

## Funciones

Cada herramienta tiene versión por **punto** (campos en pantalla) y por **archivo**
(carga masiva con planilla y descarga de resultados en XLSX/CSV).

| Menú | Qué hace |
|---|---|
| Conversión y transformación | Convierte entre coordenadas curvilíneas, geocéntricas y planas (Origen Nacional, Gauss-Krüger, UTM y cartesianas) y transforma entre datums Bogotá ↔ MAGNA-SIRGAS con las 8 regiones del IGAC (exactitud del orden del metro; la pantalla dice la región usada) |
| Ondulación geoidal | Ondulación con los modelos GEOCOL2004 y QGeoidCOL2023 |
| Nivelación GNSS | Altura nivelada a partir de GNSS, por punto o por perfil |
| Cálculos elipsoidales | Problema directo e inverso sobre el elipsoide |
| Velocidades | Velocidades de estaciones con los modelos VEMOS de SIRGAS (2003, 2009, 2015, 2017 y 2022) |
| Cambio de época | Lleva coordenadas de una época a otra. En Punto, la partida puede ser curvilínea (decimal o sexagesimal), geocéntrica, Origen Nacional, UTM, Gauss-Krüger o plana cartesiana, y el resultado sale en todos los sistemas a la vez. Modelo de velocidades automático (encadena los VEMOS según las fechas) o elegido, como en la 5.1 |
| Transformación ITRF | Transformaciones entre realizaciones ITRF (ITRF1988 a ITRF2020) con el Helmert de 14 parámetros de la Tabla 2 del artículo 7.0.1, a la época de la coordenada, calculada desde la fecha (2015,0 por defecto, como la 7.0.1) |
| Orígenes cartesianos | Orígenes cartesianos definidos por el usuario |

## Requisitos

Para ejecutar desde el código (para usar la aplicación basta el [instalador](#instalación)):

- Windows 10/11 (x64). Los cálculos también corren en Linux (ver [Linux](#linux)).
- [Node.js](https://nodejs.org) 22.5 o superior (el proyecto usa `node:sqlite`; Electron 45
  incluye Node 24).
- npm. Las dependencias se instalan con `npm install` (Electron 45, `ejs-electron`,
  Bootstrap, Leaflet y SheetJS `xlsx`).

## Inicio rápido

```bash
git clone https://github.com/MikeRR11/magna-sirgas-awo.git
cd magna-sirgas-awo
npm install
npm start
```

| Orden | Para qué |
|---|---|
| `npm start` | Abre la app con Electron |
| `npm test` | Pruebas rápidas: formato numérico, geoide, núcleo sin DOM, fundamento matemático y referencia exacta |
| `npm run test:numerico` | Regresión numérica completa contra la versión publicada 1.0.0 |
| `npm run empaquetar` | Genera `empaquetado/MagnaSirgasAWO-win32-x64/` |
| `npm run probar:paquete` | Abre el `.exe` empaquetado y comprueba que carguen todas las pantallas |

## Uso con Excel: copiar, pegar y exportar

- **En pantalla** los números siguen el separador elegido (por defecto punto decimal con espacio
  fino de miles: `2 235 030.863477`), sin unidades dentro del valor: la unidad va en la etiqueta del campo.
- **Al copiar** (Ctrl+C, botón de copiar junto a cada resultado, «copiar fila» y
  exportación CSV/XLSX) los valores salen **sin puntos de miles** y con el separador
  decimal elegido, para que Excel los reconozca como números.
- **Separador decimal.** El selector *Decimal al copiar*, en el menú lateral, tiene tres
  modos (con un botón para probar el copiado y un campo para probar el pegado):
  - **Punto** (`1.5`, **por defecto**): los resultados se ven `2 235 030.863477` (espacio fino de
    miles) y al copiar sale `2235030.863477`, sin espacio.
  - **Coma** (`1,5`): fijo, para equipos con Excel en coma decimal.
  - **Auto**: usa el «Símbolo decimal» de la configuración regional de Windows, que es el que
    aplica Excel.

  La elección se recuerda entre sesiones. Si al pegar en Excel los decimales
  se leen mal (con Excel en coma, `4.5962` queda como texto), cambia el modo a **Coma** o **Auto**.
- Con **Punto**, un número con tres decimales conserva su punto decimal al copiar (`-75.123`, `582.090`).
  Con **Coma**, un valor escrito a mano en un campo se copia como lo lee el cálculo (`-75.123` → `-75,123`).
- **Al escribir**, el punto normal, la coma y el punto del teclado numérico producen el
  separador elegido.
- **Al pegar** en un campo, el texto se normaliza: se quitan miles, espacios y unidades;
  los ángulos sexagesimales (`N6°07'17.00346"`) se reparten en grados, minutos y
  segundos; y una fila de Excel llena los campos contiguos.
- **Planilla** (Conversión y Cambio de época): «Copiar fila para la planilla» copia el punto
  con las columnas, el orden y el formato elegidos (plantillas GK, CTM-12 y «Todas»). Cada
  cálculo se agrega a la tabla de puntos de la sesión, donde se escribe el nombre del punto.
  En Conversión y en Cambio de época, «Todas» incluye la plana cartesiana y el origen aplicado.
- En el **XLSX de resultados** los valores numéricos se guardan como números, no como texto.

La lógica está en `src/class/formato.js`, `src/js/copia-excel.js`, `src/js/pegado.js` y
`src/js/xlsx-download.js`.

## Estructura del repositorio

```
main.js                  Proceso principal de Electron (ventana, IPC, registro de errores)
src/
  view/                  Páginas .ejs (una por herramienta) y partials/ compartidos
  js/, view/controller/  Scripts de cada pantalla (interfaz, tablas masivas, descargas)
  class/                 Clases de dominio: coordenadas, elipsoide, orígenes, formato.js
  controller/            Controladores de cálculo (conversión, ITRF, geoide, ondulación…)
  nucleo/                Núcleo de cálculo sin DOM, usable desde Node y desde las pruebas
  db/                    Base SQLite de parámetros (solo lectura, node:sqlite)
  data/, view/grids/     Regiones, municipios y grillas (ondulación, velocidades)
  scss/, img/, lib/      Estilos, imágenes y librerías de terceros
test/, tests/            Pruebas rápidas y red de seguridad numérica (golden)
tools/                   Empaquetado, auditoría de paquete y de contraste, prueba del paquete
instalador/              Generación del instalador de Windows (electron-builder)
DOCUMENTACION.md         Documentación general de arquitectura y módulos
```

Cómo encajan las capas: `main.js` renderiza las plantillas `.ejs` con `ejs-electron`;
los scripts de página llaman a `src/controller/` y `src/class/`, que consultan la base
SQLite y las grillas; `src/nucleo/` expone esos cálculos como biblioteca pura.

## Interfaz y accesibilidad

- **Errores de uso**: en todos los módulos el error aparece junto al campo (borde, texto debajo y
  foco en el primero) con un aviso breve arriba a la derecha; en los masivos sin archivo, solo el aviso.
  Cualquier error inesperado muestra un aviso en lugar de dejar la pantalla detenida.

- Tema **oscuro por defecto** y tema claro; el selector («Oscuro / Claro») está arriba a la
  derecha. La preferencia se guarda por usuario.
- La app abre con una **intro animada de 4,2 s** (se salta con Esc, Espacio, Enter o el botón).
- El ícono de la app es el «7» con degradado (`src/img/logo.ico`); se regenera con
  `powershell -File instalador/generar_icono_siete.ps1`.
- Todas las pantallas deben pasar contraste WCAG AA en ambos temas:

```bash
npm run auditar:contraste    # abre las 16 vistas en oscuro y claro; falla si hay textos ilegibles
```

## Pruebas

```bash
npm test                 # rápidas, sin Electron
npm run test:numerico    # regresión numérica completa
node tests/run.js --solo conversion   # un solo módulo
```

`tests/` comprueba que los cambios de interfaz, formato o estructura **no alteran ningún
resultado numérico** respecto a la versión 1.0.0 y contrasta cada módulo con el
Fundamento Matemático y con una implementación independiente. Los detalles, las
correcciones aprobadas y los hallazgos están en [`tests/README.md`](tests/README.md) y
[`tests/HALLAZGOS.md`](tests/HALLAZGOS.md).

## Linux

Los cálculos y las pruebas funcionan en Linux sin cambios. Se verificó con
`tools/probar_linux.sh` en contenedores Docker (Node 22.14.0 oficial, repositorio copiado a
un sistema de archivos que distingue mayúsculas):

| Distribución | npm test | test:numerico (parte A) | Parte B |
|---|---|---|---|
| Ubuntu 24.04.5 LTS | correcto | sin diferencias | igual a Windows |
| Debian 12 | correcto | sin diferencias | igual a Windows |
| Linux Mint 22 (base Ubuntu 24.04) | correcto | sin diferencias | igual a Windows |
| Arch Linux | correcto | sin diferencias | igual a Windows |
| CachyOS | correcto | sin diferencias | igual a Windows |
| Fedora 41 | correcto | sin diferencias | igual a Windows |

```bash
docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 sh /src/tools/probar_linux.sh
```

«Igual a Windows»: 25 comprobaciones conformes, 9 hallazgos documentados y 3 corregidos, las
mismas cifras que en Windows. (Cambiar la imagen por `debian:12`, `archlinux`, `cachyos/cachyos`,
`linuxmintd/mint22-amd64` o `fedora:41`.) Hace falta Node 22.5 o superior: el Node de los
repositorios de varias distribuciones es anterior y no trae `node:sqlite`.

Pendiente para entregar la aplicación en Linux (no hay instalador todavía):

- `tools/empaquetar.js` construye solo para `win32` (ícono `.ico`, comprobación de
  `MagnaSirgasAWO.exe` y `ffmpeg.dll`); `npm run probar:paquete` apunta al `.exe`.
- `instalador/construir.js` genera solo NSIS; para Linux haría falta AppImage o `.deb` con
  ícono PNG, y revisar los permisos de `chrome-sandbox`.
- `main.js` limpia los nombres de archivo con las reglas de Windows.
- El separador «Auto» toma el idioma del sistema; en Linux depende de `LANG`.
- Los orígenes del usuario se guardan en `~/.config/magnasirgas7`.
- La ventana (Electron) no se ha abierto en Linux: solo se probaron los cálculos, ni el uso a
  media pantalla junto a LibreOffice Calc.

## Empaquetado e instalador

```bash
node tools/empaquetar.js --comprobar   # solo revisa enlaces y recursos; no construye
npm run empaquetar                     # construye en ./empaquetado
npm run probar:paquete                 # prueba el .exe generado
node instalador/construir.js --paquete empaquetado/MagnaSirgasAWO-win32-x64 --icono instalador/icono/magna-pro-7.ico
```

- `tools/paquete.json` lista lo que **no** entra al instalador (pruebas, herramientas,
  videos, imágenes sin uso, etc.). Solo excluye del paquete; no borra nada del repositorio.
- `tools/auditar_paquete.js` detecta archivos que ningún otro nombra.
- El ícono del instalador y del `.exe` sale de `src/img/logo.ico`; `--icono` fuerza otro.
- `instalador/` genera el instalador NSIS con `electron-builder` (ejecuta antes
  `npm install` dentro de esa carpeta). La salida queda en `instalador/salida/`
  (`MAGNA-SIRGAS-AWO-Instalador-<versión>.exe`; la versión sale del `package.json`).
- El asistente muestra `NOTICE.md` y `LICENSE.md` antes de instalar (la GPL exige entregar
  sus términos con cada copia) y `LICENSE.md` y `NOTICE.md` van además dentro del programa.
  Si falta alguno de los dos, `construir.js` se detiene.
- Identificador de la aplicación: `io.github.mikerr11.magnasirgasawo`, propio de esta versión
  (la oficial usa `co.gov.igac.magnasirgas7`). Antes fue `com.igac.magnasirgas7` (hasta la 1.5.1)
  e `io.github.mikerr11.magnasirgaspro7` (1.5.2): quien tenga instalada una de esas versiones debe
  desinstalarla antes, porque Windows las trata como programas distintos.

## Convenciones para contribuir

- Guía para reportar errores y proponer cambios: [`CONTRIBUTING.md`](CONTRIBUTING.md).
- Ramas, commits y versiones: [`CONTROL-DE-CAMBIOS.md`](CONTROL-DE-CAMBIOS.md).
- El idioma del código, comentarios y la interfaz es el español.
- Los cambios de interfaz o formato no deben modificar resultados numéricos: corre
  `npm test` y `npm run test:numerico` antes de enviar cambios.
- `src/class/` y `src/nucleo/` no deben usar el DOM (lo verifica `test/nucleo.test.js`).
- Cuando se aprueba corregir un error de cálculo, el valor nuevo se anota en
  `tests/golden/correcciones.json`; cualquier otra diferencia se considera regresión.
- Si cambias el formato de números, actualiza `test/formato.test.js`.
- Si editas la tabla `origen_cartografico`, corre `node tools/validar_origenes.js`: cada
  origen debe reproducir su propio N/E (`test/origenes.test.js` lo exige). Los textos de
  las listas de orígenes salen de `src/db/etiqueta_origen.js`; no los armes a mano.

## Más documentación

- [`DOCUMENTACION.md`](DOCUMENTACION.md): arquitectura, módulos y formato numérico.
- [`tests/README.md`](tests/README.md) y [`tests/rendimiento.md`](tests/rendimiento.md):
  pruebas numéricas y de rendimiento.
- [`CHANGELOG.md`](CHANGELOG.md): correcciones y cambios por versión.
- [`CONTROL-DE-CAMBIOS.md`](CONTROL-DE-CAMBIOS.md): ramas, commits, versiones y publicación.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) y [`SECURITY.md`](SECURITY.md): cómo contribuir y cómo reportar
  un problema de seguridad.
- [`docs/origenes-cartograficos.md`](docs/origenes-cartograficos.md): auditoría y corrección
  de los orígenes cartográficos (método, evidencia, pendientes con el IGAC).
- `src/docs/Articulo Final - MAGNA SIRGAS Pro 7.pdf`: artículo de referencia del proyecto.

## Licencia y avisos

**GNU General Public License v3.0 o posterior** (`GPL-3.0-or-later`, [`LICENSE.md`](LICENSE.md)),
con los términos adicionales de la sección 7 que fija el IGAC ([`NOTICE.md`](NOTICE.md)).
Titular del código original: Instituto Geográfico Agustín Codazzi (IGAC). Modificaciones de
MAGNA-SIRGAS AWO: Michael Rojas, 2026, con la misma licencia.

Qué permite, en resumen: usar el programa para cualquier fin (también trabajo profesional
remunerado), estudiarlo, modificarlo y redistribuirlo. Quien lo redistribuya, con cambios o sin
ellos, debe hacerlo con la misma licencia y con el código fuente.

Cómo cumple esta versión con la licencia y con el IGAC:

| Condición | Qué se hace |
|---|---|
| Entregar la licencia y el código fuente con cada copia (GPL, secciones 4 a 6) | `LICENSE.md` y `NOTICE.md` van en el repositorio, dentro del programa y en el asistente del instalador; el código de cada versión queda en este repositorio con su etiqueta |
| Avisar que es una versión modificada (GPL, sección 5a) | `LICENSE.md`, `NOTICE.md`, los créditos de la app y este README dicen que es una versión derivada, quién la modifica y desde cuándo |
| Conservar los avisos de titularidad y autoría del IGAC (término adicional 1) | El encabezado del IGAC va sin cambios en `LICENSE.md`; la autoría en `NOTICE.md` y en los créditos y el aviso legal de la app |
| Nombre y emblemas reservados (término adicional 2) | Se llama MAGNA-SIRGAS AWO, no MAGNA-SIRGAS PRO; sin logos del IGAC, del CCGN ni del Gobierno de Colombia, sin videos institucionales ni fuente de GOV.CO e identificador de aplicación propio. «Basada en MAGNA-SIRGAS PRO 7 del IGAC» solo indica el origen |
| No presentarse como la versión oficial | Los créditos y el aviso legal lo dicen, enlazan la oficial y no envían a los canales de soporte del IGAC |
| Datos de terceros | Modelos geoidales, orígenes y límites del IGAC y del DANE y rejillas VEMOS de SIRGAS conservan sus términos y su cita ([`NOTICE.md`](NOTICE.md)) |

Quien parta de este repositorio para otra versión debe hacer lo mismo: conservar `LICENSE.md`,
`NOTICE.md` y los avisos del IGAC, publicar su código con la misma licencia y darle su propio
nombre, distinto de «MAGNA-SIRGAS PRO».

Historia de la licencia: hasta la 1.5.0 el `package.json` decía «ISC» (el valor por defecto de
`npm init`, no una licencia otorgada); la 1.5.1 y la 1.5.2 se distribuyeron con la PolyForm
Noncommercial 1.0.0; desde la 1.6.0, con la GNU GPL v3 o posterior.

Este resumen no es asesoría jurídica: el texto que rige es el de `LICENSE.md` con los términos
adicionales de `NOTICE.md`.
