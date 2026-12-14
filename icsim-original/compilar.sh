#!/usr/bin/env bash
# Compila el ICSim ORIGINAL (OpenGarages, commit 2b3333e de 2025-09-18) incluido en este repositorio.
# Uso:  ./icsim-original/compilar.sh   → instala lo que falte (apt), compila y deja
#       builddir/icsim y builddir/controls listos.
set -e
cd "$(dirname "$0")"

# 1. dependencias: se instalan solas con apt si faltan (pide la contraseña de sudo)
faltan=()
command -v meson      >/dev/null || faltan+=(meson)
command -v ninja      >/dev/null || faltan+=(ninja-build)
command -v gcc        >/dev/null || faltan+=(build-essential)
command -v pkg-config >/dev/null || faltan+=(pkg-config)
command -v canplayer  >/dev/null || faltan+=(can-utils)
if command -v pkg-config >/dev/null; then
  pkg-config --exists sdl2       || faltan+=(libsdl2-dev)
  pkg-config --exists SDL2_image || faltan+=(libsdl2-image-dev)
else
  faltan+=(libsdl2-dev libsdl2-image-dev)
fi
if [ ${#faltan[@]} -gt 0 ]; then
  echo "Instalando dependencias: ${faltan[*]}"
  SUDO=sudo; [ "$(id -u)" -eq 0 ] && SUDO=
  if command -v apt-get >/dev/null; then
    $SUDO apt-get update -qq && $SUDO apt-get install -y "${faltan[@]}"
  else
    echo "No hay apt: instale a mano ${faltan[*]} (nombres según su distribución)"; exit 1
  fi
fi

# 2. lib.o incluido es para x86_64: en otros procesadores se compila sobre una copia
#    (.src-arm) para no modificar los archivos del repositorio
SRC=.
if [ "$(uname -m)" != "x86_64" ]; then
  echo "Procesador $(uname -m): recompilando lib.o en una copia de trabajo"
  rm -rf .src-arm && mkdir .src-arm
  cp -R art data meson.build icsim.c controls.c lib.c lib.h .src-arm/
  gcc -c lib.c -o .src-arm/lib.o
  SRC=.src-arm
  rm -rf builddir
fi

# 3. compilar con Meson
if [ -d builddir ]; then meson setup --reconfigure builddir "$SRC" >/dev/null; else meson setup builddir "$SRC" >/dev/null; fi
meson compile -C builddir

echo
echo "Listo. Ejecute desde builddir (los programas buscan ./data/):"
echo "  cd $(pwd)/builddir && ./icsim vcan0      # terminal 1"
echo "  cd $(pwd)/builddir && ./controls vcan0   # terminal 2"
