#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -x ./node_modules/.bin/esbuild ] || [ ! -f ./node_modules/three/build/three.module.js ]; then
  printf '%s\n' 'Missing local dependencies. Run npm install --prefix "$PWD" inside wave-lab.' >&2
  exit 1
fi
./node_modules/.bin/esbuild main.js --bundle --minify --outfile=lab.js
