#!/bin/sh
# Prueba de MAGNA-SIRGAS PRO 7 en Linux: cálculos y rutas, sin Electron (no abre la ventana).
#
# Se corre dentro de un contenedor con el repositorio montado en /src (solo lectura):
#
#   docker run --rm -v "<ruta del repo>:/src:ro" ubuntu:24.04 sh /src/tools/probar_linux.sh
#
# Imágenes probadas: ubuntu:24.04, debian:12, archlinux, cachyos/cachyos,
# linuxmintd/mint22-amd64 y fedora:41.
# Instala el Node 22 oficial (el de los repositorios suele ser anterior y no trae node:sqlite),
# copia el repositorio a /work (sistema de archivos que distingue mayúsculas) y corre
# npm test, la regresión numérica, la verificación independiente (parte B) y revisa los datos.
set -e
export DEBIAN_FRONTEND=noninteractive
if command -v apt-get >/dev/null; then apt-get update -qq >/dev/null && apt-get install -y -qq curl xz-utils ca-certificates tar >/dev/null
elif command -v pacman >/dev/null; then pacman -Sy --noconfirm --needed curl xz tar ca-certificates >/dev/null 2>&1
elif command -v dnf >/dev/null; then dnf install -y -q curl xz tar ca-certificates >/dev/null
fi
cd /opt
curl -fsSL https://nodejs.org/dist/v22.14.0/node-v22.14.0-linux-x64.tar.xz -o node.tar.xz
tar -xJf node.tar.xz
export PATH=/opt/node-v22.14.0-linux-x64/bin:$PATH
echo "== Sistema: $(. /etc/os-release; echo $PRETTY_NAME) · Node $(node -v)"
mkdir -p /work
cd /src && tar --exclude=./empaquetado --exclude=./instalador --exclude=./.git -cf - . | (cd /work && tar -xf -)
cd /work
echo "== npm test"
npm test 2>&1 | grep -E "^OK|FALLA|Error|error" || true
npm test >/dev/null 2>&1 && echo "npm test: CORRECTO" || echo "npm test: FALLÓ"
echo "== npm run test:numerico"
npm run test:numerico > /tmp/num.txt 2>&1 && echo "test:numerico: CORRECTO" || echo "test:numerico: FALLÓ"
grep -E "^✓|^✗|PARTE A:|casos cumplen" /tmp/num.txt || true
echo "== Parte B (verificación independiente)"
node tests/run.js 2>&1 | grep -E "PARTE B:|INESPERADO|¡CAMBIÓ!" || true
echo "== Rutas: archivos que la app abre por nombre"
node -e "
const fs=require('fs');
for (const f of ['src/data/Bogota/Regiones.geojson','src/data/Magna/Regiones.geojson','src/view/grids/Velogrid2022.txt','src/db/coord_planas_cartesianas_igac.db3','src/view/grids/nivelados.json']) console.log(fs.existsSync(f)?'ok   ':'FALTA', f);
"
