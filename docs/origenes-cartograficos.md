# Orígenes cartográficos: errores detectados y corregidos

Registro de la auditoría de la tabla `origen_cartografico`
(`src/db/coord_planas_cartesianas_igac.db3`) hecha el **2026-11-12**, con la causa, la
evidencia y lo que se cambió. El detalle fila por fila está en
[`origenes_correcciones.csv`](origenes_correcciones.csv) (351 filas, con lat/lon antes y
después y la evidencia de cada caso).

Resumen:

| # | Problema | Efecto | Estado |
|---|---|---|---|
| F-1 | Orígenes distintos con el mismo nombre en las listas | Se podía elegir el origen equivocado sin darse cuenta | Corregido (interfaz) |
| F-2 | La carga masiva elegía un origen al azar si el nombre se repetía | Resultados con el origen equivocado, sin aviso | Corregido |
| F-3 | Latitud/longitud de 120 orígenes inconsistentes con su propio N/E | Coordenadas planas corridas de 100 m a más de 100 km | Corregido (datos) |
| F-4 | 13 pares sin verificar con diferencia BOGOTÁ/MAGNA anómala | Posible error de datos | **Pendiente**: contrastar con el IGAC |

## F-1 · Orígenes homónimos en las listas

**Qué pasaba.** Dentro de un mismo municipio/sistema/corregimiento hay orígenes distintos
con el mismo `detalle` (22 grupos con parámetros distintos en toda la base). Ejemplo,
MAGNA-SIRGAS, Medellín:

| IDs | Texto en la lista | Diferencia real |
|---|---|---|
| 1468 y 1704 | `ANTIOQUIA - MEDELLÍN` | Norte 1 180 809,75 contra 180 722,209 (este último es el «Dátum Nutibara») |
| 498 y 1036 | `ANTIOQUIA - MEDELLÍN - 2010` | Plano de proyección 1600 m contra 1510 m |

Los cálculos siempre usaron el `id` de la opción elegida (no el texto), así que no se
mezclaban datos; pero el usuario no podía saber cuál elegía y el resultado cambia (otro
norte u otra altura de plano).

**Corrección.** `src/db/etiqueta_origen.js` exporta `ETIQUETA_ORIGEN_SQL`, la expresión SQL
de la etiqueta visible. Solo cuando hay homónimos agrega el sufijo
`[N <norte> | plano <m> m | id <id>]`; sin ambigüedad la etiqueta es igual al detalle. Se usa
en todas las pantallas que arman la cascada Departamento → Municipio → Origen:

| Módulo | Archivo |
|---|---|
| Conversión y transformación | `src/js/conver_trans.js` |
| Cambio de época (individual y masivo) | `Cambio_epoca.js`, `cambio_epoca_masivo.js` |
| Ondulación (individual y masivo) | `ondulacion.js`, `ondulacion_masivo.js` |
| Velocidades (individual y masivo) | `velocidades.js`, `velocidades_masivo.js` |
| Nivelación GNSS | `NIV_GNSS_PER.js` |

> **Ojo con la ruta del `require`.** Los controladores de `src/view/controller/` se cargan
> como `<script>` desde la página (`src/view/*.ejs`), así que su `require` se resuelve desde
> `src/view/`: se importa como `../db/etiqueta_origen.js` (igual que `../db/conexion.js`),
> no `../../db/…`. Los módulos que sí son módulos (p. ej. `origen_cartesiano_masivo.js`)
> usan la ruta relativa a su propio archivo. `node tests/run.js` detecta el error de ruta.

## F-2 · Carga masiva: resolución del origen por nombre

**Qué pasaba.** `origen_cartesiano_masivo.js` buscaba `detalle = ? … limit 1`: con un
nombre repetido tomaba un origen cualquiera y seguía sin avisar.

**Corrección.** Orden de resolución: (1) ID, (2) texto completo de la lista (con el sufijo),
(3) `detalle` exacto, y si es ambiguo **lanza un error que lista los IDs**, (4) coincidencia
parcial solo si es única. Ejemplo del mensaje: `El origen cartesiano MAGNA-SIRGAS
"ANTIOQUIA - MEDELLÍN" es ambiguo: hay 2 orígenes con ese nombre (IDs: 1468, 1704). Use el ID
del origen o el texto completo de la lista.`

## F-3 · Latitud/longitud inconsistentes con el N/E del origen

### Cómo se detectó (y por qué no son falsos positivos)

Cada origen existe dos veces (BOGOTÁ y MAGNA-SIRGAS) con **los mismos N/E planos**; solo
cambian latitud/longitud por el cambio de datum (mediana ΔLat ≈ −10″, ΔLon ≈ +12″, unos
300–400 m). Un cambio de datum no puede mover un origen más de ≈ 1 km, así que las
diferencias grandes eran errores o falsos positivos por descartar.

Validación independiente: se proyecta el N/E de cada registro de vuelta a lat/lon con
Gauss-Krüger inverso (series de Krüger) sobre el elipsoide de su sistema (Hayford o GRS80),
en las zonas de `origenes_gauss`, admitiendo un falso origen desplazado en múltiplos de
100 km (las cuadrículas locales, p. ej. Medellín con N−1 000 000). Un registro es
*consistente* si reproduce su propio N/E con error < 30 m. La implementación se probó a sí
misma (error ≈ 1e-9° en el origen de las zonas).

- **1350 pares** ya eran consistentes: ahí se ve la constante de datum (≈ −10″, +12″).
- En los **orígenes locales** MAGNA reproduce N/E con falso origen redondo (error ≈ 10 m),
  y BOGOTÁ no: eso identifica cuál registro está mal.
- **Prueba posterior a la corrección:** en las 299 correcciones calculadas, el par
  MAGNA−BOGOTÁ resultante queda en ≈ (−10″, +12,1″ a +12,7″), idéntico a las filas buenas;
  ninguna salió implausible.

### Qué se cambió

**120 filas**, solo las columnas `latitud` y `longitud` (240 celdas; 0 celdas modificadas
fuera de ese plan): 119 de BOGOTÁ y 1 de MAGNA-SIRGAS (Cartagena, id 1510). Valor nuevo =
Gauss-Krüger inverso de su propio N/E. Distribución por tamaño de la desviación:

| Desviación | Filas |
|---|---:|
| > 300″ (> 9 km) | 33 |
| 100–300″ | 5 |
| 30–100″ | 27 |
| 10–30″ | 49 |
| 3–10″ | 6 |

Los casos de más de 300″ (corrimientos de ≈ 9 km a más de 100 km):

| ID | Sistema | Origen | Lat/Lon antes | Lat/Lon después | Corrimiento aprox. |
|---:|---|---|---|---|---:|
| 2765 | BOGOTÁ | HUILA - ALGECIRAS - 2010 | 2,52522 ; 75,31666 | 2,52531 ; -75,31672 | > 100 km |
| 2893 | BOGOTÁ | CAQUETÁ - EL DONCELLO - 2003 | 1,67525 ; -77,64694 | 1,67525 ; -75,29107 | > 100 km |
| 1341 | BOGOTÁ | BOYACÁ - VILLA DE LEYVA - 2010 | 3,63560 ; -73,52875 | 5,63576 ; -73,52871 | > 100 km |
| 1107 | BOGOTÁ | BOLIVAR - MOMPÓS - 2008 | 9,25151 ; -75,61972 | 9,25151 ; -74,43567 | > 100 km |
| 1817 | BOGOTÁ | CESAR - RÍO DE ORO - 2006 | 9,36442 ; -73,61182 | 8,29388 ; -73,38764 | > 100 km |
| 1965 | BOGOTÁ | SANTANDER - SABANA DE TORRES | 7,40000 ; -73,05000 | 7,40000 ; -73,50000 | 50 km |
| 75 | BOGOTÁ | HUILA - NEIVA | 2,94518 ; -75,64833 | 2,94518 ; -75,29973 | 39 km |
| 183 | BOGOTÁ | SANTANDER - BUCARAMANGA - 2002 | 7,08162 ; -73,44000 | 7,08162 ; -73,20080 | 27 km |
| 107 | BOGOTÁ | SANTANDER - BUCARAMANGA - 1976 | 7,08163 ; -73,43861 | 7,08172 ; -73,20082 | 26 km |
| 1683 | BOGOTÁ | LA GUAJIRA - MAICAO - 1978 | 11,38100 ; -72,46861 | 11,38100 ; -72,24135 | 25 km |
| 1685 | BOGOTÁ | LA GUAJIRA - MAICAO - 1997 | 11,38100 ; -72,46861 | 11,38100 ; -72,24135 | 25 km |
| 1957 | BOGOTÁ | LA GUAJIRA - RIOHACHA | 11,54917 ; -73,12722 | 11,54917 ; -72,91023 | 24 km |
| 1135 | BOGOTÁ | LA GUAJIRA - RIOHACHA | 11,54917 ; -73,12722 | 11,54917 ; -72,91023 | 24 km |
| 1731 | BOGOTÁ | NORTE DE SANTANDER - OCAÑA | 8,24387 ; -73,56806 | 8,24390 ; -73,35383 | 24 km |
| 2847 | BOGOTÁ | NORTE DE SANTANDER - LOS PATIOS | 7,84040 ; -72,71972 | 7,84040 ; -72,51216 | 23 km |
| 1705 | BOGOTÁ | ANTIOQUIA - MEDELLÍN - 1982 | 6,23197 ; -75,77556 | 6,23197 ; -75,56826 | 23 km |
| 111 | BOGOTÁ | ANTIOQUIA - MEDELLÍN - 1998 | 6,23197 ; -75,77556 | 6,23197 ; -75,56826 | 23 km |
| 1467 | BOGOTÁ | ANTIOQUIA - MEDELLÍN | 6,23197 ; -75,77556 | 6,23197 ; -75,56826 | 23 km |
| 2273 | BOGOTÁ | ANTIOQUIA - MEDELLÍN - 2004 | 6,23197 ; -75,77556 | 6,23197 ; -75,56826 | 23 km |
| 1510 | MAGNA-SIRGAS | BOLIVAR - CARTAGENA | 10,23055 ; -75,59661 | 10,39698 ; -75,51128 | 21 km |
| 2577 | BOGOTÁ | ATLÁNTICO - MANATÍ | 10,48980 ; -75,16500 | 10,48980 ; -75,00489 | 18 km |
| 2089 | BOGOTÁ | NORTE DE SANTANDER - VILLA DEL ROSARIO | 7,84111 ; -72,64333 | 7,84111 ; -72,48710 | 17 km |
| 1739 | BOGOTÁ | BOYACÁ - PAIPA - 1998 | 5,79567 ; -73,27472 | 5,79567 ; -73,12099 | 17 km |
| 115 | BOGOTÁ | QUINDIO - ARMENIA - 1995 | 4,53510 ; -75,81833 | 4,53510 ; -75,67682 | 16 km |
| 2075 | BOGOTÁ | CUNDINAMARCA - VILLA DE SAN DIEGO DE UBATE - 1996 | 5,32778 ; -73,96278 | 5,32778 ; -73,83541 | 14 km |
| 2647 | BOGOTÁ | VALLE DEL CAUCA - CARTAGO | 4,68123 ; -76,05167 | 4,68123 ; -75,93069 | 13 km |
| 2067 | BOGOTÁ | VALLE DEL CAUCA - TULUÁ - 1999 | 4,08737 ; -76,33389 | 4,08737 ; -76,21541 | 13 km |
| 2617 | BOGOTÁ | VALLE DEL CAUCA - GUADALAJARA DE BUGA | 3,89985 ; -76,40056 | 3,89985 ; -76,28484 | 13 km |
| 1899 | BOGOTÁ | META - VILLAVICENCIO - 1994 | 4,15823 ; -73,74333 | 4,15823 ; -73,62790 | 13 km |
| 117 | BOGOTÁ | CALDAS - LA DORADA - 1987 | 5,44976 ; -74,76889 | 5,44976 ; -74,65512 | 13 km |
| 2861 | BOGOTÁ | SUCRE - COROZAL | 9,32268 ; -75,42111 | 9,32268 ; -75,31844 | 11 km |
| 1175 | BOGOTÁ | PUTUMAYO - MOCOA - 1996 | 1,14287 ; -76,74972 | 1,14287 ; -76,65427 | 11 km |
| 1763 | BOGOTÁ | RISARALDA - PEREIRA - 1994 | 4,81636 ; -75,79000 | 4,81636 ; -75,69733 | 10 km |

Además, los cuatro orígenes BOGOTÁ de Medellín (ids 111, 1467, 1705 y 2273) compartían la
misma longitud errónea (−75,77556): quedan en −75,56826, a ≈ 12″ del origen MAGNA, como
corresponde.

### Falsos positivos descartados

| Sospecha inicial | Veredicto |
|---|---|
| 13 orígenes a > 40 km de la cabecera (Sonsón, Arauca, Caucasia, San Vicente del Caguán…) | **Falso positivo.** Su lat/lon reproduce su N/E: son corregimientos/veredas de municipios extensos |
| 4 grupos de duplicados exactos (El Santuario 2010, Fredonia 2010, en ambos sistemas) | **Inofensivo.** Mismos números; se puede depurar |
| 179 diferencias de 1,5″ a 3″ (< 90 m) | **No se tocan.** Compatibles con redondeo de la fuente |
| 22 grupos de homónimos con parámetros distintos | **Real**, mitigado en la interfaz (F-1, F-2) |

### Criterios y límites

- Umbral de corrección: ≥ 3″ (≈ 90 m). Por debajo no hay evidencia de error.
- Solo se corrige cuando un registro del par es consistente con su N/E y el otro no.
  Cuando ninguno lo es (cuadrículas de origen desconocido) **no se adivina**: ver F-4.
- No se modificaron N, E ni plano de proyección de ningún origen.
- Los valores recalculados salen de la proyección de las propias coordenadas planas de la
  base, no de una fuente externa. Es consistente con la convención de las 1350 filas buenas,
  pero conviene contrastar con las tablas oficiales del IGAC antes de publicar la versión.

## F-4 · Pendientes de contraste con el IGAC

Pares sin verificar cuya diferencia BOGOTÁ/MAGNA es físicamente imposible por datum
(esperado ≈ −10″ / +12″). No se sabe cuál registro es el correcto; se dejaron sin cambios.
La lista está en `test/origenes.test.js` (`PENDIENTES_IGAC`), que falla si aparece otro par
anómalo.

| IDs (BOGOTÁ / MAGNA) | Origen | ΔLat | ΔLon |
|---|---|---:|---:|
| 2655 / 2656 | CÓRDOBA - CERETÉ | −9,8″ | 810,5″ |
| 1973 / 1974 | SAN ANDRÉS Y PROVIDENCIA - SAN ANDRÉS | −9,8″ | 761,8″ |
| 1875 / 1876 | MAGDALENA - SANTA MARTA | −9,8″ | 379,0″ |
| 2473 / 2474 | CUNDINAMARCA - FUSAGASUGÁ - 2008 | −102,7″ | 12,2″ |
| 109 / 110 | VALLE DEL CAUCA - CALI - 1973 | −10,0″ | 72,1″ |
| 2557 / 2558 | ANTIOQUIA - APARTADÓ - 2003 | −41,9″ | −44,7″ |
| 1819 / 1820 | LA GUAJIRA - RIOHACHA | −9,8″ | 57,8″ |
| 1695 / 1696 | CALDAS - MANIZALES | −9,9″ | −38,9″ |
| 1493 / 1494 | ATLÁNTICO - SABANAGRANDE - 2003 | −32,0″ | 8,2″ |
| 1497 / 1498 | ATLÁNTICO - SANTO TOMÁS - 2003 | −32,0″ | 8,2″ |
| 403 / 404 | TOLIMA - ORTEGA - 2003 | −10,2″ | −16,0″ |
| 2631 / 2632 | VALLE DEL CAUCA - CALI - 1985 | −10,0″ | −14,0″ |
| 1487 / 1488 | ATLÁNTICO - PALMAR DE VARELA - 2003 | −10,0″ | −4,8″ |

## Cómo reproducirlo y evitar que vuelva

```bash
node tools/validar_origenes.js                    # informe (solo lee)
node tools/validar_origenes.js --csv salida.csv   # detalle de lo que corregiría
node tools/validar_origenes.js --aplicar          # corrige, con respaldo previo de la base
node test/origenes.test.js                        # también corre dentro de `npm test`
```

`test/origenes.test.js` falla si algún origen vuelve a diferir ≥ 3″ de lo que le
corresponde por su N/E, si aparece un par anómalo nuevo o si dos orígenes del mismo
municipio/sistema/corregimiento comparten la misma etiqueta. Contra la base anterior a la
corrección (120 filas erróneas) la prueba falla, como debe.

## Efecto sobre los resultados y la regresión numérica

- El golden de `tests/` (`node tests/run.js`) no usa ninguno de los orígenes corregidos:
  sigue idéntico bit a bit; no hizo falta tocar `tests/golden/correcciones.json`.
- Los resultados que **sí cambian** son los de conversiones plano ↔ geográficas con alguno
  de los 120 orígenes, en el sistema afectado (sobre todo BOGOTÁ). Antes eran incorrectos.
- `src/db/INSERCION_SQL.sql` no coincide con la base actual (p. ej. Medellín 1998 allí tiene
  otro N/E y otro detalle) y la app no lo lee; **no** se actualizó. Regenerar la base desde
  ese script perdería estas correcciones: la fuente de verdad es el `.db3`.
- Las carpetas `dist/` y `empaquetado/` (ignoradas por git) conservan la base anterior:
  hay que reconstruir el instalador para que las correcciones lleguen a la app empaquetada.
