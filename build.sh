#!/bin/sh
set -eu
npm install --prefix "$PWD" --no-save --no-package-lock three@0.187.0 esbuild@0.28.2
./node_modules/.bin/esbuild main.js --bundle --minify --outfile=lab.js
