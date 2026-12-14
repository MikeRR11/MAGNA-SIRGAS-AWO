# Control de cambios

Cómo se versiona MAGNA-SIRGAS AWO, versión derivada no oficial de MAGNA-SIRGAS PRO 7 del IGAC.

## Repositorio

GitHub `MikeRR11/magna-sirgas-awo`, rama `main`. El historial público empieza en la versión 1.6.0; lo
anterior está resumido en [`CHANGELOG.md`](CHANGELOG.md).

## Ramas

- `main` siempre pasa `npm test` y `npm run test:numerico`.
- El trabajo se hace en ramas con nombre por tema: `fix/…`, `feat/…`, `docs/…`, y entra a `main`
  por pull request.
- Un cambio que toque cálculo geodésico (Vincenty, datum, ITRF, proyecciones, ondulación) va en su
  propia rama y no se mezcla con cambios de interfaz.

## Commits

- Pequeños, uno por tema, en español, con el prefijo del área: `Datum:`, `ITRF:`, `Formato:`,
  `Interfaz:`, `Docs:`, `Pruebas:`.
- No se versionan secretos, instaladores ni `node_modules`. Los instaladores van en las
  [Releases](https://github.com/MikeRR11/magna-sirgas-awo/releases) con su huella SHA-256.

## Cambios de cálculo

Un cambio que altere un resultado numérico exige, en el mismo commit o en el siguiente:

1. Prueba que lo demuestre contra una referencia independiente (`tests/`).
2. Actualizar los valores de referencia («golden») dejando constancia de por qué cambian.
3. Entrada en `CHANGELOG.md` bajo «Cambios de cálculo» y, si corresponde, en `tests/HALLAZGOS.md`
   con su identificador (H-xx, D-xx).

Los valores de referencia no se editan para «hacer pasar» una prueba.

## Versiones y etiquetas

Versionado `MAYOR.MENOR.PARCHE`:

- PARCHE: corrección sin cambio de resultados.
- MENOR: función nueva o cambio de cálculo documentado.
- MAYOR: cambio incompatible (formato de archivos, entradas).

Cada versión se etiqueta con una etiqueta anotada `vX.Y.Z` sobre el commit exacto del que se
construyó el instalador.

## Condiciones de esta versión frente al IGAC

Este repositorio es una versión derivada no oficial que se distribuye bajo la GNU GPL v3 o
posterior con los términos adicionales que el IGAC fijó para el código (ver `NOTICE.md`). Todo
cambio debe conservarlas:

- El encabezado del IGAC en `LICENSE.md` y los términos adicionales de `NOTICE.md` no se editan.
- Los avisos de autoría del IGAC en los créditos y el aviso legal de la app no se quitan.
- Nada de logos, videos ni imágenes institucionales del IGAC, del CCGN o del Gobierno de Colombia.
- El programa se presenta como MAGNA-SIRGAS AWO, nunca como «MAGNA-SIRGAS PRO»; «basada en
  MAGNA-SIRGAS PRO 7 del IGAC» solo indica el origen. El identificador de aplicación no usa el
  espacio de nombres del IGAC.
- Cada instalador se publica junto con el código fuente del que sale (etiqueta `vX.Y.Z`).
- Los textos de la app no hablan en nombre del IGAC ni envían a sus canales de soporte.

## Cómo se publica una versión

1. Actualizar `version` en `package.json` y la sección de `CHANGELOG.md` con la fecha.
2. `npm test` y `npm run test:numerico` sin fallos.
3. Construir el instalador desde un clon limpio de `main` (`instalador/construir.js`) y pasar
   `tools/probar_paquete.js`.
4. Calcular la huella: `certutil -hashfile <instalador>.exe SHA256`.
5. Etiquetar `vX.Y.Z` en `main` y subir `main` y la etiqueta.
6. Crear la Release `vX.Y.Z` con el instalador renombrado a `MAGNA-SIRGAS-AWO-Windows-x64.exe`
   (nombre fijo: así el enlace `releases/latest/download/…` del README siempre baja la última
   versión), `SHA256SUMS.txt` y las notas de la versión (incluido el aviso de versión no oficial y
   la licencia).
