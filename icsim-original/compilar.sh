#!/usr/bin/env bash
# Compila el ICSim ORIGINAL (OpenGarages, commit 2b3333e de 2025-09-18) incluido en este repositorio.
# Uso:  ./compilar.sh      → crea builddir/icsim y builddir/controls
set -e
cd "$(dirname "$0")"
for p in meson ninja gcc pkg-config; do
  command -v $p >/dev/null || { echo "Falta $p:  sudo apt install meson ninja-build build-essential pkg-config libsdl2-dev libsdl2-image-dev can-utils"; exit 1; }
done
if [ "$(uname -m)" != "x86_64" ]; then
  echo "Procesador $(uname -m): recompilando lib.o (el incluido es para x86_64)"
  gcc -c lib.c -o lib.o
fi
[ -d builddir ] && meson setup --reconfigure builddir >/dev/null || meson setup builddir >/dev/null
meson compile -C builddir
echo
echo "Listo. Ejecute desde builddir (los programas buscan ./data/):"
echo "  cd $(pwd)/builddir && ./icsim vcan0      # terminal 1"
echo "  cd $(pwd)/builddir && ./controls vcan0   # terminal 2"
