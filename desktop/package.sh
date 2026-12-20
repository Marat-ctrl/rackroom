#!/bin/bash
set -eu
cd "$(dirname "$0")"
cp ../dist/Rackroom.html .
trap 'rm -f Rackroom.html' EXIT
node_modules/.bin/electron-packager . Rackroom --platform=darwin --arch=arm64 --icon=Rackroom.icns --out=../dist --overwrite --app-bundle-id=dev.rackroom.game --ignore='^/(node_modules|check.mjs|package.sh)' --no-prune
codesign --force --deep --sign - ../dist/Rackroom-darwin-arm64/Rackroom.app
