#!/bin/sh
set -eu
# Zig 0.14.1 supplies a portable Clang wasm32 target with no system SDK.
cd "$(dirname "$0")"/../..
mkdir -p public/engine
"${ZIG:-zig}" cc -target wasm32-freestanding -O3 -flto -ffast-math -mbulk-memory -nostdlib \
  -Wl,--no-entry -Wl,--strip-all -Wl,--export=__heap_base -Wl,--export-memory \
  -Wl,-z,stack-size=65536 tools/graphics/raster.c -o public/engine/raster.wasm

chmod 644 public/engine/raster.wasm
