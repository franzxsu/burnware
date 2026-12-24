#!/bin/sh
# Compiles tools/eye.c to WebAssembly (needs clang and wasm-ld). Two versions: one for phones that can add eight numbers
# at a time (all of them since about 2023), one for the rest.
set -e
cd "$(dirname "$0")"
F="--target=wasm32 -nostdlib -O3 -ffast-math -fno-builtin -fvisibility=hidden -mbulk-memory -Wno-misleading-indentation -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=131072"
E="-Wl,--export=grab,--export=mark,--export=release,--export=feats,--export=cut,--export=search,--export=align,--export=arrow,--export=slices"
clang $F -msimd128 $E -o ../js/map/eye.wasm eye.c
clang $F $E -o ../js/map/eye-plain.wasm eye.c
ls -l ../js/map/*.wasm
