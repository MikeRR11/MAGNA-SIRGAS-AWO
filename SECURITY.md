# Seguridad

## Versiones con soporte

Solo la última versión publicada en
[Releases](https://github.com/MikeRR11/magna-sirgas-awo/releases/latest) recibe correcciones.

## Cómo reportar un problema de seguridad

No abras un issue público. Usa el reporte privado de GitHub:
pestaña **Security** → **Report a vulnerability**
(<https://github.com/MikeRR11/magna-sirgas-awo/security/advisories/new>).

Incluye la versión, los pasos para reproducirlo y su efecto. Se responde en cuanto sea posible;
es un proyecto voluntario, sin un plazo garantizado.

Los problemas de la versión oficial del IGAC se reportan al IGAC, no aquí.

## Verificar el instalador

Cada Release trae `SHA256SUMS.txt`. Compara la huella antes de instalar:

```powershell
Get-FileHash .\MAGNA-SIRGAS-PRO-7-Instalador-<versión>.exe -Algorithm SHA256
```

El instalador no está firmado; descárgalo solo desde las Releases de este repositorio.
