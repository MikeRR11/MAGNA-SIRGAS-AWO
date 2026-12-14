# Licencia y avisos de MAGNA-SIRGAS AWO

## Esta versión no es la oficial

**MAGNA-SIRGAS AWO** (*Advanced Workbench for Operations*) es una versión derivada, depurada e
independiente de MAGNA-SIRGAS PRO 7, el programa del Instituto Geográfico Agustín Codazzi (IGAC),
mantenida por Michael Rojas en <https://github.com/MikeRR11/MAGNA-SIRGAS-AWO>.

- **No es la versión oficial del IGAC.** El IGAC no la distribuye, no la respalda, no le da soporte
  y no responde por sus resultados.
- La versión oficial y su canal de soporte están en
  <https://redgeodesica.igac.gov.co/magna-sirgas.html>.
- Lleva otro nombre, como exige el término adicional 2 de la licencia (abajo): «MAGNA-SIRGAS AWO»
  no usa el nombre reservado «MAGNA-SIRGAS PRO», ni el nombre, la sigla o los emblemas del IGAC
  para identificarse. «MAGNA-SIRGAS» es el nombre del marco geodésico de referencia de Colombia;
  «basada en MAGNA-SIRGAS PRO 7 del IGAC» solo indica el origen.
- Hasta la 1.5.2 se publicó como «MAGNA-SIRGAS PRO 7 — versión depurada no oficial», bajo la
  PolyForm Noncommercial 1.0.0. Desde la 1.6.0 se distribuye con la GNU GPL (abajo).

## Licencia del código

Copyright (C) Instituto Geográfico Agustín Codazzi (IGAC), Colombia. MAGNA-SIRGAS PRO 7.
Modificaciones de MAGNA-SIRGAS AWO: Copyright (C) 2026 Michael Rojas.

El programa es software libre: puede redistribuirse y modificarse según los términos de la
**Licencia Pública General de GNU (GNU GPL), versión 3**, o, a elección de quien lo recibe,
cualquier versión posterior publicada por la Free Software Foundation (SPDX: `GPL-3.0-or-later`),
con los términos adicionales de la sección 7 que figuran más abajo. El titular del código original
es el IGAC, que otorga esta licencia. Las modificaciones de esta versión se distribuyen con la misma
licencia y los mismos términos. Texto completo: [`LICENSE.md`](LICENSE.md) y
<https://www.gnu.org/licenses/gpl-3.0.html>.

El programa se distribuye con la esperanza de que sea útil, pero SIN NINGUNA GARANTÍA, ni siquiera
la garantía implícita de COMERCIABILIDAD o de IDONEIDAD PARA UN FIN DETERMINADO. Los detalles están
en la GNU GPL.

### Resumen en español (orientativo; rige el texto de `LICENSE.md` con los términos adicionales de este archivo)

- **Uso libre para cualquier fin**, incluido el trabajo profesional por el que se cobra:
  topógrafos, empresas, entidades públicas, instituciones educativas y particulares pueden usarlo
  sin pedir autorización.
- **Se puede estudiar, modificar y distribuir**, con cambios o sin ellos.
- **Quien distribuya** el programa o una versión modificada debe hacerlo bajo esta misma licencia,
  con su código fuente completo, y conservar los avisos de titularidad y autoría y estos términos
  adicionales.
- **Nombre y emblemas reservados:** la licencia no da derecho a usar el nombre «MAGNA-SIRGAS PRO»
  ni el nombre y los emblemas del IGAC.
- **Sin garantía:** el programa se entrega como está. Los resultados dependen de los datos de
  entrada y de la elección correcta de sistemas, marcos, épocas y parámetros; corresponde al
  usuario verificarlos.

## Términos adicionales (sección 7 de la GNU GPL versión 3)

Conforme a la sección 7 de la GNU GPL versión 3, el IGAC añade a la licencia del programa los
siguientes términos:

1. **Avisos de titularidad y autoría (sección 7, literal b).** Quien distribuya el programa o una
   obra basada en él debe conservar, sin alterarlos, los avisos de titularidad y autoría del IGAC:
   las líneas de copyright y autoría al comienzo de `LICENSE.md`, el apartado «Autoría» de este
   archivo y, en la aplicación, los créditos de la pantalla «Ver información» y su «Aviso legal»,
   que son sus avisos legales apropiados. Una versión modificada puede añadir los suyos, pero no
   retirar ni ocultar los del IGAC.
2. **Nombre y emblemas (sección 7, literal e).** La licencia no concede ningún derecho sobre el
   nombre «MAGNA-SIRGAS PRO», el nombre «Instituto Geográfico Agustín Codazzi», la sigla «IGAC» ni
   sus logos, emblemas e imagen institucional, ni sobre los del Centro de Control Geodésico Nacional
   y del Gobierno de Colombia que muestra la aplicación. Una versión modificada que se distribuya
   debe llevar otro nombre, sin esos emblemas, y no puede usarlos para identificarse ni para dar a
   entender que es la versión oficial del IGAC o que el IGAC la respalda. Las copias sin modificar
   de la versión oficial, tal como el IGAC la publica, se pueden distribuir con su nombre y sus
   emblemas. Mencionar el origen («basada en MAGNA-SIRGAS PRO 7 del IGAC») y conservar los avisos
   que exige el término 1 no es un uso reservado.

## Código fuente

El código fuente completo de esta versión está en <https://github.com/MikeRR11/MAGNA-SIRGAS-AWO>.
Cada instalador se publica en las Releases de ese repositorio junto a la etiqueta `vX.Y.Z` del código
del que se construyó.

## Autoría

Los autores conservan sus derechos morales (mención y paternidad de la obra), que toda obra basada
en el programa debe respetar:

- MAGNA-SIRGAS PRO 7: Michael Steveen Ramírez Bohórquez y Mayra Yesenia Cadena Blanco, Centro de
  Control Geodésico, Subdirección de Cartografía y Geodesia del IGAC.
- Versión 5.1, de la que parte: Jorge Armando Arévalo Mora; actualizada por Juan David Hurtado
  Jaimes.
- Asesoría técnica: profesionales de la Subdirección de Cartografía y Geodesia nombrados en la
  pantalla «Ver información» de la aplicación.
- Versión derivada MAGNA-SIRGAS AWO (este repositorio): Michael Rojas.

La mención de autores, asesores y directivos reconoce su trabajo en la versión oficial; no significa
que respalden esta versión.

## Lo que la licencia no cubre: datos

Los modelos geoidales (GEOCOL2004, QGeoidCOL2023), la red de nivelación, la base de orígenes
cartográficos y los límites municipales son información del IGAC y del DANE, con sus propios
términos; los datos abiertos del IGAC se publican con CC BY 4.0 (Resolución 616 de 2020), que exige
citar la fuente. Las rejillas de velocidades (VEMOS) son de SIRGAS y se usan según sus términos,
citando la fuente.

**Documentos.** `src/docs/Articulo Final - MAGNA SIRGAS Pro 7.pdf` (fundamento matemático) es un
documento del IGAC; se incluye sin cambios, como en la versión oficial, y conserva su autoría y
sus términos.

## Componentes de terceros

Se distribuyen con sus propias licencias, cuyos textos van dentro de cada paquete
(`node_modules/<paquete>/LICENSE`) y del instalador:

| Componente | Licencia |
|---|---|
| Electron (y Chromium) | MIT (`LICENSE`, `LICENSES.chromium.html` en la carpeta instalada) |
| Bootstrap, Bootstrap Icons | MIT |
| ejs-electron | MIT |
| ejs | Apache-2.0 |
| Leaflet, leaflet-providers | BSD-2-Clause |
| SheetJS xlsx | Apache-2.0 |
| Inter (@fontsource-variable/inter) | SIL Open Font License 1.1 |
| leaflet.shapefile (en `src/lib`, no entra al instalador) | MIT |
