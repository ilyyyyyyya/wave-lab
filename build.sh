#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -f ./node_modules/@hugeicons/core-free-icons/package.json ] || [ ! -f ./node_modules/mediabunny/package.json ] || [ ! -x ./node_modules/.bin/esbuild ] || [ ! -f ./node_modules/three/build/three.module.js ]; then
  printf '%s\n' 'Missing local dependencies. Run npm install --prefix "$PWD" inside wave-lab.' >&2
  exit 1
fi
./node_modules/.bin/esbuild main.js --bundle --minify --outfile=lab.js --banner:js="/* $(cat LICENSE)

Hugeicons Free
$(cat hugeicons-license.txt) */"
./node_modules/.bin/esbuild film.js --bundle --minify --global-name=FoamFilm --outfile=film-bundle.js --banner:js='/* Includes Mediabunny 1.66.7 (MPL-2.0). See mediabunny-license.txt and https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz for source. */'
