# MAGNA-SIRGAS AWO — Documentación general

Aplicación de escritorio (Electron), basada en MAGNA-SIRGAS PRO 7 del IGAC, para trabajar con coordenadas geodésicas
en Colombia: conversión y transformación entre sistemas, ondulación geoidal, nivelación
GNSS, cálculos elipsoidales, velocidades, cambio de época y transformaciones ITRF.
Versión del `package.json`: 1.6.1 (versión derivada no oficial, GPL-3.0-or-later). Rama única: `main`.

## 1. Cómo se ejecuta

```bash
npm install
npm start          # abre la app con Electron
npm test           # pruebas rápidas del núcleo y del formato numérico
npm run test:numerico   # regresión numérica completa (necesita las dependencias instaladas)
npm run empaquetar      # genera empaquetado/MagnaSirgasAWO-win32-x64/
npm run probar:paquete  # prueba el .exe generado
```

## 2. Arquitectura

Es una aplicación de **un solo proceso de interfaz sin servidor**: `main.js` crea la
ventana de Electron y renderiza las plantillas `.ejs` con `ejs-electron`. Las páginas
cargan scripts del renderer con `require` (Node habilitado en la ventana).

| Capa | Carpeta | Contenido |
|---|---|---|
| Proceso principal | `main.js` | Ventana, menú, registro de errores (`errores.log` en userData), IPC: `portapapeles-escribir` (copia a Excel) y `guardar-xlsx` (exporta planillas y resultados) |
| Vistas | `src/view/*.ejs`, `src/view/partials/` | Una página por herramienta; `partials/` tiene cabecero, menú lateral, pie y bloques compartidos |
| Scripts de página | `src/js/`, `src/view/controller/` | Lógica de interfaz de cada vista (lectura de campos, tablas masivas, mapas, descargas) |
| Clases de dominio | `src/class/` | Coordenadas (curvilíneas, planas, cartesianas, geocéntricas), elipsoide, orígenes, parámetros de transformación, matrices, ondulación, nivelación de perfil y `formato.js` |
| Controladores de cálculo | `src/controller/` | Conversión de coordenadas, transformaciones, geoide, ondulación, ITRF, cálculo geodésico, orígenes |
| Núcleo sin DOM | `src/nucleo/` | Biblioteca pura (`index.js`, `epoca.js`, `itrf.js`, `datum.js`, `todos.js`) utilizable desde Node y desde las pruebas |
| Datos | `src/db/`, `src/data/`, `src/view/grids/` | Base SQLite de parámetros (solo lectura, `node:sqlite`), regiones/municipios en GeoJSON/JSON, grillas de ondulación y velocidades |
| Estilos | `src/scss/` | CSS de temas (institucional, moderno, topográfico, oscuro) y componentes |
| Instalador | `instalador/`, `tools/` | Construcción del instalador, empaquetado, auditoría de archivos y prueba del paquete |
| Pruebas | `test/`, `tests/` | Pruebas rápidas y red de seguridad numérica (golden contra la versión 1.0.0) |

## 3. Módulos (menú lateral)

| Menú | Páginas | Qué hace |
|---|---|---|
| Inicio | `index.ejs`, `intro.html` | Portada y animación de entrada (4,2 s, ver §4) |
| Conversión y transformación | `conver_trans.ejs` (Punto), `conver_trans_masivo.ejs` (Archivo) | Convierte entre coordenadas curvilíneas, geocéntricas y planas (Origen Nacional, Gauss-Krüger, UTM y cartesianas) y transforma entre datums Bogotá ↔ MAGNA-SIRGAS con las 8 regiones del IGAC (exactitud del orden del metro; la pantalla dice la región usada). Con el mismo datum el cálculo no cambia; con datums distintos se usa `src/nucleo/datum.js` (ver §5 bis) |
| Ondulación geoidal | `ondulacion.ejs`, `ondulacion_archivo.ejs` | Ondulación con GEOCOL2004 y QGeoidCOL2023 |
| Nivelación GNSS | `nivelacion_gps.ejs`, `nivelacion_perfil.ejs` | Altura nivelada desde GNSS, por punto o por perfil. El punto sigue un flujo de 4 pasos (ver §4) |
| Cálculos elipsoidales | `calc_inver_direct.ejs` | Problema directo e inverso sobre el elipsoide |
| Velocidades | `velocidades.ejs`, `velocidades_masivo.ejs` | Velocidades de estaciones con los modelos VEMOS de SIRGAS (`src/view/grids/Velogrid*.txt`). VEMOS 2022 y 2017 verificados idénticos a los archivos oficiales de sirgas.org; VEMOS 2022 (01/02/2017 – 30/04/2022) es el último publicado |
| Cambio de época | `vel_in.ejs`, `cambio_epoca_masivo.ejs` | Lleva coordenadas de una época a otra. Punto: partida en los 7 tipos de la 5.1 (curvilíneas decimales y sexagesimales, geocéntricas, Origen Nacional, UTM, Gauss-Krüger y plana cartesiana con origen de partida), resultado en todos los sistemas a la vez, origen Gauss-Krüger automático o elegido, origen cartesiano de destino (departamento, municipio, origen) y modelo de velocidades automático (encadena VEMOS según las fechas) o elegido. Solo MAGNA-SIRGAS |
| Transformación ITRF | `IND_ITRF.ejs`, `ITRF.ejs` | Transformaciones entre realizaciones ITRF (ITRF1988 a ITRF2020) con el Helmert de 14 parámetros de la Tabla 2 del artículo 7.0.1, a la época de la coordenada, calculada desde la fecha (01/01/2015 → 2015,0 por defecto, como la 7.0.1). Núcleo: `src/nucleo/itrf.js` |
| Orígenes cartesianos | `origenes_cartesianos.ejs` | Orígenes cartesianos definidos por el usuario |

## 4. Interfaz: intro, temas, logos y contraste

- **Intro** (`src/view/intro.html`): canvas con el campo de ondas geoidales (contornos y
  nodos), logo del 7 y título; dura 4,2 s y avisa al
  proceso principal con el evento IPC `intro-done`. Se dibuja a la resolución del monitor, así
  que no depende de un video. Saltar: botón, Esc, Espacio o Enter.
- **Temas**: solo *oscuro* (por defecto) y *claro* (`data-theme="institucional"`). La
  preferencia se guarda en `localStorage` con la clave `magnasirgas-tema`. El selector
  («Oscuro / Claro») está en `src/scss/sistema.css` y aplica a todas las vistas.
- **Logos e íconos** (`src/img/`): `logo.ico` y `favicon.ico` son el ícono de la app
  (ventana, barra de tareas, instalador); `logo_magna_pro7.png` (512), `_1024.png` y
  `_claro.png` se usan en el menú, la intro y los créditos. Se generan con
  `instalador/generar_icono_siete.ps1` (con `-Claro` genera la variante clara). Desde la 1.5.1
  esta versión no lleva logos del IGAC, del CCGN ni del Gobierno de Colombia, solo el logo propio;
  desde la 1.6.0 se llama MAGNA-SIRGAS AWO y menciona MAGNA-SIRGAS PRO 7 solo para decir de qué
  programa deriva (término adicional 2 de la licencia). Desde la 1.5.2 el repositorio tampoco guarda los videos de la intro
  antigua (con imagen del CCGN), las imágenes heredadas sin uso ni la fuente de íconos de GOV.CO
  (ver `NOTICE.md`).
- **Menú lateral** (`partials/menu.ejs`): cada logo tiene versión oscura y clara
  (`.ms-tema-oscuro` / `.ms-tema-claro`) y se alterna por CSS según el tema.
- **Nivelación GNSS (punto)**: flujo en 4 pasos con indicador, barra de resultado fija y
  botón *Calcular nivelación* que se habilita con coordenadas, h, punto procesado y al menos
  2 bases. La barra muestra h GNSS, ζ (QGeoidCOL2023, cuasigeoidal) o N (GEOCOL2004), H por
  modelo (h − ζ) y la corrección local del ajuste por mínimos cuadrados; la altura
  nivelada sigue redondeándose a 0,1 m como antes. Perfil sigue el mismo esquema de 4 pasos
  (`src/scss/nivelacion.css` compartido).
- **Cambio de época (punto)**: formulario a la izquierda (épocas y modelo de velocidades, tipo de
  partida, Calcular, coordenada destino) y a la derecha la tarjeta «Resultado en todos los sistemas»
  (mismo componente y orden que Conversión) sobre el registro del proceso; los valores finales solo
  se muestran en la tarjeta.
- **Errores de uso** (`partials/cabecero.ejs`): `msErrorCampo(campo, mensaje)` marca el campo (borde,
  texto debajo con `role=alert`, `aria-invalid`) y lo desmarca al corregirlo; `msMarcarCamposPanel()`
  marca los campos vacíos o no numéricos de la pestaña activa; `msLimpiarErrores` y `msEnfocarError`
  completan el ciclo. En filas de grados/minutos/segundos agrupa los mensajes bajo la fila. Los avisos
  breves usan `msNotify` (`alert` está redirigido a él). Un manejador global de `error` y
  `unhandledrejection` muestra un aviso ante cualquier excepción no capturada.
- **Contraste**: toda pantalla debe cumplir WCAG AA (4,5:1; 3:1 en texto grande) en ambos
  temas. `npm run auditar:contraste` lo comprueba en las 16 vistas y termina con error si
  hay fallos; correrlo al tocar colores. No cubre bordes, íconos ni estados de foco. Los
  textos atenuados se definen con `--text-muted` (≥ 0,68 de opacidad sobre fondo oscuro y
  ≥ 0,7 sobre claro).

## 5. Formato numérico y copia a Excel

Todo está en `src/class/formato.js` y se usa desde `src/js/copia-excel.js`,
`src/js/pegado.js` y `src/js/xlsx-download.js`.

- **En pantalla**: según el separador elegido; con Punto (por defecto) `2 235 030.863477`
  (espacio fino de miles), con Coma `1.584.218,035896`. Sin unidades dentro del valor.
- **Al copiar o exportar** (Ctrl+C, botón «copiar», copiar fila, CSV/XLSX): sin puntos de
  miles y con el **separador decimal elegido** (`limpiarTextoCopia`).
- **Al escribir o pegar**: el punto normal, la coma y el punto del teclado numérico
  producen siempre el separador elegido (`pegado.js`); el texto pegado se normaliza
  (miles, unidades, ángulos sexagesimales, filas de Excel).
- **Separador decimal**: selector *Decimal al copiar* en el menú lateral, con tres modos:
  **Punto** (por defecto), **Coma** o **Auto** (lee el «Símbolo decimal» de la configuración
  regional de Windows, que es el que usa Excel, y si no puede usa el idioma).
  La preferencia se guarda en `localStorage` (`msSepDecimal`), incluido `auto`; sin clave
  guardada rige Punto. Define cómo se muestran los resultados en todos los módulos (`formatoNumero`, `formatoDMS`), cómo se
  copia y cómo se escribe; los cálculos no se tocan. Con Punto, los miles llevan espacio fino (U+202F),
  que `limpiarTextoCopia` quita al copiar. Con Punto, un único grupo «.ddd» es decimal (como en
  `parseNumero`); solo se quitan puntos de miles con dos o más grupos o con coma decimal. Ctrl+C en un
  campo editable copia el número como lo lee el cálculo (`normalizarIngreso`).
- **Planilla** (`src/js/planilla.js`, Conversión y Cambio de época): copia el punto en las
  columnas de la plantilla elegida (GK, CTM-12 o «Todas», que en Conversión y en Cambio de época suma Norte,
  Este y Origen plana cartesiana). Una columna sin dato en la pantalla queda como celda
  vacía, para no correr las columnas de la hoja.
- XLSX de resultados: los textos numéricos se guardan como números, no como texto.

## 5 bis. Transformaciones: datum e ITRF (1.3.0)

**Datum Bogotá ↔ MAGNA-SIRGAS** (`src/nucleo/datum.js`):
- Molodensky-Badekas de 7 parámetros por región (R1–R8) del IGAC; parámetros y polígonos en
  `src/data/Bogota/Regiones.geojson` (datum Bogotá) y `src/data/Magna/Regiones.geojson` (MAGNA).
  Son los mismos de la base (tabla `regiones`) y de la versión 7.0.1 del equipo de geodesia, de la
  que se toma la fórmula (convención de rotación).
- Región: el polígono que contiene el punto en su datum de partida (los polígonos no se solapan;
  San Andrés y Providencia en R2). Fuera de todos: el polígono más cercano, con aviso.
- MAGNA → Bogotá con la inversa exacta de la rotación (ida y vuelta 0,00 mm).
- `deltaGrid` no se usa. Exactitud: del orden del metro, no centimétrica; se muestra al usuario.
- **Fuente y lo desconocido:** la transformación no figura en el artículo 7.0.1; no se encontró
  la fuente oficial de los parámetros ni su exactitud declarada (tests/HALLAZGOS.md, D-01 a D-05).
- Sin altura elipsoidal se transforma con h = 0: en Bogotá (h ≈ 2640 m) el resultado horizontal
  se mueve 0,20 m (A-02).

**ITRF** (`src/nucleo/itrf.js`): Helmert de 14 parámetros de la Tabla 2 del artículo 7.0.1 (§8):
ITRF2020 → ITRFn con t₀ = 2015,0, p(t) = p(t₀) + ṗ·(t − t₀), convención de vector de posición del
IERS; cualquier par vía ITRF2020 (inversa exacta de la matriz) a la época t de la coordenada.
Verificado contra el texto del artículo y su ejemplo §8.1.

## 6. Pruebas y empaquetado

- `npm test`: formato numérico, geoide, núcleo sin DOM, fundamento matemático y
  referencia exacta.
- `test/datum.test.js`: regiones sin solape, región por polígono, fuera de región, ida y vuelta
  y valor de referencia. `tools/comparar_datum_701.js` compara con la 7.0.1 (polígonos frente a
  rectángulos, `deltaGrid`).
- `test/nucleo.test.js` incluye el modelo de velocidades forzado (VEMOS 2022 = automático en
  2024→2018; VEMOS 2017 forzado usa solo ese modelo).
- `tests/`: regresión numérica contra la versión publicada 1.0.0 (ver `tests/README.md`
  y `tests/HALLAZGOS.md`).
- `npm run auditar:contraste`: auditoría de contraste de las vistas (ver §4).
- `tools/paquete.json` define lo que **no** entra al instalador; `tools/auditar_paquete.js`
  revisa archivos huérfanos; `tools/probar_paquete.js` arranca el `.exe` empaquetado.

## 6 bis. Linux

`tools/probar_linux.sh` corre `npm test`, `npm run test:numerico` y la parte B de `tests/`
dentro de un contenedor (`docker run --rm -v "$PWD:/src:ro" <imagen> sh /src/tools/probar_linux.sh`).
Instala Node 22.14.0 oficial y copia el repositorio a un sistema de archivos que distingue
mayúsculas, lo que comprueba también que las rutas que abre la app coinciden con los nombres
reales. Pasa en Ubuntu 24.04, Debian 12, Mint 22, Arch Linux, CachyOS y Fedora 41 con los mismos
resultados que en Windows. Falta el empaquetado para Linux (AppImage o `.deb`) y abrir la
ventana Electron; los detalles están en la sección «Linux» del `README.md`.

## 7. Convenciones

- Ramas, commits y versiones: [`CONTROL-DE-CAMBIOS.md`](CONTROL-DE-CAMBIOS.md).
- Idioma de la interfaz y del código: español.
- Los cambios de interfaz o formato no deben alterar resultados numéricos (lo comprueba
  `npm run test:numerico`).
- `src/class/` y `src/nucleo/` no deben usar el DOM (lo comprueba `test/nucleo.test.js`).
