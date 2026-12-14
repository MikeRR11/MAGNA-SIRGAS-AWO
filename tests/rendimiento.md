# Rendimiento de los cálculos masivos — MAGNA-SIRGAS PRO 7

Generado por `node tests/rendimiento.js --escribir`. Tiempos del motor de cálculo en Node
(sin DOM, sin pintar tablas ni escribir archivos). **Medido**, no estimado; pero depende del
equipo y de su carga: una variación de ±20 % entre corridas es normal. Sirve para comparar
antes y después en la misma máquina.

- Línea base: v1.0.0-publicada (e42ff93), medida el 2026-11-13
  — base de parámetros leída con adaptador de pruebas sqlite3→node:sqlite (el módulo sqlite3 original no está instalado)
- Actual: commit 0dc1c9c (hoy en main), medido el 2026-11-13
  — base de parámetros leída con node:sqlite (incluido en Node)
- Equipo: Intel(R) Core(TM) i9-9900 CPU @ 3.10GHz · 16 hilos · 32 GB · win32 10.0.26200 · Node v22.14.0

| Operación | Puntos | Base 1.0.0: total (ms) | Base: µs/punto | Actual: total (ms) | Actual: µs/punto | Actual / base | Observación |
|---|---:|---:|---:|---:|---:|---:|---|
| Conversión φ,λ → Origen Nacional | 10000 | 5485 | 548 | 113 | 11 | 0.02× |  |
| Conversión Origen Nacional → φ,λ | 10000 | 5391 | 539 | 99 | 10 | 0.02× |  |
| Conversión φ,λ,h → X,Y,Z | 10000 | 4853 | 485 | 54 | 5 | 0.01× |  |
| Conversión X,Y,Z → φ,λ,h | 10000 | 5196 | 520 | 68 | 7 | 0.01× |  |
| Conversión φ,λ → plana cartesiana (Bogotá, id 1106) | 10000 | 10302 | 1030 | 147 | 15 | 0.01× |  |
| Problema inverso (Vincenty) | 10000 | 4791 | 479 | 66 | 7 | 0.01× |  |
| Problema directo (Vincenty) | 10000 | 5157 | 516 | 56 | 6 | 0.01× |  |
| Ondulación en conversión (controller/geoide.js, QGeoidCOL2023) | 10000 | — | — | 15 | 2 | — |  |
| Ondulación individual GEOCOL2004 | 200 | 8067 | 40334 | 0 | 2 | 0.00× | medido con 200 puntos |
| Ondulación masiva GEOCOL2004 | 200 | 6512 | 32558 | 1 | 5 | 0.00× | medido con 200 puntos |
| Ondulación masiva QGeoidCOL2023 | 200 | 875 | 4374 | 1 | 5 | 0.00× | medido con 200 puntos |
| Velocidades masivas VEMOS2022 | 10000 | 1059 | 106 | 1094 | 109 | 1.03× |  |
| Velocidades individual VEMOS2022 | 200 | 1125 | 5627 | 25 | 125 | 0.02× | medido con 200 puntos |
| Cambio de época masivo 2024-06-15 → 2018-01-01 (1 modelo) | 1000 | 10912 | 10912 | 272 | 272 | 0.02× | medido con 1000 puntos |
| Cambio de época masivo 2010-01-01 → 2018-01-01 (5 tramos) | 1000 | 29711 | 29711 | 742 | 742 | 0.02× | medido con 1000 puntos |
| ITRF2008 → ITRF2020 (cadena de 2 Helmert) | 10000 | 17 | 2 | 29 | 3 | 1.50× |  |

## Lectura

- «Puntos» menor que 10000 significa que la operación es lenta y se midió con menos puntos;
  el tiempo para 10 000 puntos es µs/punto × 10 000 (extrapolado, no medido).
- **Versión publicada** (leído en el código y coherente con los tiempos): las conversiones y
  los problemas geodésicos abren y cierran la base sqlite en cada punto para leer el
  elipsoide (conversion_coordenadas.js y calculo_geodesico.js, función elipoide); casi todo
  su tiempo es esa consulta, no la matemática. La ondulación (individual y masiva) y el
  cambio de época masivo releen y analizan la grilla completa en cada punto.
- **Controlador de sqlite**: la versión publicada usa el módulo nativo sqlite3, que la rama
  de mejoras sustituyó por node:sqlite y desinstaló. La columna «Base» de las siete
  primeras filas se midió por eso con un adaptador (tests/lib/compat/sqlite3) y **no
  representa el tiempo real de la versión publicada**. Con el sqlite3 original se alcanzó
  a medir en este mismo equipo, con 400 puntos y sobre la rama de trabajo cuando aún lo
  usaba (el código de conversión era idéntico al publicado): 841, 748, 715, 676, 1407, 679
  y 664 µs/punto (mismo orden de filas), es decir ≈ 7 a 14 s por cada 10 000 puntos.
  No se pudo repetir con 10 000 puntos.
- Las filas que no tocan sqlite (ondulación, velocidades, cambio de época, ITRF) sí son
  comparables directamente entre base y actual.
- En la app real hay además costo de interfaz (tabla, mapa, exportación) que aquí no se mide.
