#!/bin/bash
# Builds the server library and the proof app's Xcode project (macOS with Xcode and
# XcodeGen; `make web` first). usage: build.sh iphoneos|iphonesimulator
set -euo pipefail
cd "$(dirname "$0")"
sdk=$1
case $sdk in
iphoneos) target=arm64-apple-ios17.0 ;;
iphonesimulator) target=arm64-apple-ios17.0-simulator ;;
*) echo "usage: $0 iphoneos|iphonesimulator" >&2; exit 2 ;;
esac
mkdir -p "build/$sdk"
flags="-isysroot $(xcrun --sdk "$sdk" --show-sdk-path) -target $target"
CGO_ENABLED=1 GOOS=ios GOARCH=arm64 CC="$(xcrun --sdk "$sdk" --find clang)" CGO_CFLAGS="$flags" CGO_LDFLAGS="$flags" \
  go build -trimpath -ldflags='-s -w' -buildmode=c-archive -o "build/$sdk/libopentodo.a" ./lib
xcodegen generate
