# Red de seguridad numérica — MAGNA-SIRGAS PRO 7

Comprueba que los cambios de interfaz, formato o estructura **no alteran ningún
resultado numérico** respecto a la versión publicada 1.0.0, y contrasta cada módulo
con el Fundamento Matemático y con una implementación independiente.

Corre con Node (22.5 o superior), sin Electron, sin DOM y sin instalar nada:

```bash
node tests/run.js
```

Por defecto prueba el `src/` que está junto a `tests/`. Con `--src <carpeta>` prueba otro
árbol sin escribir nada en él (así se usa desde la copia de trabajo `MagnaPro7-pruebas`
contra el repositorio de la app); `--src` vale igual en las demás pruebas.

**Correcciones aprobadas.** El golden es siempre la versión publicada. Cuando Michael
decide corregir un error de cálculo, el valor nuevo se anota en
`tests/golden/correcciones.json` y la prueba acepta el valor publicado o el corregido;
cualquier otro cambio sigue saliendo como diferencia. Hoy hay 72: problema directo
(22) e ITRF1993 (50).

Código de salida 0 = todo dentro de tolerancia; 1 = algún resultado cambió; 2 = error.

Otras formas de uso:

| Orden | Para qué |
|---|---|
| `node tests/run.js --solo conversion` | Un solo módulo: `conversion`, `ondulacion`, `nivelacion`, `geodesico`, `velocidades`, `cambio_epoca`, `itrf` |
| `node tests/run.js --sin-literatura` | Solo la regresión (parte A), ≈ 3 s |
| `node tests/run.js --todo` | Lista también lo que difiere dentro de tolerancia |
| `node tests/run.js --estricto` | Falla también si cambia el estado de una comprobación de la parte B |
| `node tests/rendimiento.js` | Tiempos de 10 000 puntos frente a la línea base (≈ 1–2 min) |
| `node tests/rendimiento.js --escribir` | Lo mismo y reescribe `tests/rendimiento.md` |
| `node tests/conversion_archivo.test.js` | Conversión por archivo, de punta a punta: carga un archivo simulado, pulsa Calcular y compara con el individual |
| `node tests/planilla.test.js` | Formato de la copia a la planilla de Excel (`src/js/planilla.js`) |
| `node tests/ingreso.test.js` | Lectura de lo que se escribe o se pega: números, sexagesimales, hemisferios |
| `node tools/comparar_origenes.js --antes <src> --despues <src>` | Qué orígenes cartesianos cambiaron entre dos versiones de la base y cuánto mueven el resultado |
| `node tools/empaquetar.js --comprobar` | Revisa enlaces, exclusiones y recursos de internet sin construir nada |
| `node tools/probar_paquete.js --exe <ruta> [--ancho 683 --alto 768]` | Abre el paquete con un perfil aislado, recorre las 15 pantallas y mide desbordes |
| `node tools/generar_golden.js --ref <commit>` | Regenera el golden desde el código de la versión base 1.0.0 (solo si cambian los casos; ver nota abajo) |

## Qué hay

| Archivo | Contenido |
|---|---|
| `tests/run.js` | Ejecutor: parte A (regresión contra el golden) y parte B (literatura) |
| `tests/golden/*.json` | Conjunto dorado: 3 837 valores crudos de la versión publicada, uno por módulo |
| `tests/golden/rendimiento_base.json` | Tiempos de la versión publicada |
| `tests/lib/casos.js` | Puntos, casos y tolerancias |
| `tests/lib/cargar.js` | Carga el código de la app sin DOM (contexto `vm` con DOM ficticio) |
| `tests/lib/referencia.js` | Implementaciones independientes de la literatura (no usan `src/`) |
| `tests/lib/literatura.js` | Las 38 comprobaciones de la parte B |
| `tests/golden/correcciones.json` | Valores corregidos por decisión de Michael (72: problema directo e ITRF1993) |
| `tests/conversion_archivo.test.js`, `planilla.test.js`, `ingreso.test.js` | Pruebas de entrada y salida de datos (no de fórmulas) |
| `tests/lib/compat/sqlite3/` | Adaptador `sqlite3` → `node:sqlite`, solo para poder ejecutar la versión base |
| `tests/HALLAZGOS.md` | Discrepancias encontradas, con caso y números |
| `tests/rendimiento.md` | Línea base de tiempos |
| `tools/generar_golden.js` | Extrae `src/` de la versión base 1.0.0 a una carpeta temporal y regenera el golden |

## Puntos de prueba

| Clave | φ | λ | h (m) | Lugar |
|---|---:|---:|---:|---|
| `bogota` | 4,5981 | −74,0761 | 2640 | Bogotá, Plaza de Bolívar |
| `antioquia` | 6,12 | −75,54 | 1780 | Sur del Valle de Aburrá |
| `costa` | 10,4236 | −75,5253 | 5 | Cartagena |
| `sur` | −4,2153 | −69,9406 | 80 | Leticia (hemisferio sur, UTM 19S) |
| `pasto` | 1,2136 | −77,2811 | 2527 | Pasto (origen Gauss-Krüger Oeste) |

## Parte A — qué cubre el golden

Todo son salidas del código publicado; **nada se corrigió a mano**.

| Módulo | Valores | Qué se recalcula | Funciones de la app que ejercita |
|---|---:|---|---|
| `conversion` | 758 | Los 5 puntos en los 2 datum (MAGNA-SIRGAS y Bogotá): Origen Nacional, UTM, los 6 orígenes Gauss-Krüger, geocéntricas y plana cartesiana (origen municipal más cercano), cada uno ida y vuelta; y los parámetros de los 14 orígenes | `controller/conversion_coordenadas.js`, `controller/origen.js` |
| `ondulacion` | 132 | GEOCOL2004 y QGeoidCOL2023 en los 5 puntos, un nodo exacto y un punto fuera de grilla; con los 4 nodos y las fracciones | `view/controller/ondulacion.js` |
| `nivelacion` | 1470 | Individual: 40 puntos más cercanos, 5 bases, diferencias, C, W, V, L̂ y altura, con los 2 modelos. Perfil: 2 bases y 3 objetivos, método proporcional y método MAGNA 5 | `view/controller/Nivelacion_gps.js`, `class/nivelacionPerfil.js` |
| `geodesico` | 96 | Inverso entre los 20 pares de puntos; directo en 12 casos (100 m a 1000 km, los cuatro cuadrantes) | `controller/calculo_geodesico.js` |
| `velocidades` | 504 | 5 modelos VEMOS × 6 puntos: V_SN, V_WE, Vx, Vy, Vz, nodos y distancias (incluye celdas con nodos faltantes y un nodo exacto) | `view/controller/velocidades.js` |
| `cambio_epoca` | 250 | 5 puntos × 5 pares de fechas (un modelo, varios modelos, hacia atrás y hacia adelante), en el módulo individual y en el masivo | `view/controller/Cambio_epoca.js` (hoy `nucleo/epoca.js`), `cambio_epoca_masivo.js` |
| `itrf` | 627 | Los 12 juegos de parámetros; 22 transformaciones (10 directas a ITRF2014, 10 encadenadas a ITRF2020, 2014↔2020) en los 5 puntos; vector E-N-U en Bogotá | `view/controller/itrf_transformations.js`, `INDIVIDUAL_ITRF.js` (hoy `nucleo/itrf.js`) |

Tolerancias (en `tests/lib/casos.js`, primera regla que coincide con el nombre del valor):

| Magnitud | Tolerancia |
|---|---|
| Coordenadas planas, geocéntricas, alturas, ondulación, distancias geodésicas | 1·10⁻⁶ m |
| Latitud, longitud, acimutes | 1·10⁻⁹ ° (≈ 0,1 mm) |
| Velocidades | 1·10⁻⁹ m/año |
| Distancias Haversine | 1·10⁻⁹ km |
| Parámetros y fracciones adimensionales | 1·10⁻¹² |

El informe distingue «idénticos bit a bit» de «dentro de tolerancia». Mientras no se
toque la matemática, lo esperable es que **todo** sea idéntico bit a bit; una diferencia
dentro de tolerancia ya es señal de que cambió el orden de alguna operación.

## Parte B — qué se verificó contra qué

| Módulo | Contra el PDF (fórmulas y parámetros) | Contra implementación independiente | Cierre ida y vuelta | Solo contra el código actual |
|---|---|---|---|---|
| Conversión TM (ON, GK, UTM) | Parámetros de los orígenes y N0 | Series de Krüger (otra formulación), validada con `proj4` | Sí | — |
| Geocéntricas | — | Fórmula cerrada | Sí | — |
| Plana cartesiana | Lectura literal de §2.3.3 (ambigua) | — | Sí | Valores absolutos |
| Ondulación | Fórmula bilineal de §3, paso de grilla | Bilineal propio con lector propio | — | Los valores de la grilla |
| Nivelación GNSS individual | Haversine, V = Bᵀ(BBᵀ)⁻¹W, promedio | Resolución propia del sistema | Restricción B·L̂ = C | Selección de bases |
| Nivelación por perfil | — (el PDF no lo describe) | — | — | Todo |
| Directo e inverso | Coeficientes de §5 | Vincenty (1975), validado con caso publicado | Directo → inverso | — |
| Velocidades | IDW y paso a X,Y,Z de §6 | IDW propio y rotación rigurosa | — | Los valores de las grillas VEMOS |
| Cambio de época | P′ = P + V·Δt, Tabla 1 | Recalculo con un modelo | Ida y vuelta | Regla de solapes y huecos |
| ITRF | Tabla 2 y nota de ITRF1993 | Helmert propio | 2014 → 2020 → 2014 | — |

El PDF no trae ejemplos numéricos resueltos: no hay «valor del PDF» contra el cual
comparar una coordenada. Lo que se contrasta son parámetros, coeficientes y fórmulas.

Estado en la versión publicada 1.0.0: 24 conformes y 14 hallazgos. Estado en `main`
(medido en 0dc1c9c): **24 conformes, 10 hallazgos abiertos y 4 corregidos**
(detalle en `HALLAZGOS.md`). Los hallazgos están fijados como «esperados»: uno que deja de
ocurrir sale como «CORREGIDO»; uno nuevo, o una comprobación que antes pasaba y ahora no,
sale como «¡CAMBIÓ!».

Qué significa hoy «sin diferencias» en la parte A: de 3 837 valores, 3 754 idénticos bit a
bit a la versión publicada, 72 con la corrección aprobada (22 del problema directo y 50 de
ITRF1993) y 11 del problema directo que se mueven menos que la tolerancia.
Geodésico debe mostrar siempre «63 idénticos, 11 dentro de tolerancia, 22 con la
corrección» e ITRF «577 idénticos, 50 con la corrección»; si esos números cambian, se tocó
algo más.

## Límites — lo que esta red no ve

- **La interfaz**: lectura de campos, formato en pantalla, copia a Excel, mapas. Aquí se
  prueba el motor, no lo que el usuario teclea o ve. Un error al leer un campo
  (p. ej. coma decimal) no lo detecta.
- **El pegamento de la nivelación individual**: los pasos del botón «Calcular» están
  reproducidos en `tests/lib/casos.js`; se llama a las funciones reales de la app, pero
  el orden en que el botón las encadena se copió a mano.
- **Orígenes cartesianos**: el golden usa diez orígenes (el más cercano a cada punto, en
  los dos datum). La corrección de 120 orígenes (hoy en `main`) no los toca, así que
  la parte A no la ve; esos datos los vigilan `test/origenes.test.js` y
  `tools/comparar_origenes.js`.
- **Módulos masivos de ondulación y velocidades**: solo se miden sus tiempos; sus
  resultados no están en el golden (cambio de época masivo sí, y la conversión por archivo
  tiene su propia prueba).
- **Orígenes de usuario y descargas de resultados**: sin cubrir.
- **Zona horaria**: las fechas del cambio de época se interpretan en hora local, como en
  la app. El golden se generó en hora de Colombia (sin cambio de hora estacional).

## Si una prueba falla

1. Mire la ruta del valor que cambió y su Δ: dice el módulo, el punto y la magnitud.
2. Si el cambio era intencional y Michael lo aprobó, el golden **no** se regenera desde la
   rama `main`: se anota la decisión y se actualiza el caso a propósito.
3. `node tools/generar_golden.js` solo vuelve a fotografiar la rama base; sirve cuando se
   añaden casos nuevos a `tests/lib/casos.js`.

## Versión base en el repositorio público

El golden se generó con el código del instalador 1.0.0 publicado por el IGAC (etiqueta
`v1.0.0-publicada`, commit e42ff93 del historial de desarrollo). El historial público empieza en
la 1.6.0 y no trae esa etiqueta, así que `tests/golden/` se distribuye ya generado y las pruebas
no la necesitan. Para regenerarlo hace falta un commit con el `src/` de la 1.0.0 (por ejemplo,
extraído del `app.asar` del instalador oficial) y pasarlo con `--ref`.
