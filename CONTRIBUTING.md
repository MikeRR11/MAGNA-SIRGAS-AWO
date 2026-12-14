# Cómo contribuir

Gracias por el interés en MAGNA-SIRGAS AWO, versión derivada no oficial de MAGNA-SIRGAS PRO 7
del IGAC.

> **Esta no es la versión oficial del IGAC.** Los problemas de la versión oficial se reportan al
> IGAC por sus canales, no aquí. La oficial está en
> <https://redgeodesica.igac.gov.co/magna-sirgas.html>.

## Reportar un error

Abre un [issue](https://github.com/MikeRR11/magna-sirgas-awo/issues/new/choose) con la plantilla
«Error de cálculo» o «Error de la aplicación». Un buen reporte trae:

- La versión (menú lateral → Créditos) y la versión de Windows.
- El módulo (Conversión, Ondulación, Cambio de época…) y si fue por punto o por archivo.
- Los datos de entrada exactos y el resultado obtenido.
- Para errores de cálculo: el valor esperado y de dónde sale (otra herramienta, una publicación,
  un vértice con coordenadas conocidas).

No adjuntes datos que no puedas compartir públicamente.

## Proponer cambios

1. Haz un fork y crea una rama por tema (`fix/…`, `feat/…`, `docs/…`).
2. `npm install`, y antes de enviar:

   ```bash
   npm test
   npm run test:numerico
   ```

3. Abre un pull request contra `main` explicando qué cambia y por qué.

Reglas del proyecto (detalle en [`CONTROL-DE-CAMBIOS.md`](CONTROL-DE-CAMBIOS.md) y en el
[README](README.md#convenciones-para-contribuir)):

- Código, comentarios, interfaz y commits en español.
- Un cambio de interfaz o formato no puede alterar resultados numéricos.
- Un cambio de cálculo va en su propio pull request, con prueba contra una referencia
  independiente y su entrada en `CHANGELOG.md` y `tests/HALLAZGOS.md`.
- `src/class/` y `src/nucleo/` no usan el DOM.
- Nada de logos, videos o imágenes institucionales del IGAC, del CCGN o del Gobierno de Colombia,
  ni el nombre «MAGNA-SIRGAS PRO» para identificar esta versión.
- No se quitan ni se alteran los avisos de titularidad y autoría del IGAC (`LICENSE.md`,
  `NOTICE.md`, créditos y aviso legal de la app).

## Licencia de las contribuciones

El código se distribuye bajo la [GNU GPL v3 o posterior](LICENSE.md) con los términos adicionales
de [`NOTICE.md`](NOTICE.md). Al enviar un pull request aceptas que tu aporte se distribuya con esa
misma licencia y esos términos.
