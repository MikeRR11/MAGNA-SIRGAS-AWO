# Registro de cambios

## 1.6.1 — 2026-12-14

Textos del módulo ITRF al día con el cálculo. Sin cambios de cálculo.

### Interfaz
- Inicio: la tarjeta de Transformación del ITRF decía «Helmert linealizada de 7 parámetros»; ahora
  dice «Helmert de 14 parámetros con época entre las 14 soluciones ITRF, de ITRF1988 a ITRF2020».
- Documentación del módulo ITRF (ventana que se abre desde el inicio): describía la tabla estática
  anterior (pares hacia ITRF2014 en época 2010, 7 parámetros), reemplazada en la 1.3.0. Ahora
  explica el Helmert de 14 parámetros (parámetros y tasas en t₀ = 2015,0, evaluados en la época de
  la coordenada), el cálculo de cualquier par pasando por ITRF2020 y muestra la Tabla 2
  (ITRF2020 → ITRF2014 … ITRF1988) generada desde `src/nucleo/itrf.js`, con sus tasas.
- Panel «¿Qué es el ITRF?» de Transformación ITRF: mismo cambio (14 parámetros, Tabla 2 del
  artículo 7.0.1).
- Créditos: enlace al repositorio con su nombre actual (`MikeRR11/MAGNA-SIRGAS-AWO`).

### Instalador
- `MAGNA-SIRGAS-AWO-Instalador-1.6.1.exe` (136,4 MB, 143 030 761 B, sin firmar), construido desde un
  clon limpio de la etiqueta `v1.6.1`; publicado en las Releases como
  `MAGNA-SIRGAS-AWO-Windows-x64.exe`. SHA-256
  `5aa4482ac9f2442b176b6a9772f20e8de725e8e14e2275f2f808c0c41620569f`. 15 de 15 pantallas sin errores;
  216 de 216 valores iguales a la 7.0.1 instalada (5 diferencias de campos de altura: D-06).
- `tools/paquete.json` excluye `docs/` (capturas del README, auditoría de orígenes) y `.github/`:
  no los usa la app; la ventana «Fundamento Matemático» abre `src/docs/`, que sí entra.

## 1.6.0 — 2026-12-14

MAGNA-SIRGAS AWO: nuevo nombre, licencia GNU GPL v3 y repositorio público. Sin cambios de cálculo.

### Licencia y nombre
- El IGAC licencia MAGNA-SIRGAS PRO 7 con la GNU GPL v3 o posterior y términos adicionales de la
  sección 7 (avisos de titularidad y autoría; reserva del nombre «MAGNA-SIRGAS PRO» y de los
  emblemas del IGAC). Esta versión pasa de la PolyForm Noncommercial 1.0.0 a esa licencia:
  `LICENSE.md` con el encabezado del IGAC sin cambios, el aviso de modificaciones y el texto
  oficial de la GPL v3 de la FSF; `NOTICE.md` con los términos adicionales; `package.json`
  `GPL-3.0-or-later`; créditos y aviso legal de la app.
- Como exige el término adicional 2, la versión derivada cambia de nombre: **MAGNA-SIRGAS AWO**
  (*Advanced Workbench for Operations*), antes «MAGNA-SIRGAS PRO 7 — versión depurada no oficial».
  Cambian título, menú, intro, créditos, ejecutable (`MagnaSirgasAWO.exe`), acceso directo,
  nombre en «Aplicaciones instaladas», instalador (`MAGNA-SIRGAS-AWO-Instalador-<versión>.exe`) e
  identificador (`io.github.mikerr11.magnasirgasawo`). Quien tenga la 1.5.x debe desinstalarla
  antes. La carpeta de datos del usuario (`magnasirgas7`) no cambia: se conservan los orígenes
  creados.

### Repositorio público
- Repositorio público `MikeRR11/MAGNA-SIRGAS-AWO` con un historial nuevo que empieza en esta
  versión; los cambios anteriores quedan resumidos en este registro.
- Nuevos `CONTRIBUTING.md`, `SECURITY.md` y plantillas de issues y pull requests.
- Fuera del repositorio una nota interna de revisión para el equipo de geodesia y
  `src/view/_app.html`, una vista sin uso que no entraba al instalador.
- Fuera también los íconos del programa oficial (`instalador/icono/respaldo_originales/`,
  `magna-sirgas-pro-7.ico`) y `instalador/generar_icono.ps1`, que armaba el ícono con el logo del
  CCGN. El ícono de la app es el «7» propio (`instalador/generar_icono_siete.ps1`).
- `CONTROL-DE-CAMBIOS.md` describe solo el flujo de este repositorio.
- README con presentación de aplicación: ícono, insignias, botón de descarga directa, capturas
  reales (`docs/capturas/`) e instrucciones de instalación.

### Instalador
- `MAGNA-SIRGAS-AWO-Instalador-1.6.0.exe` (136,4 MB, 143 014 180 B, sin firmar), construido desde un
  clon limpio de la etiqueta `v1.6.0`; se publica en las Releases con el nombre fijo
  `MAGNA-SIRGAS-AWO-Windows-x64.exe`.
  SHA-256 `a5bb1fe4fdb524147218ba15916a1f3154f88903da99a0ec66342fd470813dd1`.
- Comprobado con el paquete: `tools/probar_paquete.js`, 15 de 15 pantallas sin errores;
  `tools/cotejar_apps_701.js --exe` contra la 7.0.1 instalada, 216 de 216 valores iguales en
  pantalla (las 5 diferencias en campos de altura son la h opcional, D-06).
- Propiedades del `.exe`: producto «MAGNA-SIRGAS AWO», copyright del IGAC y de las modificaciones,
  `GPL-3.0-or-later`. El asistente muestra `NOTICE.md` y `LICENSE.md` (UTF-8 con BOM).

## 1.5.2 — 2026-12-11

Versión derivada no oficial, sin implicaciones frente al IGAC. Sin cambios de cálculo.
Distribuida como «MAGNA-SIRGAS PRO 7 — versión depurada no oficial» con la PolyForm Noncommercial
1.0.0; no se publica en el repositorio público.

### Instalador
- `MAGNA-SIRGAS-PRO-7-Instalador-1.5.2.exe` (136,4 MB, 143 000 966 B, sin firmar), construido desde
  un clon limpio del código de la 1.5.2 (commit `3526846` del historial de desarrollo; el programa es
  el mismo, salvo nombre y licencia, que el de la 1.6.0).
  SHA-256 `a2930ff26821d9d8acfd9bd9f29971cf0ee92cc68163d8d92a8d3aad15ada357`.
- El asistente abre en «Acuerdo de licencia» con `NOTICE.md` y `LICENSE.md` (tildes y líneas
  `Required Notice:` correctas, leído del asistente). Desinstalador: «MAGNA-SIRGAS PRO 7 1.5.2
  (versión depurada no oficial)». Propiedades del `.exe`: compañía el mantenedor, producto «versión
  depurada no oficial», copyright del IGAC como titular.
- Lleva `LICENSE.md` y `NOTICE.md` dentro de `app.asar`; de `src/img` solo entran `favicon.ico`,
  `logo.ico` y `logo_magna_pro7*.png`.
- Comprobado con el paquete: `tools/probar_paquete.js`, 15 de 15 pantallas sin errores;
  `tools/cotejar_apps_701.js --exe` contra la 7.0.1 instalada, 216 de 216 valores iguales en
  pantalla (las 5 diferencias en campos de altura son la h opcional, D-06).
- Identificador nuevo: quien tenga la 1.5.1 o anterior debe desinstalarla antes de instalar esta.
- Copia entregada en Descargas.

### Cambios

- **Aviso de versión no oficial.** README, `NOTICE.md` y los créditos de la app dicen que esta es
  una versión depurada e independiente que el IGAC no distribuye, no respalda ni soporta, y
  enlazan la versión oficial (redgeodesica.igac.gov.co/magna-sirgas.html). El aviso legal de la
  app ya no habla en nombre del IGAC («MAGNA-SIRGAS PRO 7.0.1 es propiedad del IGAC», «el IGAC
  podrá actualizar…»): explica la titularidad del código, la licencia con la que se mantiene esta
  versión y que se entrega sin garantía. El contacto deja de enviar al soporte de Red Geodésica.
- **Créditos:** encabezado «Versión depurada · No oficial» en lugar de «v 7.0 · IGAC · Colombia ·
  Centro de Control Geodésico Nacional»; la sección «Autoría» conserva a todos los autores y
  directivos de la versión oficial y aclara que la mención no significa que respalden esta.
- **Instalador:** identificador propio `io.github.mikerr11.magnasirgaspro7` (antes
  `com.igac.magnasirgas7`, con el nombre del IGAC) también en `main.js`; el asistente muestra
  `NOTICE.md` y `LICENSE.md` antes de instalar (en UTF-8 con BOM: sin BOM, NSIS rompe las
  tildes); «Aplicaciones instaladas» de Windows lo nombra
  «MAGNA-SIRGAS PRO 7 1.5.2 (versión depurada no oficial)»; el copyright del ejecutable conserva
  la titularidad del IGAC y añade que es una versión derivada. Quien tenga la 1.5.1 o anterior
  debe desinstalarla antes: Windows la trata como otro programa.
- **Propiedades del `MagnaSirgasPro7.exe`** (`tools/empaquetar.js`): hasta la 1.5.1 decían
  «Compañía: Instituto Geográfico Agustín Codazzi» (tomado de `author`) y el copyright genérico
  de Electron («GitHub, Inc.»). Ahora la compañía es el mantenedor de la versión no oficial, el
  nombre del producto lleva «versión depurada no oficial» y el copyright conserva la titularidad
  del IGAC.
- **Repositorio sin material institucional:** se borran los videos de la intro antigua
  (`INTRO_MAGNA_SRIRGAS_PRO.mp4`, `INTRO_MAGNA.h264` y los dos `Centro_Control_Geodésico_Naciona…mp4`
  del CCGN), sus vistas (`intro.ejs`, `partials/video.ejs`), las imágenes heredadas sin uso y de
  origen sin documentar (`paisaje_ghibli*.jpg`, `Principal.jpg`, `tierra.jpg` y otras 8) y la
  fuente de íconos de GOV.CO. Ninguno entraba ya al instalador; `tools/paquete.json` queda sin esas
  entradas. Siguen en la historia de Git de versiones anteriores.
- `package.json`: versión 1.5.2, descripción «versión depurada no oficial» y colaborador; el
  `package-lock.json` decía 1.1.0 e «ISC» y queda igual al `package.json`; `instalador/package.json`
  pasa de «ISC» a la misma licencia.

## 1.5.1 — 2026-12-02 (en `main`; en GitHub desde el 2026-12-02)

### Instalador
- `MAGNA-SIRGAS-PRO-7-Instalador-1.5.1.exe` (136,4 MB, sin firmar), construido desde un clon limpio
  de `main` en `1a303c2` (etiqueta `v1.5.1`, en GitHub).
  SHA-256 `83e137d2aac720086d7c1bbd35b48fb0f396bef18e2f81fe8850714db1c09f5a`.
- Lleva `LICENSE.md` y `NOTICE.md` dentro de `app.asar`; de `src/img` solo entran `favicon.ico`,
  `logo.ico` y `logo_magna_pro7*.png`.
- Comprobado con el paquete: `tools/probar_paquete.js`, 15 de 15 pantallas sin errores;
  `tools/cotejar_apps_701.js --exe` contra la 7.0.1 del 1-dic, 216 de 216 valores iguales en
  pantalla (las 5 diferencias en campos de altura son la h opcional, D-06).
- Copia entregada en Descargas. Código y etiqueta en GitHub.

### Cambios

- **Licencia:** el código queda bajo la PolyForm Noncommercial License 1.0.0, otorgada por el
  IGAC (titular): uso, modificación, versiones derivadas y distribución libres para fines sin
  ánimo de lucro; el uso comercial requiere autorización del IGAC. `LICENSE.md` (texto oficial
  sin cambios, con las líneas `Required Notice:` de titularidad y autoría), `NOTICE.md` (resumen
  en español, autoría, lo que no cubre: nombre, emblemas y datos; componentes de terceros),
  `package.json` (`PolyForm-Noncommercial-1.0.0`, antes «ISC» por defecto de `npm init`),
  `README.md` y un párrafo «Licencia del código» en los créditos de la aplicación.
- **Sin logos institucionales:** esta versión conserva el nombre MAGNA-SIRGAS PRO 7 y usa solo
  el logo propio (el «7»). Se quitan el logo del IGAC de la intro, la franja Gobierno de
  Colombia · IGAC del menú lateral y los logos del CCGN e IGAC de los créditos (ahí va ahora el
  «7», en versión oscura y clara). Se borran de `src/img` `igac.png`, `igac_mono.png`, `mm.png`,
  `mm_mono.png`, `logo.png`, `logo1.png`, `logo2.png`, `logo2.ico`, `logo.icns` y «Diseño sin
  título.png»; el instalador ya no considera `logo2.ico` como icono. El paquete deja fuera el video del CCGN
  (`Centro_Control_Geodésico_Naciona…_202606300606.mp4`), que solo usaba la intro antigua ya
  excluida. `NOTICE.md` y
  `DOCUMENTACION.md` lo explican. Sin cambios de cálculo.
- El instalador 1.5.0 no lleva la licencia ni este cambio; los lleva el 1.5.1.

## 1.5.0 — 2026-12-01 (fusionada a `main`; en GitHub desde el 2026-12-01)

### Instalador
- `MAGNA-SIRGAS-PRO-7-Instalador-1.5.0.exe` (139,0 MB, sin firmar), construido desde un clon limpio
  de `main` en `99019c4` (etiqueta `v1.5.0`, en GitHub).
  SHA-256 `445a7a7a83a0f9b5ec6cb3ec60eb07119c5f4a81b27c69a988cdcb7a2c59c727`.
- Comprobado con el paquete: `tools/probar_paquete.js`, 15 de 15 pantallas sin errores;
  `tools/cotejar_apps_701.js --exe` contra la 7.0.1 del 1-dic, 216 de 216 valores iguales en
  pantalla; la entrada rápida funciona en Ondulación (D-10 corregido en el paquete).
- Copia entregada en Descargas.

Integra lo nuevo de la versión del 1-dic-2026 del equipo de geodesia (`MAGNA_01_DICIEMBRE.zip`,
sigue llamándose 7.0.1). No trae cambios de cálculo: Conversión da 0 diferencias en 200 puntos
y 216 de 216 valores en las dos apps reales (ver `tests/HALLAZGOS.md`, D-quater).

- **Entrada rápida sexagesimal** en cada pareja de grados, minutos y segundos: `43556,7 N`,
  `4 35 56,7 N`, `4°35′56,7″N` o `4:35:56,7 N` llenan los campos. Mismo lector que la 7.0.1;
  corregido que no funcionaba en Ondulación, Velocidades y Nivelación GPS (D-10) y que una
  entrada no válida dejaba el punto anterior (D-11).
- **Un solo separador decimal al escribir a mano**, como la 7.0.1; sin borrar letras en los
  campos de texto de Orígenes cartesianos y Nivelación por perfil (D-12). Al pegar se siguen
  quitando los separadores de miles.
- **Botón «Copiar»** en los resultados (Conversión, Cambio de época, Ondulación, Velocidades,
  ITRF, Cálculo geodésico, Nivelación GPS): dos filas para Excel, con la copia limpia de la app
  (D-15).
- **Aviso legal** de la 7.0.1: propiedad intelectual y alcance técnico.
- Pruebas: `test/entrada_rapida.test.js` (lector y filtro; con `--ref`, igualdad con la 7.0.1).

## 1.4.0 — 2026-11-25 (fusionada a `main`; en GitHub desde el 2026-11-27)

### Instalador
- `MAGNA-SIRGAS-PRO-7-Instalador-1.4.0.exe` (139,0 MB, sin firmar), construido desde un clon limpio
  de `main` en `94e44f3` (etiqueta `v1.4.0`, en GitHub).
  SHA-256 `6fe8c752f8044d722ee86379095a5acf6f2eeec7cd6234799044c09c842d9d8e`.
- Comprobado con el paquete: `tools/probar_paquete.js`, 15 de 15 pantallas sin errores;
  `tools/cotejar_apps_701.js --exe`, 216 de 216 valores iguales a la 7.0.1 en pantalla.
- Copia entregada en Descargas.

### Cálculos iguales a la 7.0.1 (rama `igualar-701`)
Cotejo completo con el instalador 7.0.1 del equipo de geodesia. Se conservan las cuatro
correcciones (Vincenty, 120 orígenes, región por polígono, inversa exacta; decisión de Michael).
Detalle y cifras en `tests/HALLAZGOS.md`, sección D-ter.
- **Medido:** núcleo idéntico bit a bit (golden de la 7.0.1 = golden de este repo, salvo las 22
  correcciones de Vincenty); ITRF 21 168 valores idénticos; Conversión en pantalla con 200 puntos,
  24 110 casos y 60 774 valores sin diferencias (`tools/comparar_conversion_701.js`); muestra en
  las dos apps reales, 216 de 216 valores iguales (`tools/cotejar_apps_701.js`).
- **Conversión (punto): campos de altura como la 7.0.1.** La altura elipsoidal de partida se pide
  solo con destino Geocéntricas (requerida); con partida Geocéntricas se muestra la h de destino;
  en lo demás, solo coordenadas. Antes la altura de partida estaba siempre visible. Con datums
  distintos se ofrece como **opcional** (vacía = h 0, como la 7.0.1; con su valor, más exacta:
  Tunja 47,5 cm, Bogotá 20,3 cm). Una altura que deja de pedirse se vacía. Sin h, las filas de
  h y H de los resultados se ocultan en lugar de quedar vacías.
- **Conversión (punto), datum distinto:** el destino Origen Nacional y UTM muestra la h
  transformada con partida Geocéntricas, como la 7.0.1.
- **Conversión por archivo:** Norte y Este se leen por el nombre de la columna (Este/E/X,
  Norte/N/Y), como la 7.0.1; plantillas de Plana cartesiana, Origen de usuario y Gauss-Krüger
  con «ID, Norte, Este» de la 7.0.1. Los archivos con «X, Y» o «Este, Norte» siguen leyéndose bien.
  Tres casos nuevos en `tests/conversion_archivo.test.js` (39 de 39).
- **ITRF (punto y archivo):** fecha de las coordenadas que calcula la época decimal (365 o 366
  días, 6 decimales), por defecto 01/01/2015 → 2015,0, como la 7.0.1 (antes 2018,0). La época se
  puede seguir escribiendo.
- **Lectura de números y CSV como la 7.0.1:** notación científica en `numero_utils.js`; ITRF y
  Cambio de época por archivo leen con `parseNumeroFlexible` y toman el delimitador del
  encabezado, con aviso si un CSV separado por comas queda ambiguo.
- No se copia de la 7.0.1: la plantilla «Norte, Este» en Cambio de época y Ondulación por
  archivo, que leen por posición (D-08), ni la h vacía en geocéntricas → geográficas (D-07).

### Módulos independientes
- Cada módulo arranca vacío y no lee lo que otro haya calculado. Ondulación geoidal ya no abre con el
  último punto de Conversión ni lo calcula sola (se quitan `msUltimoPunto` y el aviso «Punto traído de
  Conversión»).
- Lo que se conserva sigue siendo de cada pantalla (campos escritos, pestañas, lista de puntos de la
  planilla) o es preferencia del usuario (tema, separador decimal, columnas de la planilla, menú y mapa
  plegados). `test/aislamiento.test.js` lo vigila.

### Decimales largos agrupados en pantalla
- Los decimales con 5 o más cifras se ven de a tres, separados por un espacio fino no separable:
  `4.45454646535564` → `4.454 546 465 355 64` (con coma: `4,454 546 465 355 64`). Con 4 o menos no
  cambia (`26,6001`). La parte entera sigue como antes. Los ángulos sexagesimales no se agrupan.
- **La copia no cambia**: botón, «Copiar fila», Ctrl+C, selección manual y archivos exportados salen sin
  espacios, con el separador elegido. Lo que el usuario escribe o pega se lee igual que antes.
- `planilla.js` contaba los decimales del texto de pantalla: con el espacio habría copiado solo el último
  grupo; ahora cuenta las cifras.
- Ningún cálculo cambia: golden idéntico. Pruebas nuevas de formato y copia con punto y coma
  (`test/decimal.test.js`, `tests/planilla.test.js`). Comprobado en la app a 683 px y 1366×768 con
  zoom 100, 125 y 150 %, leyendo el portapapeles.

### Linux
- Nuevo `tools/probar_linux.sh`: corre las pruebas de cálculo en un contenedor Docker (apt, pacman
  o dnf; Node 22.14.0 oficial). Pasan sin cambios en Ubuntu 24.04, Debian 12, Mint 22, Arch Linux,
  CachyOS y Fedora 41, con resultados idénticos a Windows. Sin cambios de cálculo ni de interfaz.
- README y DOCUMENTACION: sección Linux con lo probado y lo pendiente para un instalador Linux
  (empaquetado `win32` fijo, AppImage/`.deb`, `chrome-sandbox`, nombres de archivo, ventana
  sin probar). Las convenciones remiten a `CONTROL-DE-CAMBIOS.md`.

## 1.3.0 — 2026-11-20 (fusionada a `main`; en GitHub)

Integración de los dos cambios de cálculo de la versión 7.0.1 del equipo de geodesia, corregidos.
Se conservan todas las correcciones de la 1.x (Vincenty, orígenes, núcleo, rendimiento, formato).

### Transformación de datum Bogotá ↔ MAGNA-SIRGAS (A-01)
- Nuevo `src/nucleo/datum.js`: Molodensky-Badekas de 7 parámetros por región del IGAC (R1–R8).
  Conversión por punto y por archivo transforman cuando partida y llegada están en datums distintos
  (antes la salida era igual a la entrada, ~480 m de diferencia). Con el mismo datum no cambia nada
  (golden de conversión idéntico).
- Región por **polígono** del IGAC, no por rectángulo como la 7.0.1: en el 5,9 % de la malla la 7.0.1
  elegía otra región (hasta 45,6 m); San Andrés y Providencia (R2), que en la 7.0.1 daban error, se
  transforman. Fuera de todo polígono: región más cercana y aviso.
- Inversa exacta (MAGNA → Bogotá): ida y vuelta 0,00 mm (la 7.0.1, hasta 12,4 mm).
- `deltaGrid` no se usa (se aparta 3–20 m de media de los 7 parámetros).
- A más de 100 km de todas las regiones no se transforma («solo aplica en Colombia»); entradas no
  numéricas dan un error claro. El aviso advierte que la altura transformada solo vale si la de
  partida es elipsoidal (en Leticia cambia 84,8 m).
- La pantalla y el archivo (columna «Región de transformación») dicen la región y que la exactitud es
  del orden del metro.
- Pruebas: `test/datum.test.js` (9515 comprobaciones). `tests/conversion_archivo.test.js`: el caso
  Bogotá → MAGNA pasa de pendiente a cumplido (36 de 36).

### ITRF de 14 parámetros (Tabla 2 del artículo 7.0.1)
- `src/nucleo/itrf.js`: ITRF2020 → ITRFn con parámetros y tasas en t₀ = 2015,0 y la época de la
  coordenada; 14 soluciones (se suman ITRF1988 e ITRF1989); cualquier par vía ITRF2020.
- Parámetros verificados uno por uno contra el artículo; su ejemplo §8.1 se reproduce al 0,000 mm.
- Punto y archivo piden la época de las coordenadas (2018,0 por defecto) y muestran los parámetros
  a esa época con su tasa.
- **Golden de ITRF regenerado** (cambio esperado, con nota en su `meta`): la tabla anterior equivalía
  al modelo nuevo en 2010,0; en 2018,0 difiere 19 mm de media y hasta 28 mm. Se retiran las 50
  correcciones de ITRF1993 de `correcciones.json`. Los demás módulos del golden no cambian.
- H-11 cerrado; H-12 superado.

### Documentación
- `tests/HALLAZGOS.md`: A-01 parcialmente cerrado; nuevos D-01 a D-05; H-11 cerrado.

## 1.2.0 — 2026-11-13

### Mensajes de error (todos los módulos)

- Auditoría en la app de los errores de uso comunes (campos vacíos, texto en campos numéricos, valores
  absurdos, punto fuera de cobertura, masivos sin archivo) en los 14 módulos: 33 de 33 casos dan un
  aviso visible. Antes: Cálculos elipsoidales sin aviso o con «NaN» en los resultados; Orígenes
  cartesianos «Guardar» sin respuesta; Ondulación escribía el error dentro del resultado; Nivelación
  GNSS procesaba (0, 0) y decía «Longitud fuera del rango»; Conversión aceptaba 99 999 999° de latitud;
  Cambio de época quedaba detenido sin aviso con X, Y, Z fuera de la Tierra o un punto fuera de VEMOS.
- Aviso junto al campo común (`msErrorCampo`): borde, texto debajo, `aria-invalid` y foco en el primero;
  en filas de grados/minutos/segundos un solo aviso bajo la fila. Rojo AA en tema oscuro y claro.
- Red de seguridad: cualquier error no capturado muestra un aviso en lugar de dejar la pantalla detenida.
- Los avisos emergentes bajan bajo la barra de título (tapaban el selector de tema) y usan borde fino.

### Modelos de velocidades

- **Cambio de época (punto): selector de modelo de velocidades**, como en la 5.1. Por defecto
  «Automático», que encadena los modelos VEMOS según las fechas (Pro 7); también VEMOS 2022, 2017, 2015,
  2009 o 2003 para todo el intervalo, con aviso si las fechas salen de su periodo de validez (se
  extrapola). El resultado indica los modelos usados. Ejemplo (Antioquia, 2010 → 2018): VEMOS 2022
  forzado difiere unos 6 cm del automático. El cálculo por defecto no cambia (golden idéntico).
- **Vigencia verificada:** VEMOS2022 (ITRF2020, 01/02/2017 – 30/04/2022) es el último modelo publicado
  por SIRGAS (DGFI-TUM). Las grillas de la app de VEMOS 2022 (1716 nodos) y VEMOS 2017 (2233 nodos)
  son idénticas a los archivos oficiales de sirgas.org.

### Cambio de época (punto)

- **Partida en los 7 tipos de la 5.1.** A las curvilíneas (decimales y sexagesimales) y geocéntricas se
  suman Origen Nacional, UTM (huso y hemisferio), Gauss-Krüger (con su origen) y plana cartesiana con el
  **origen cartesiano de partida** (departamento → municipio → orígenes disponibles, IGAC y del usuario).
  Las planas se pasan a φ, λ con las mismas funciones que Conversión y transformación. Medido en la app
  contra la partida en decimales del mismo punto: Origen Nacional y Gauss-Krüger 0,001 mm, plana
  cartesiana 0,36 mm, UTM 2,5 mm (el corrimiento fijo ya documentado en H-02, igual que en Conversión).
- **Resultado en todos los sistemas a la vez**, en la columna derecha sobre el registro del proceso:
  geográficas (decimales y GG MM SS), geocéntricas, Origen Nacional, Gauss-Krüger, UTM y plana
  cartesiana con el origen aplicado (nombre, N0, E0, plano de proyección, id). Cada valor con su botón
  de copiar y cada grupo con «fila». La plantilla «Todas» de la planilla incluye la plana cartesiana.
- **Coordenada destino como en la 5.1**: origen Gauss-Krüger del resultado automático (por longitud) o
  elegido, y origen cartesiano de destino con departamento, municipio y origen; se puede cambiar
  después de calcular sin repetir el cambio de época.
- Solo MAGNA-SIRGAS en partida y destino. En la 5.1 el Datum Bogotá venía desactivado por defecto y el
  manual recomienda MAGNA-SIRGAS en ambos; Pro 7 no tiene transformación de datum (hallazgo A-01).
- Los cálculos no cambian: `npm test`, `npm run test:numerico` y el golden de cambio de época
  (250 valores) idénticos.
- **Revisión de diseño (modo de trabajo, skills impeccable y ui-ux-pro-max):** «Calcular» sube sobre la
  tarjeta de destino (opcional) y se ve sin desplazar; los errores salen junto al campo (borde, texto
  debajo, foco en el primero) además del registro, y dicen qué falta; el botón se deshabilita mientras
  calcula; etiquetas asociadas a cada campo (también GG, MM, SS); foco visible en campos, pestañas y
  botones; las 7 pestañas en una rejilla pareja; la tarjeta de resultados sigue a Conversión (título,
  época de referencia, grupos antes que la tabla de puntos).
- Grupos de la tarjeta en el orden de Conversión: Geográficas, Origen Nacional, Gauss-Krüger, UTM,
  Geocéntricas y Plana cartesiana.
- Sin resultados repetidos: los valores finales salen solo en la tarjeta «Resultado en todos los sistemas».
  El registro del proceso conserva la traza (modelos, velocidades, posiciones intermedias) y cierra con
  una línea que remite a la tarjeta, en lugar del recuadro «Resultado final» con X, Y, Z, φ, λ, h.
- **Corrige el desborde a ~1200 px** (captura de Michael): con la planilla en «Todas», la columna de
  resultados se salía por la derecha y cortaba los valores. Medido sin recortes en las 15 pantallas a
  1215×790, 1366×768, 125 %, 150 % y 683 px, en tema oscuro y claro.

### Copia a Excel

- **Con separador Punto, un número con tres decimales ya no pierde el punto.** «-75.123» se copiaba
  «-75123», «582.090» como «582090» y el N0 del origen aplicado «1 180 809.750» como «1180 809750»:
  `limpiarTextoCopia` tomaba un único grupo «.ddd» como miles. Ahora, con Punto, solo se quitan puntos de
  miles con dos o más grupos o con coma decimal, igual que `parseNumero` al leer. Con Coma no cambia.
  Casos nuevos en `test/decimal.test.js`. Comprobado en la app leyendo el portapapeles de Windows.
- **Con Coma, copiar un número escrito a mano ya coincide con lo que calcula la app.** Ctrl+C en un campo
  editable usa la misma lectura que el cálculo (`normalizarIngreso`): «-75.123» se copia «-75,123» y no
  «-75123». Los resultados de solo lectura los escribe la app con coma decimal y siguen igual.
- La lista de columnas de la planilla pasa dentro de «Columnas y formato», con el número de columnas en el
  resumen: con «Todas» ocupaba hasta tres líneas antes de los resultados (Conversión y Cambio de época).

### Sistema de diseño

- Tipografía mínima de 12 px (`--ms-fs-xs` 0,68 → 0,75 rem): rótulos de grupo, botones «fila» y notas.
- Fondo de `.ms-grupo` con el token `--ms-superficie` (en tema claro ya no salen cajas grises).
- Selector de tema: 12 px, foco visible con teclado y contraste AA en claro.
- Tabla de puntos de la sesión: columna de copiar/quitar fija a la derecha (con «Todas» quedaba fuera de
  la vista), placeholder «Nombre» legible y barras de desplazamiento acordes al tema.

### Repositorio

- Versión 1.2.0 (instalador `MAGNA-SIRGAS-PRO-7-Instalador-1.2.0.exe`). `tools/paquete.json` excluye ahora `instalador/`: si ya existía un instalador anterior en `instalador/salida`, el paquete lo incluía (con las dependencias de electron-builder) y el instalador duplicaba su tamaño. Se trabaja solo en la rama `main` (las ramas de trabajo se fusionaron y se borraron). La base original publicada (1.0.0) queda en la etiqueta `v1.0.0-publicada`.
- Se retiran `src/view/grids/nivelados.backup_antes_20260605.json` (copia de respaldo sin uso) y `src/controller/pruebajs` (borrador sin uso). No cambian resultados.

### Separador decimal

- **Ingreso de coordenadas con punto o coma en todas las pantallas** (`pegado.js`, cargado desde el menú).
  Se valida con `tools/probar_ingreso.js` (Electron): 1016 pegados en 9 pantallas con campos numéricos,
  con Punto y con Coma. Los campos `type="number"` (Orígenes cartesianos) reciben siempre punto.
- **El separador decimal por defecto es el punto**, no «Auto». Sin preferencia guardada se
  copia `1584218.035896`. «Auto» y «Coma» siguen en el selector; ahora «Auto» se guarda
  de forma explícita (`msSepDecimal=auto`). Quien tenía «Auto» antes no tenía clave guardada,
  así que pasa a Punto (no se puede distinguir de no haber elegido); puede volver a elegir
  Auto. Quien había elegido Punto o Coma lo conserva. Los cálculos no cambian.
- **El formato elegido se ve en pantalla, no solo al copiar.** Con Punto los resultados se muestran
  `2 235 030.863477` (espacio fino de miles, decimal con punto; ángulos `6°07'15.83"`); con Coma,
  `2.235.030,863477`. Al seleccionar el texto o usar el botón de copiar sale `2235030.863477`, sin
  espacio. Al cambiar el selector, los resultados a la vista se reformatean sin recalcular (los
  de tablas masivas ya generadas no; se actualizan al recalcular). También sigue el selector la
  época y la trazabilidad del cambio de época masivo.

### Identidad visual e interfaz

- **Intro animada (4,2 s) en lugar del video.** `src/view/intro.html` dibuja en un canvas el
  tramado de ondas geoidales, el logo del IGAC en monocolor (`src/img/igac_mono.png`), el
  logo del 7 y el título MAGNA-SIRGAS PRO 7. Es vectorial: se ve nítida en 4K. Se puede
  saltar con el botón, Esc, Espacio o Enter. Los videos anteriores siguen en `src/img/`, sin uso.
- **Ícono nuevo de la app.** Un «7» geométrico cortado en franjas con degradado blanco→cian
  (`src/img/logo.ico`, `favicon.ico`: 256, 128, 64, 48, 32, 24 y 16 px, con variante
  simplificada de 4 franjas en ≤ 32 px). PNG de 512 y 1024 px, y variante para temas claros
  (`logo_magna_pro7_claro.png`). Se regenera con `instalador/generar_icono_siete.ps1`. (Los
  íconos anteriores, del programa oficial, no están en el repositorio público.)
- **Menú lateral por tema.** Logo del 7 en versión oscura/clara y franja Gobierno de Colombia ·
  IGAC en monocolor (`mm_mono.png`) sobre fondo oscuro, con sus colores sobre fondo claro; ya
  no lleva placa blanca fija.
- **Tema oscuro por defecto** y solo dos temas (oscuro y claro). La preferencia pasó a la clave
  `magnasirgas-tema` de `localStorage` (reinicia la elección una sola vez). El selector es un
  texto «Oscuro / Claro» minimalista: el activo va en negrilla, sin recuadro de foco.
- **Nivelación GNSS (punto) rediseñada** con flujo de campo: 1 Punto de trabajo → 2 Modelo y
  procesamiento → 3 Puntos base → 4 Resultado. Indicador de pasos, barra de resultado siempre
  visible (h GNSS, ζ/N, H por modelo, corrección local y altura nivelada con botón copiar),
  botón *Calcular nivelación* habilitado solo con los requisitos cumplidos y avisos no
  bloqueantes en lugar de `alert`. El cálculo y los IDs no cambian.

### Conversión y transformación (punto)

Pensado para trabajar a media pantalla junto a Excel (~683 px). Ningún cálculo cambia: el
golden sigue idéntico.

- **Resultados en todos los sistemas a la vez** (geográficas decimales y sexagesimales,
  Origen Nacional/CTM-12, Gauss-Krüger, UTM y geocéntricas). Ya no hay bloque de «sistema
  de destino» ni recuadros intermedios de puente u origen; el destino antiguo sigue en el
  DOM, oculto, para el código existente (`f5705f2`, `45460ce`).
- **Alturas: ζ (QGeoidCOL2023) y N (GEOCOL2004) juntos**, con su H, también cuando el punto
  se ingresa en geocéntricas. Ondulación geoidal abre con el último punto calculado en
  Conversión (`ba84571`).
- **Plana cartesiana dentro de los resultados.** Se eligen departamento y origen, incluidos
  los orígenes creados por el usuario. «Origen aplicado» muestra el origen completo
  (nombre, N0, E0, plano de proyección e id) para que el resultado quede trazable, y
  «Copiar fila» lo incluye. La lista usa la etiqueta común de `src/db/etiqueta_origen.js`
  (`af6e86a`).
- **Planilla:** tres columnas nuevas, Norte, Este y Origen plana cartesiana, solo en la
  plantilla «Todas», que pasa de 17 a 20 columnas (`af6e86a`).
- **Mapa más pequeño y plegable** («Ocultar mapa», se recuerda). En pantallas amplias va
  bajo el formulario y deja la columna derecha a los datos (`45460ce`, `f5705f2`).
- Datum como selector de dos botones y tipo de coordenada como lista (`76cd598`). El texto
  pegado se ajusta a un formato válido (`44f9fa2`).
- Ícono nuevo también en la ventana de la app (`6886e54`, luego reemplazado por el «7» de
  arriba). Versión 1.1.0 (`55efa54`).

### Accesibilidad

- **Contraste WCAG AA.** El botón del sistema de referencia seleccionado quedaba con texto
  oscuro sobre azul en los temas claros (`estilos.css` forzaba `label { color: … !important }`).
  Se corrigió ese y más de 150 textos atenuados (45–50 % de opacidad) subiendo la opacidad de
  `--text-muted` y variables afines; también el aviso cuasigeoidal y los valores de respaldo
  `--ms-*` en temas claros.
- `tools/auditar_contraste.js` (`npm run auditar:contraste`): abre las 16 vistas en tema
  oscuro y claro y calcula el contraste de cada texto visible contra su fondo real
  (mínimos 4,5:1 y 3:1 en texto grande). Hoy: 0 fallos.


### Correcciones

- **Orígenes cartográficos: latitud/longitud inconsistentes (datos).** 120 orígenes
  (119 BOGOTÁ y 1 MAGNA-SIRGAS) tenían latitud/longitud que no correspondían a su propio
  N/E: desde ≈ 90 m hasta más de 100 km de corrimiento (Algeciras con longitud +75,3,
  Villa de Leyva con latitud 3,64 en vez de 5,64, los 4 orígenes BOGOTÁ de Medellín 23 km
  corridos, etc.). Se recalcularon con Gauss-Krüger inverso a partir de su N/E y se
  verificó que el par MAGNA−BOGOTÁ resultante queda en ≈ (−10″, +12″), la constante de
  datum de las 1350 filas consistentes. Solo cambian `latitud` y `longitud`.
  Los resultados de conversiones plano ↔ geográficas con esos orígenes cambian (antes eran
  incorrectos); el golden de regresión no los usa. Ver
  [`docs/origenes-cartograficos.md`](docs/origenes-cartograficos.md).
- **Orígenes homónimos en las listas.** Orígenes distintos del mismo municipio/sistema se
  veían con el mismo texto (p. ej. «ANTIOQUIA - MEDELLÍN» con norte 1 180 809,75 y
  180 722,209; «… - 2010» con plano 1600 y 1510 m). Ahora llevan el sufijo
  `[N … | plano … m | id …]` en Conversión y transformación, Cambio de época,
  Ondulación, Velocidades y Nivelación GNSS (`src/db/etiqueta_origen.js`).
- **Carga masiva: origen ambiguo.** Si el nombre del origen en el archivo coincidía con
  varios, se tomaba uno al azar. Ahora acepta ID o el texto completo de la lista y, si el
  nombre es ambiguo, falla indicando los IDs candidatos.

### Agregado

- `tools/validar_origenes.js`: auditoría geodésica de los orígenes (informe, CSV y
  `--aplicar` con respaldo previo).
- `test/origenes.test.js` (dentro de `npm test`): impide que vuelvan orígenes
  inconsistentes con su N/E o etiquetas repetidas.

### Pendiente

- 13 pares BOGOTÁ/MAGNA sin verificar con diferencia anómala (Cereté, San Andrés,
  Santa Marta, Fusagasugá, Cali ×2, Apartadó, Riohacha, Manizales, Sabanagrande,
  Santo Tomás, Ortega, Palmar de Varela): contrastar con las tablas oficiales del IGAC.

## Correcciones desde la 1.0.0

Respecto a la base publicada (etiqueta `v1.0.0-publicada`, antes rama `base-publicada-1.0.0`; código publicado, sep-2026). Entre
paréntesis, el commit. Las pruebas de `tests/` conservan la 1.0.0 como golden y anotan los
valores corregidos en `tests/golden/correcciones.json`.

**Resultados de cálculo** (cambian los números)
- Problema directo de Vincenty: coeficiente B repetía el factor de A, paréntesis mal
  agrupados en L y acimut inverso girado 180° hacia el oeste. Error de hasta 0,35 m a
  750 km; cierre directo→inverso ahora < 0,04 mm (`0b946f2`).
- ITRF1993→ITRF2014 sin las rotaciones Rx = 2,81 y Ry = 3,38 mas (hasta 12 cm); la pantalla
  rotulaba las rotaciones en «10⁻⁹ rad» cuando el núcleo usa milisegundos de arco (`733a137`).

**Lectura y salida de datos** (sin cambiar fórmulas)
- Conversión por archivo: los números con punto de miles (`2.066.175,135381`) se leían mal
  sin avisar; la salida decimal daba 6 decimales (±0,11 m) y ahora 12; zona UTM sin
  hemisferio caía al sur; ahora hay error claro por fila y se acepta el sexagesimal con
  hemisferio delante y «O» de oeste (`c107571`).
- Planilla de Excel: el último dígito de los segundos podía diferir de la pantalla
  (53 de 5000 casos); ahora se redondea desde el texto exacto (`c8b5b9b`, `ce384b5`).

**Interfaz**
- Conversión: tras calcular y cambiar el sistema de partida, un punto (NaN, NaN) en el mapa
  hacía fallar todos los cálculos siguientes hasta reiniciar; además la pestaña leía la
  anterior (altura equivocada), había oyentes duplicados y doble clic (`578695c`).
- Ondulación: cambiar el modelo geoidal durante un cálculo mostraba el aviso de Datum
  BOGOTÁ (`8ecdcbd`). Cambio de época: X, Y y origen GK se cortaban a 1366×768
  (`8ecdcbd`, `b749b39`).

**Rendimiento** (resultados idénticos bit a bit)
- La grilla del geoide/VEMOS se releía en cada punto: ondulación masiva GEOCOL2004
  9,94 s → 0,15 s; cambio de época masivo 6,81 s → 0,72 s; individual 40 ms → 4 µs por
  punto (`caedf1f`, `6f65174`, `2d9aafc`, `b0b28dd`).

**Dependencias y herramientas**
- `npm audit` en 0: ejs, minimatch y brace-expansion (ReDoS/DoS), xlsx 0.18.5 → 0.20.3
  (contaminación de prototipo), empaquetador mantenido (`2234864`); el instalador también
  en 0 (`e077cb5`).
- `sqlite3` nativo (exigía binarios o Visual Studio) → `node:sqlite`, misma interfaz y
  resultados idénticos (`3668bfd`). Electron 29 → 45.3.1 con soporte (`c56ea79`).
- Las herramientas de `tools/` y `instalador/` ejecutaban al recibir `--help` (el
  empaquetador construía): ahora solo muestran la ayuda (`e077cb5`).

**Datos de orígenes cartográficos:** ver «Sin publicar» arriba.

**Hallazgos sin decidir** (no se corrigieron; ver `tests/HALLAZGOS.md`): H-01 a H-05 y
H-08 a H-11, de efecto submilimétrico a ≈ 1,5 cm, salvo H-05 (altura de Nivelación GNSS
mostrada redondeada a 0,1 m) y H-10 (cambio de época individual y masivo difieren).
