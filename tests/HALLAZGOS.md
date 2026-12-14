# Hallazgos del contraste con el Fundamento Matemático

Estado medido en el commit **0dc1c9c** (hoy en `main`), comparado con la versión publicada 1.0.0
(etiqueta `v1.0.0-publicada`, e42ff93). H-13 se agregó después (1.2.0); H-11, H-12, A-01 y
D-01 a D-05 se actualizaron con la integración de la versión 7.0.1 del equipo de geodesia (1.3.0). Se obtiene con `node tests/run.js` (parte B).

El golden (`tests/golden/`) conserva lo que calculaba la versión publicada. Lo que se
corrigió por decisión de Michael está en `tests/golden/correcciones.json`; la prueba
acepta el valor publicado o el corregido y marca cualquier otro cambio.

Cómo leer cada hallazgo:

- **Medido**: número obtenido al ejecutar el código contra una implementación
  independiente (`tests/lib/referencia.js`) o contra un cierre de ida y vuelta.
- **Leído**: constatado leyendo el código o el PDF, sin medición.
- **Supuesto**: interpretación que conviene confirmar.

La implementación independiente se validó antes de usarla como juez (medido): Vincenty
reproduce el caso publicado Flinders Peak–Buninyong (54 972,271 m) a 0,1 mm y 0,003″; la
Transversa de Mercator (series de Krüger) coincide con `proj4` a 1 nm en los cinco puntos.

El PDF se leyó con `pdftotext`, que pierde raíces, fracciones y letras griegas. Lo que aquí
se afirma del PDF se apoya en números y coeficientes legibles; donde la fórmula queda
ambigua se dice expresamente.

---

## Resumen

| Id | Hallazgo | Magnitud medida | Estado en 0dc1c9c |
|---|---|---|---|
| H-06 | Problema directo: coeficiente B y paréntesis de L | hasta 0,351 m a 750 km | **Cerrado** (0b946f2) |
| H-07 | Problema directo: acimut inverso errado hacia el oeste | 180° | **Cerrado** (0b946f2) |
| H-12 | ITRF1993 → ITRF2014 sin Rx ni Ry | 0,118 m | **Cerrado** (733a137); superado por la Tabla 2 del artículo 7.0.1 |
| H-05 | Nivelación GNSS: altura final redondeada a 0,1 m | hasta 0,050 m | Abierto |
| H-13 | Nivelación por perfil: ζ/N redondeada a 0,1 m y error de cierre sin tolerancia | hasta 0,1 m entre puntos vecinos; cierre de 1,06 m aceptado sin aviso | Abierto (decisión) |
| H-10 | Cambio de época: individual ≠ masivo; individual no reversible | 0,029 m y 0,021 m | Abierto |
| H-11 | ITRF: tabla estática sin tasas ni época; unidades y signo de Rz en el PDF | hasta 2,8 cm en 2018,0 | **Cerrado** (1.3.0): Helmert de 14 parámetros de la Tabla 2 del artículo 7.0.1 |
| H-03 | Plana cartesiana: ρ en el origen frente a ρ en la latitud media | 0,011 m a ~10 km | Abierto (fórmula del PDF ambigua) |
| H-02 | UTM → φ,λ con corrimiento fijo «CALGEO15» | 2,504 mm | Abierto (deliberado, sin documentar) |
| H-08 | Vx, Vy, Vz según el PDF frente a rotación rigurosa | 0,27 mm/año | Abierto (código = PDF) |
| H-09 | Vigencias VEMOS distintas a la Tabla 1 | 2 modelos | Abierto |
| H-04 | Haversine con R = 6371 km | 0,112 % de la distancia | Abierto (solo afecta la distancia mostrada) |
| H-01 | Signo del término sen 8φ del arco de meridiano | 0,04 mm | Abierto (código = PDF) |
| A-01 | Bogotá ↔ MAGNA-SIRGAS no transformaba (punto y archivo) | salida = entrada (~480 m) | **Parcialmente cerrado** (1.3.0): transformación regional; ver D-01 a D-05 |
| D-01 | Datum: región por rectángulos (7.0.1) en lugar de polígonos | 5,9 % de la malla en otra región; hasta 45,6 m | **Cerrado** (polígonos del IGAC) |
| D-02 | Datum: puntos fuera de las regiones | San Andrés y Providencia: error en la 7.0.1 | **Cerrado**: están en R2; fuera de todo polígono se usa el más cercano y se avisa |
| D-03 | Datum: `deltaGrid` sin uso | 3 a 20 m de media frente a 7 parámetros | **Decidido**: no se usa (decisión de Michael pendiente de confirmar) |
| D-04 | Datum: precisión real y fuente de los parámetros | del orden del metro; fuente no publicada en el artículo | Abierto (documental) |
| D-05 | Datum: inversa con la rotación transpuesta (7.0.1) | ida y vuelta hasta 12 mm | **Cerrado** (inversa exacta) |
| A-02 | Cálculo por archivo: plantilla de curvilíneas sin altura | 2 640 m en Bogotá | Abierto (decisión) |
| A-03 | Cálculo por archivo: CSV con comas y coma decimal | 1 de 5 filas calcula mal sin aviso | Abierto (decisión) |
| A-04 | Cálculo por archivo: sin encabezado; lat/lon intercambiadas | pierde un punto; sin aviso | Abierto (decisión) |
| O-01 | 120 orígenes cartesianos con latitud/longitud errada | 131 m a más de 100 km | **Cerrado** (677308a) |
| O-02 | Orígenes con el mismo nombre en las listas | 7 m entre dos «Medellín» | **Cerrado** (a46e3b8) |
| O-03 | 10 pares Bogotá/MAGNA aún con separación anómala | 0,98 a 24,8 km | Abierto (contrastar con el IGAC) |
| O-04 | Orígenes de Medellín con falsos de convenciones mezcladas | 1 000 000 m en norte | Abierto (contrastar con el IGAC) |
| I-01 | Entrada: «2.640» se lee como 2,64 | factor 1000 | Abierto (ambigüedad documentada) |

Parte B en 0dc1c9c: **24 comprobaciones conformes, 10 hallazgos abiertos, 4 corregidos**.
Parte B en 1.3.0: **25 conformes, 9 hallazgos abiertos, 3 corregidos, 0 inesperados** (ITRF I-01 a I-04 contra
el modelo de 14 parámetros).

Corregido además, sin cambiar resultados (medido con el golden idéntico): una sola conexión
a la base y grillas en memoria (10 000 conversiones de 5,5 s a 0,09 s); librerías sin uso y
recursos de internet retirados; `math.inv` local en lugar de math.js de un CDN.

Líneas de código referidas a 0dc1c9c.

---

## A. Cerrados

### H-06 · Problema directo: dos errores de fórmula (hasta 0,35 m) — CERRADO
- **Dónde estaba**: `src/controller/calculo_geodesico.js`, coeficiente B y diferencia de longitud L.
- **Qué era** (leído):
  1. Coeficiente B con `(320 − 175·u²)`, que es el último factor del coeficiente **A**.
     Vincenty (1975) da `B = u²/1024·{256 + u²[−128 + u²(74 − 47u²)]}`. El PDF §5.1
     repite el mismo `320 − 175u`: el **PDF sigue con esa errata**.
  2. En L, los paréntesis multiplicaban `(cos 2σm + C·cos σ)` por `(−1 + 2cos² 2σm)`;
     la fórmula es `cos 2σm + C·cos σ·(−1 + 2cos² 2σm)`.
- **Medido en la versión publicada** (posición de P2 frente a Vincenty independiente / cierre con el inverso):

  | Salida | Acimut | Distancia | Error de posición | Cierre directo→inverso |
  |---|---:|---:|---:|---:|
  | Bogotá | 45° | 1 km | 0,0001 m | 0,0001 m |
  | Bogotá | 135° | 50 km | 0,0049 m | 0,0037 m |
  | Bogotá | 225° | 250 km | 0,0186 m | 0,0142 m |
  | Bogotá | 315,5° | 250 km | 0,0345 m | 0,0254 m |
  | Bogotá | 0° | 1000 km | 0,0695 m | 0,0694 m |
  | Leticia | 200° | 500 km | 0,0575 m | 0,0398 m |
  | Cartagena | 300° | 750 km | **0,3511 m** | 0,3081 m |

- **Corrección** (0b946f2, líneas 56 y 129): medido ahora 8·10⁻⁹ m frente a Vincenty y
  0,07 mm de cierre. El problema inverso no se tocó (ya coincidía a 0,07 mm).
- 22 valores del golden cambiaron al valor corregido; otros 11 se mueven menos que la
  tolerancia (máximo 9,4·10⁻¹⁰°).

### H-07 · Problema directo: acimut inverso α21 errado en 180° hacia el oeste — CERRADO
- **Qué era** (leído): α21 con `Math.atan` (pierde el cuadrante) y una regla de ajuste que
  solo acertaba con acimut de salida entre 0° y 180°.
- **Medido en la versión publicada**: Bogotá, 225°, 250 km → 224,894665° (correcto 44,894665°).
- **Corrección** (0b946f2, línea 137): `Math.atan2` más 180°, normalizado a [0°, 360°).
  Medido: coincide a 3·10⁻¹⁴° en los cuatro cuadrantes. Con acimut de salida 180° el
  resultado pasa de 360° a 0°.

### H-12 · ITRF1993 → ITRF2014 sin las rotaciones Rx y Ry (≈ 12 cm) — CERRADO
- **Qué era** (leído): la nota del PDF (§8) pide Rx = 2,81; Ry = 3,38; Rz = −0,40 para
  ITRF1993; el código tenía `rx: 0, ry: 0`.
- **Corrección** (733a137, `src/nucleo/itrf.js:12`): medido 10⁻⁹ m frente a Helmert con
  Rx y Ry (antes 0,118 m). 50 valores del golden cambiaron al valor corregido.
- **Supuesto**: los valores son los de la nota del PDF; no se descargaron las tablas del IERS.
- De paso, las etiquetas de `INDIVIDUAL_ITRF.js:76-78` ya dicen «mas» y no «× 10⁻⁹ rad».

### O-01 · 120 orígenes cartesianos con latitud o longitud errada — CERRADO
- **Qué era**: 119 orígenes del datum Bogotá y 1 de MAGNA-SIRGAS tenían la latitud o la
  longitud inconsistente con su propio falso norte y este (auditoría en
  `docs/origenes-cartograficos.md`, 677308a).
- **Medido aquí, por un camino independiente** (`tools/comparar_origenes.js`): en las dos
  versiones hay 3216 orígenes y solo cambian `latitud` y `longitud` de esos 120. Para un
  punto a 3 km del origen, la plana cartesiana se movía entre 131 m y más de 100 km
  (mediana 1,2 km; 63 casos por encima de 1 km; el peor, Algeciras, con la longitud
  desplazada 16 750 km).
- **Comprobación cruzada** (medido): cada origen Bogotá tiene su gemelo MAGNA en `id + 1`
  y la separación entre ambos es el desplazamiento de datum (mediana 477 m: 298 m en
  norte, −373 m en este). En la versión publicada 103 de 1608 pares quedaban fuera de
  100–700 m; en 0dc1c9c quedan 10 (ver O-03).
- **El golden no lo veía**: sus diez orígenes de prueba no estaban entre los 120. Por eso
  la parte A sale sin diferencias aunque la base cambió. La regresión de esos datos la
  cubre `test/origenes.test.js` del repositorio.

### O-02 · Orígenes distintos con el mismo nombre — CERRADO
- **Medido**: en MAGNA-SIRGAS había 13 nombres repetidos que cubrían 27 orígenes; en 10
  difería el falso norte o este. Para el punto GPS 1 (La Ceja), «Medellín» sin año (id 1468)
  y «Medellín 2010» (id 498) difieren 7,125 m en norte y 2,207 m en este.
- **Corrección** (a46e3b8): las listas añaden norte, plano e id cuando el nombre se repite,
  y la carga por archivo ya no elige al azar.

---

## B. Abiertos que afectan el resultado en centímetros o más

### H-05 · Nivelación GNSS: la altura final se muestra redondeada a 0,1 m
- **Dónde**: `src/view/controller/Nivelacion_gps.js:561`
  (`alturaMostrada = Math.round(avgHeight * 10) / 10`, luego se escribe con tres decimales).
- **Medido**: hasta **0,050 m** entre lo calculado y lo mostrado en los 10 casos. El PDF §4
  no menciona ningún redondeo. El ajuste en sí es correcto (N-01 a N-03).
- La comprobación N-05 lee esa línea del código: si se quita, pasa a «CORREGIDO».

### H-13 · Nivelación por perfil: ζ/N redondeada a 0,1 m y error de cierre sin tolerancia
- **Dónde**: `src/class/nivelacionPerfil.js`, `calcularPerfilNivelacionMagna5` (`redondearDecimales(..., 1)` sobre la ondulación de cada punto y de las bases).
- **Redondeo**: se hace por compatibilidad con MAGNA-SIRGAS 5. Con QGeoidCOL2023 desperdicia la precisión del modelo y puede introducir saltos de hasta 0,1 m en el incremento entre dos puntos vecinos.
- **Tolerancia**: el error de cierre se reparte por partes iguales entre los tramos sea cual sea su tamaño. En una prueba con dos bases de la red en Bogotá separadas 2,371 km y puntos sintéticos, la app aceptó un cierre de −1,060 m sin ningún aviso.
- **Pendiente**: decidir (1) si se mantiene la compatibilidad con MAGNA 5 en el redondeo y (2) el criterio de tolerancia del cierre (mm·√km o umbral fijo). Registrado el 2026-11-13; aplazado por decisión de Michael.

### H-10 · Cambio de época: individual y masivo dan resultados distintos, y el individual no es reversible
- **Medido**: con los mismos datos difieren hasta **0,029 m** (Pasto, 1998-05-01 →
  2018-01-01); coinciden a 10⁻⁹ m cuando interviene un solo modelo. Ida y vuelta con el
  individual en Antioquia: no cierra por **0,021 m** (2010 ↔ 2018).
- **Causa** (leído): cada módulo tiene su tabla de vigencias y su regla para solapes y
  huecos (`src/nucleo/epoca.js:48-54` y `obtenerModelosAplicables`;
  `src/view/controller/cambio_epoca_masivo.js:476` y `construirTramosModelos`, línea 647).
  El masivo rellena los huecos con VEMOS2003; el individual los omite.
- El PDF §7 solo dice «de forma secuencial»; no define qué hacer con solapes
  (2014-01-01 a 2015-04-11; 2000-01-02 a 2001-04-14) ni con huecos
  (2009-07-01 a 2010-03-13; 2017-01-29 a 2017-01-31). Hace falta la regla oficial.

### H-11 · ITRF: tabla estática, sin tasas ni época — CERRADO (1.3.0)
- **Qué era** (leído y medido): el código usaba una tabla fija hacia ITRF2014 (sin tasas ni
  época de la coordenada) y el PDF anterior titulaba Rz en ×10⁻⁹ rad con la matriz de signos
  opuestos. Leyendo ese PDF al pie de la letra el resultado cambiaba hasta 0,015 m.
- **Corrección** (097adf5, `src/nucleo/itrf.js`): Helmert de 14 parámetros de la **Tabla 2 del
  artículo 7.0.1** (§8): ITRF2020 → ITRFn, t₀ = 2015,0, p(t) = p(t₀) + ṗ·(t − t₀), convención de
  vector de posición del IERS, 14 soluciones (ITRF1988 a ITRF2020), cualquier par vía ITRF2020.
- **Verificado** (medido): los 13 juegos de parámetros y tasas, uno por uno contra el texto del
  artículo (`test/fundamento.test.js`); el ejemplo resuelto §8.1 (ITRF2020 → ITRF1993 en 2026,25)
  se reproduce al 0,000 mm; Helmert independiente con inversa iterativa (parte B, I-02) a
  < 10⁻⁶ m en 2010,0, 2018,0 y 2026,25; ida y vuelta entre los 14 × 14 pares: 0,003 µm.
- **Cambio frente a la tabla anterior** (medido en Bogotá, 22 pares): en 2010,0 difiere 0,6 mm de
  media (máx. 1,1 mm); en 2018,0, 19,1 mm (máx. 28,2 mm, ITRF1992 → ITRF2014); en 2026,0, 38,2 mm
  (máx. 56,4 mm). La tabla anterior equivalía al modelo nuevo en 2010,0.
- **Golden**: `tests/golden/itrf.json` se regeneró a época 2018,0 con una nota en su `meta`; se
  retiraron de `correcciones.json` las 50 correcciones de H-12 (ya no aplican).
- **Supuesto**: los valores coinciden con la tabla del IERS para ITRF2020 según lo recordado; no
  se descargó la tabla del IERS. Pendiente documental: el resumen del artículo 7.0.1 (línea 77
  del texto) aún dice «Helmert de 7 parámetros».

### H-03 · Plana cartesiana: el norte usa ρ del origen, el PDF define ρ en la latitud media
- **Dónde**: `src/controller/conversion_coordenadas.js:489`.
- **Medido**: la lectura literal del PDF §2.3.3 difiere del código hasta **0,011 m** en los
  10 casos (puntos a 2–13 km del origen). El cierre ida y vuelta del programa es 0,26 mm.
- **Supuesto**: la fórmula del PDF pierde símbolos al extraer el texto. Antes de tocar nada
  conviene confirmarla con el autor. Un comentario del código dice que la forma actual se
  eligió «por compatibilidad numérica con CALGEO».

---

## C. Abiertos submilimétricos o documentales

### H-02 · UTM → φ,λ aplica un corrimiento fijo de 2,5 mm que el PDF no menciona
- **Dónde**: `src/controller/conversion_coordenadas.js:111` (`CORRECCION_ESTE_COMPAT_CALGEO15_M`).
- **Medido**: φ,λ → UTM → φ,λ no cierra por **2,504 mm** en longitud. En Origen Nacional y
  Gauss-Krüger el cierre es 0,0004 mm. Es deliberado y está acotado a UTM.

### H-08 · Velocidades Vx, Vy, Vz: el procedimiento del PDF no es una rotación rigurosa
- **Dónde**: `src/nucleo/epoca.js:196`, `src/view/controller/velocidades.js:653`,
  `velocidades_masivo.js:653`, `cambio_epoca_masivo.js:637` (y la línea anterior en cada uno).
- **Qué** (leído): `sn` usa la longitud de 1″ de paralelo para un desplazamiento en latitud,
  y `we` divide por cos φ cuando la distancia ya lo incluye. Es lo que dice el PDF §6.
- **Medido**: frente a la rotación rigurosa, hasta **0,27 mm/año** (Cartagena); en 20 años,
  ≈ 5 mm. V_SN y V_WE coinciden con el PDF a 10⁻¹³ m/año.

### H-09 · Vigencias de VEMOS distintas a la Tabla 1 del PDF
- **Leído y comprobado por programa** (`src/nucleo/epoca.js:49` y `:53`): VEMOS2022 sin
  fecha final (PDF: 2022-04-30); VEMOS2003 sin fecha inicial y hasta 1999-12-31
  (PDF: 1995-05-01 a 2001-04-14).

### H-04 · Haversine con R = 6371 km; el PDF dice R = 6 378 137 m
- **Dónde**: `Nivelacion_gps.js:205`, `NIV_GNSS_PER.js:1073`, `src/class/nivelacionPerfil.js:20`.
- **Medido**: distancias un **0,112 %** menores. No cambia el orden de los 40 puntos más
  cercanos ni las fracciones del perfil; solo la distancia que se muestra.

### H-01 · Arco de meridiano: signo del término en sen 8φ
- **Dónde**: `src/controller/conversion_coordenadas.js:20`, `src/controller/origen.js:28`; PDF §2.1.3.
- **Qué** (leído): la serie de Helmert alterna signos (−, +, −, **+**); el programa y el PDF
  suman `A8 = −315(n⁴ − n⁵)/512`. **Código = PDF ≠ Helmert.**
- **Medido**: N0 difiere del arco riguroso 0,033 a 0,038 mm; las coordenadas, hasta 0,063 mm.

### Erratas del PDF que no afectan al código
- §5.1, coeficiente B del directo: `320 − 175u` (ver H-06; el código ya está corregido).
- §5.2, coeficiente B del inverso: el PDF imprime `123`; el código usa `128`, que es lo correcto.
- §1: dice que la ondulación usa solo GEOCOL2004; §3 y el programa incluyen QGeoidCOL2023.

---

## D. Cálculo por archivo (Conversión): pendientes de decisión

Prueba de punta a punta en `tests/conversion_archivo.test.js` (35 de 35 casos cumplen; estos
cinco se listan como «pendiente», no como fallo). Líneas de `src/view/conver_trans_masivo.ejs`.

- **A-01 · No había transformación de datum — PARCIALMENTE CERRADO (1.3.0).** Ahora Conversión
  (punto y archivo) transforma Bogotá ↔ MAGNA-SIRGAS con las 8 regiones del IGAC
  (`src/nucleo/datum.js`, Molodensky-Badekas de 7 parámetros). «Parcialmente» porque la
  exactitud es del orden del metro y la fuente de los parámetros no figura en el artículo (D-04).
  Texto original del hallazgo:
- **A-01 (original) · No hay transformación de datum.** Con origen BOGOTÁ y destino MAGNA-SIRGAS la
  salida es idéntica a la entrada (medido). Líneas 1128–1131: se lee con el sistema de
  origen y se proyecta con el de destino, sin nada en medio.
  `src/controller/transformacion_coordenadas.js` existe y nadie lo usa.
- **A-02 · Plantilla de curvilíneas sin columna de altura.** Curvilíneas → geocéntricas
  calcula con h = 0 sin avisar; Bogotá queda a 2 640,000 m del punto real (medido).
- **A-03 · CSV separado por comas y con coma decimal.** Cuatro de cinco filas dan ERROR,
  pero «6,12,-75,54» se lee como latitud 6 y longitud 12 y entrega un resultado sin aviso.
- **A-04 · Sin encabezado, y latitud/longitud intercambiadas dentro de rango.** El primer
  punto se toma como encabezado (5 puntos → 4 filas); una latitud de −74 calcula sin aviso.

Ya resuelto en esa vista (c107571, medido): números con puntos de miles, latitud y longitud
con 12 decimales e idénticas al individual, rechazo de latitud o longitud fuera de rango,
zona UTM sin letra, origen Gauss-Krüger en minúsculas y «O» como oeste.

---

## D-bis. Transformación de datum Bogotá ↔ MAGNA-SIRGAS (1.3.0)

Fuente de los parámetros: las 8 regiones del IGAC (R1–R8) en `src/data/Bogota/Regiones.geojson` y
`src/data/Magna/Regiones.geojson`, iguales a la tabla `regiones` de la base y al
`magna5_regiones_transformacion.json` de la versión 7.0.1 del equipo de geodesia (medido por la
sesión de pruebas). La transformación **no figura en el artículo 7.0.1**. Cifras reproducibles con
`node tools/comparar_datum_701.js --json <json de la 7.0.1>` (malla de 0,25°, 2514 puntos dentro de
los polígonos).

### D-01 · Región por rectángulos en la 7.0.1 — CERRADO
- **Qué** (leído): la 7.0.1 elige la primera región cuyo rectángulo (bbox) contiene el punto, en el
  orden R8, R7, R6, R4, R5, R2, R1, R3. Los rectángulos son el contorno del polígono continental de
  cada región en datum MAGNA.
- **Medido**: frente a los polígonos, el 5,9 % de la malla cae en otra región (diferencia media
  16,0 m, máxima 45,6 m); en los 1603 orígenes de la base, 315 (R4→R8: 271; R5→R8: 41; sesión de
  pruebas). Los polígonos del IGAC **no se solapan** (`test/datum.test.js`, ningún punto en dos
  regiones en ninguno de los dos datums).
- **Regla**: región = polígono que contiene el punto en su datum de partida.

### D-02 · Puntos fuera de las regiones — CERRADO
- **Medido**: San Andrés y Providencia caen en el polígono de **R2** (multipolígono con las islas);
  en la 7.0.1 no caen en ningún rectángulo y su código lanza error (5 orígenes de la base). El 26 %
  de la malla queda dentro de un polígono pero fuera de todos los rectángulos, en buena parte zona
  marítima que los polígonos sí cubren.
- **Regla**: fuera de todo polígono se usa la región del polígono más cercano y la pantalla (y la
  columna del archivo) dice que el punto está fuera y a qué distancia, con menor precisión. A más de
  **100 km** de todas las regiones (p. ej. 20°, −60°, a 1086 km) no se transforma: «solo aplica en
  Colombia». Entradas no numéricas o fuera de rango dan un error claro (antes, fallo interno; sesión de
  pruebas). El umbral de 100 km es una decisión pendiente de confirmar.

### D-03 · `deltaGrid` (DeltaLat/DeltaLon por región) — DECIDIDO, no se usa
- **Medido**: el corrimiento constante se aparta de la transformación de 7 parámetros entre 3,1 m
  (R4) y 20,3 m (R6) de media, hasta 45,3 m. No hay un control independiente que diga cuál es mejor:
  **supuesto** (sesión de pruebas) que los «gemelos» Bogotá/MAGNA de la base se generaron con los
  parámetros de R1 para todo el país (1394 de 1608 se reproducen a < 0,5 m con R1, solo ~80 con su
  propia región), así que no sirven como control. Se usa la transformación de 7 parámetros, el
  método regional del IGAC. Pendiente: confirmación de Michael / geodesia.

### D-04 · Precisión y fuente — ABIERTO (documental)
- La exactitud de una transformación regional de 7 parámetros es del orden del metro, no
  centimétrica; la app lo dice junto a la región usada. No se encontró en el artículo 7.0.1 ni en
  el repositorio la fuente oficial de los parámetros ni su exactitud declarada.
- **Altura transformada** (medido por la sesión de pruebas): Bogotá Δh +2,49 m; Leticia **+84,8 m**
  (lejos del centro de R8). Solo es válida si la altura de partida es elipsoidal en su datum; en
  datum Bogotá suele ser ortométrica (supuesto). La pantalla lo advierte; Michael decide si mostrarla.
- **Altura omitida** (relacionado con A-02, medido): omitir h (2640 m en Bogotá) mueve el resultado
  horizontal 0,20 m; en la costa (h ≈ 5 m), 0,1 mm. La plantilla por archivo debería pedir h.

### D-05 · Inversa con la rotación transpuesta en la 7.0.1 — CERRADO
- **Medido**: invertir la rotación con la transpuesta (primer orden) da una ida y vuelta Bogotá →
  MAGNA → Bogotá de hasta 12,4 mm en la malla (2,4 mm en los orígenes); con la inversa exacta,
  0,00 mm. El sentido Bogotá → MAGNA no cambia.

## D-ter. Cotejo completo con el instalador 7.0.1 (2026-11-25)

Michael pidió que todos los cálculos coincidan con la 7.0.1 y que se conserven las cuatro
correcciones (Vincenty, 120 orígenes, región por polígono, inversa exacta). Se extrajo el
`app.asar` del instalador `Magna Sirgas Pro 7.0.1-x64.exe` (mismo código que el zip del 18-nov).

- **Núcleo (medido):** `tests/run.js --src <7.0.1>` da 758 + 132 + 1470 + 504 + 250 valores
  idénticos bit a bit en conversión, ondulación, nivelación, velocidades y cambio de época;
  Vincenty difiere solo en las 22 correcciones aprobadas. ITRF: 21 168 valores idénticos bit a
  bit (14 × 14 pares, 9 épocas de 1988 a 2035, 4 puntos) y la misma fecha → época decimal.
- **Conversión, pantalla (medido):** `tools/comparar_conversion_701.js` carga el `conver_trans.js`
  de cada versión con un DOM simulado: 200 puntos (ciudades, islas, Nevado del Ruiz y una malla),
  7 × 7 tipos y 4 combinaciones de datum: 24 110 casos, 60 774 valores, **0 diferencias** al
  último decimal mostrado; 222 combinaciones con los mismos campos de altura.
  `tools/cotejar_apps_701.js` repite una muestra en las dos apps reales abiertas en Electron:
  216 de 216 valores iguales en pantalla.
- **Lectura de números:** `parseNumero` y `parseNumeroFlexible` de la 7.0.1 leen igual 28 textos
  de prueba con los dos separadores. La notación científica (`1e3`) se agregó como en la 7.0.1.

### D-06 · Altura al cambiar de datum — DECIDIDO (opcional)
- **Medido:** la 7.0.1 no pide h en Bogotá ↔ MAGNA y calcula con h = 0. Con la h real, el
  resultado horizontal cambia: Tunja 47,5 cm (R4, 2 810 m), Bogotá 20,3 cm, Pasto 9,9 cm,
  Cali 7,3 cm, Medellín 0,7 cm, Barranquilla 0,0 cm; máximo 0,90 m (R4, 5 300 m).
- **Decisión de Michael (2026-11-25):** con datums distintos se ofrece «Altura elipsoidal (m),
  opcional». Vacía da h = 0, el mismo resultado que la 7.0.1.

### D-07 · Geocéntricas → geográficas: la 7.0.1 deja h vacía — se muestra aquí
- **Medido:** la 7.0.1 muestra el campo de altura de destino pero no lo llena (su camino
  centralizado no escribe h en geográficas). Aquí se muestra la h calculada, como en la 1.0.0.

### D-08 · Plantillas «Norte, Este» con lectura por posición en la 7.0.1 — no se copia
- **Leído:** la 7.0.1 cambió `plantilla_cartesiana.js` a «ID, Norte, Este», pero Cambio de época
  y Ondulación por archivo siguen leyendo la columna 1 como Este y la 2 como Norte. Quien llene
  la plantilla de la 7.0.1 en esos módulos obtiene norte y este cruzados.
- **Aquí:** esos módulos conservan la plantilla «ID, X, Y» (Este, Norte), coherente con su lectura.
  Conversión por archivo lee Norte y Este **por encabezado** (Este/E/X, Norte/N/Y) como la 7.0.1,
  así que acepta las dos plantillas (`tests/conversion_archivo.test.js`).

### D-09 · ITRF: pares de destino restringidos en la 7.0.1
- **Leído:** la 7.0.1 solo ofrece destino ITRF2014 o ITRF2020 (y 2014 ↔ 2020). Aquí se ofrece
  cualquier par; los pares comunes dan el mismo valor bit a bit. La época por defecto se igualó:
  fecha 01/01/2015 → 2015,0 (antes 2018,0).

## D-quater. Versión del 1-dic-2026 (`MAGNA_01_DICIEMBRE.zip`, sigue llamándose 7.0.1)

El instalador y el zip portátil traen el mismo `app.asar` (SHA-256 `5bc5eab5…`). Frente a la
7.0.1 del 18-nov cambian 13 archivos, todos de interfaz o de captura: ningún archivo de
cálculo, ni la base `.db3`, ni las rejillas.

- **Medido, cálculos:** `tests/run.js --src` da lo mismo que con la 7.0.1 del 18-nov (todos los
  módulos idénticos bit a bit; ITRF igual salvo la tabla de parámetros, que cambió de forma).
  `tools/comparar_conversion_701.js`, 200 puntos: 0 diferencias en 60 774 valores, 222 de 222
  combinaciones de campos. `tools/cotejar_apps_701.js` en las dos apps reales: 216 de 216.
- **Nuevo e integrado:** entrada rápida sexagesimal (`43556,7 N`, `4 35 56,7 N`, `4°35′56,7″N`,
  `4:35:56,7 N`), un solo separador decimal al escribir a mano, botón «Copiar» de resultados
  para Excel y el nuevo aviso legal. El lector de la entrada rápida y el filtro son el código de
  la 7.0.1 sin cambios (`test/entrada_rapida.test.js --ref`, 62 de 62 iguales). De punta a punta
  (entrada rápida → Calcular en Conversión), 5 de 5 puntos dan el mismo resultado en las dos apps.

### D-10 · Entrada rápida rechaza todo en Ondulación, Velocidades y Nivelación GPS — corregido aquí
- **Medido en la app de la 7.0.1:** cualquier entrada muestra «Los grados deben estar entre 0 y 0».
  Los campos de grados de esas pantallas no tienen atributo `max`; `Number(degree.max)` da 0.
- **Aquí:** sin `max`, el límite sale del campo (latitud 90, longitud 180).

### D-11 · Entrada no válida deja el punto anterior en los campos — corregido aquí
- **Medido:** en la 7.0.1, tras «4 35 56,7 N», escribir «95 0 0 N» muestra el error pero deja
  4° 35′ 56,7″ en los campos, y «Calcular» usa ese punto. Al teclear carácter por carácter puede
  quedar el valor de una pulsación intermedia.
- **Aquí:** con una entrada no válida se vacían grados, minutos y segundos.

### D-12 · El filtro de números borra letras en campos de texto — corregido aquí
- **Medido en la app de la 7.0.1:** «Origen Tunja 2» en Detalle de Orígenes cartesianos queda «2»;
  «Pilastra norte» en Descripción queda vacío; «B18-CW-5» en el buscador de bases de Nivelación
  por perfil queda «185». El filtro se aplica por clase (`ocu-input`, `niv-input`) y esos campos de
  texto la comparten.
- **Aquí:** se excluyen por id (nombre, detalle, descripción, buscar, fecha), como ya hacía
  `src/js/pegado.js`. Medido en este repositorio: los tres textos quedan intactos.

### D-13 · Grados decimales en la entrada rápida dejan Conversión sin calcular en la 7.0.1
- **Medido:** «4.5 N» / «74.25 O» se aceptan (4,5° en el campo de grados, minutos y segundos
  vacíos). En la 7.0.1, «Calcular» falla con «Invalid LatLng object: (NaN, NaN)» y el siguiente
  punto válido tampoco da resultado. Aquí se avisa «Faltan datos de partida…» y el siguiente punto
  se calcula. No se cambió el lector para mantenerlo igual al de la 7.0.1; queda para decidir si
  la entrada rápida debe rechazar grados con decimales.

### D-14 · Un solo separador al escribir: «1.584.218,035» queda «1.584218035»
- **Medido en las dos apps:** al teclear, el segundo separador se descarta, así que un número
  escrito con puntos de miles se lee como 1,58… La 7.0.1 lo hace a propósito («no acepta 4,5,6
  ni 1..2») y se integró igual. Al **pegar**, `src/js/pegado.js` sigue quitando los miles
  («1.584.218,035» → 1584218,035), así que el caso solo afecta a lo escrito tecla por tecla, y
  se ve en pantalla. También se descarta la notación científica escrita a mano («1e-3» → «13»).

### D-15 · Botón «Copiar»: la 7.0.1 copia el texto tal como se ve
- **Leído:** la 7.0.1 copia `field.value`. Aquí los resultados se muestran con miles y decimales
  agrupados (espacio fino), así que el botón pasa por la copia limpia de la app
  (`window.copiarParaExcel`): «2 066 392.369 587» se copia «2066392.369587». En los resúmenes
  «en todos los sistemas», cada columna lleva el sistema delante («Origen Nacional (CTM-12) ·
  Norte (m)») para no repetir «Norte (m)» tres veces.

## E. Orígenes cartesianos: pendientes de contrastar con el IGAC

### O-03 · Diez pares Bogotá/MAGNA con separación anómala
Medido en 0dc1c9c (separación esperada ≈ 477 m; estos pares quedan fuera de 100–700 m):

| Ids (Bogotá/MAGNA) | Origen | Diferencia norte | Diferencia este |
|---|---|---:|---:|
| 2655 / 2656 | Córdoba - Cereté | 300 m | −24 762 m |
| 1973 / 1974 | San Andrés | 301 m | −22 990 m |
| 1875 / 1876 | Magdalena - Santa Marta | 301 m | −11 495 m |
| 2473 / 2474 | Cundinamarca - Fusagasugá 2008 | 3 154 m | −377 m |
| 109 / 110 | Valle del Cauca - Cali 1973 | 306 m | −2 225 m |
| 2557 / 2558 | Antioquia - Apartadó 2003 | 1 286 m | 1 370 m |
| 1819 / 1820 | La Guajira - Riohacha | 302 m | −1 751 m |
| 1695 / 1696 | Caldas - Manizales | 305 m | 1 199 m |
| 1493 / 1494 | Atlántico - Sabanagrande 2003 | 982 m | −250 m |
| 1497 / 1498 | Atlántico - Santo Tomás 2003 | 982 m | −250 m |

La auditoría del repositorio (`docs/origenes-cartograficos.md`, F-4) lista 13 pares
pendientes con su propio criterio; ambos recuentos señalan el mismo tipo de problema.
**Supuesto**: son errores de digitación en la latitud o la longitud de uno de los dos; no
se puede saber cuál sin la ficha oficial.

### O-04 · Medellín: falsos de convenciones mezcladas
Leído en la base (MAGNA-SIRGAS; los gemelos del datum Bogotá repiten el patrón):

| Id | Origen | Falso norte | Falso este |
|---|---|---:|---:|
| 1468 | Medellín (sin año) | 1 180 809,750 | 835 376,440 |
| 112, 2274 | Medellín 1998, 2004 | 180 809,750 | 35 376,440 |
| 1706 | Medellín 1982 | 180 809,748 | 835 376,445 |
| 1704 | Medellín (Dátum Nutibara) | 180 722,209 | 835 703,186 |

Hay dos convenciones coherentes (con y sin el 1 000 000 en norte y el 800 000 en este) y
dos orígenes, 1704 y 1706, que mezclan norte «corto» con este «largo». Medido: el punto
Nutibara (id 1704) calculado en el sistema del id 1468 da N ≈ 1 180 723 y E ≈ 835 703, es
decir, su falso este cuadra con la convención larga y su falso norte con la corta.
**Supuesto**: al norte de 1704 y de 1706 le falta 1 000 000; puede ser también un sistema
histórico real. Contrastar con la ficha del IGAC antes de tocarlo.

---

## F. Entrada de datos

### I-01 · «2.640» se lee como 2,64
`parseNumero` (`src/class/formato.js`) toma un único punto seguido de tres cifras como
decimal: «1.584» y «1,584» dan 1,584; «1.584.218» da 1 584 218 (medido,
`tests/ingreso.test.js`, 49 de 49 casos). Quien pegue una altura con punto de miles y sin
decimales (2.640 por 2640 m) obtiene 2,64 m sin aviso. Es una ambigüedad documentada en el
código; la alternativa sería avisar cuando el valor no es verosímil para el campo.

---

## G. Lo que coincide (medido en 0dc1c9c)

| Módulo | Comprobación | Resultado |
|---|---|---|
| Conversión | Parámetros de ON y de los 12 orígenes GK frente al PDF | 2·10⁻⁷ (redondeo de la BD) |
| Conversión | Directa ON/UTM/GK en su huso frente a Krüger independiente | 0,063 mm |
| Conversión | Cierre ida y vuelta ON y GK | 0,0004 mm |
| Conversión | Geocéntricas frente a fórmula cerrada; cierre | 0,0005 mm; 0,0004 mm |
| Conversión | Cierre plana cartesiana | 0,26 mm |
| Ondulación | Bilineal GEOCOL2004 y QGeoidCOL2023 frente a la fórmula del PDF | 4·10⁻¹⁵ m |
| Ondulación | `controller/geoide.js` frente al módulo Ondulación | 0 |
| Nivelación | Restricción B·L̂ = C, vector V y promedio final | < 10⁻¹² m |
| Geodésico | Inverso: distancia y acimutes frente a Vincenty | 0,07 mm; 10⁻¹³ ° |
| Geodésico | Directo: posición y acimut inverso frente a Vincenty | 8·10⁻⁹ m; 3·10⁻¹⁴ ° |
| Velocidades | IDW con distancias geodésicas (5 modelos × 5 puntos) | 6·10⁻¹⁴ m/año |
| Cambio de época | P′ = P + V·Δt con un solo modelo | 0 |
| ITRF | 12 juegos de parámetros frente a la Tabla 2; cierre 2014→2020→2014 | idénticos; 0 |
| ITRF | ITRF1993 con Rx y Ry frente a Helmert independiente | 10⁻⁹ m |

Fuera de su huso, Gauss-Krüger se degrada como es de esperar en una serie en Δλ: 13 cm con
Δλ = 13° (Leticia en el origen Insular). No es un error; queda como dato (C-04).

El punto GPS 1 de la planilla (ALT GEOCOL2004 con N = 27,117) **no se pudo reproducir**: con
sus coordenadas la grilla da 27,4207 y 27,117 queda por debajo del menor de los cuatro nodos
de la celda. Se descartaron pesos cambiados, grilla corrida y coordenadas en datum Bogotá.

---

## H. Dependencias del DOM que impiden probar el núcleo directamente

Las pruebas las sortean cargando las vistas en un contexto `vm` con un DOM ficticio
(`tests/lib/cargar.js`). Ya separado: cambio de época individual (`src/nucleo/epoca.js`) e
ITRF (`src/nucleo/itrf.js`). Queda (leído en 0dc1c9c):

| Archivo | Línea | Qué pasa |
|---|---:|---|
| `src/view/controller/Nivelacion_gps.js` | 4 | Todo el ajuste (Haversine, interpolación, diferencias, mínimos cuadrados) vive dentro del cierre de `DOMContentLoaded`. La prueba inyecta una exportación en memoria. |
| `src/view/controller/Nivelacion_gps.js` | 969 | `math.inv` ya es local (`src/js/matriz.js`); las pruebas usan la misma inversa (diferencia 0 en 200 matrices). |
| `src/view/controller/ondulacion.js` | 436–437 | `cabecero()` lee el modelo de `#modelo-grilla` y la grilla con `fetch`; `ondulacion_geoidal` llama a `alert()`. |
| `src/view/controller/velocidades.js` | 307–309 | El modelo se lee del DOM si no se pasa; la grilla llega por `fetch`. |
| `src/view/controller/velocidades_masivo.js` | 21 | Todo dentro de `DOMContentLoaded`. |
| `src/view/controller/ondulacion_masivo.js` | 21 | Todo dentro de `DOMContentLoaded`. |
| `src/view/controller/cambio_epoca_masivo.js` | 20 | Todo dentro de `DOMContentLoaded`; duplica el cálculo del individual con otra tabla de vigencias (ver H-10). |
| `src/view/controller/NIV_GNSS_PER.js` | 167 | Interpolación bilineal y lectura de grilla propias, ligadas a `fetch` y al DOM. |

El mismo cálculo sigue copiado en varios sitios (contado con `grep` en la versión
publicada): interpolación bilineal en 6 archivos, Vincenty inverso en 5, φ,λ,h → X,Y,Z en 5.
Mientras sigan duplicados, un arreglo en uno no llega a los demás; el golden cubre los que
usa cada módulo.
