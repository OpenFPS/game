#!/bin/sh
# Build runtime/public/motion.wasm from the repo's own motion.cpp + movement.inc.
# Requires Emscripten (em++) on PATH. No external game source is needed.
set -eu
cd "$(dirname "$0")"
em++ -std=c++14 -O3 motion.cpp --no-entry -s STANDALONE_WASM=1 -o public/motion-next.wasm
mv public/motion-next.wasm public/motion.wasm
