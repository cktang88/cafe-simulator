#!/bin/sh
set -eu
cd "$(dirname "$0")"/../..
mkdir -p public/engine
"${ZIG:-zig}" cc -target wasm32-freestanding -O3 -flto -ffast-math -mbulk-memory -msimd128 -nostdlib \
  -Wl,--no-entry -Wl,--strip-all -Wl,--export=__heap_base -Wl,--export-memory \
  -Wl,-z,stack-size=65536 tools/quick/travel.c -o public/engine/foot.wasm
chmod 644 public/engine/foot.wasm
