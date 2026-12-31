#!/bin/sh
# Collects the GitHub release assets from the downloaded CI artifacts
# (actions/download-artifact puts each artifact in <artifacts>/<name>/) into <out>,
# then writes <out>/SHA256SUMS. Only the files a release ships are copied, named
# exactly: the server and `ot` binaries, the browser extension zips, the agent and
# MCP skill zips, the signed Android APK and AAB, the site bundle, the web
# app's signed file list (signed-web-app) and the Linux packages of `ot`
# (ot-package-managers: .deb, .rpm and .apk for amd64 and arm64) and of the server
# (server-packages: .deb and .rpm for amd64 and arm64), plus the API description
# (openapi-description) from the checkout with the release's version. Anything
# else an artifact holds (the web app's build chunks, reports, a debug APK) stays
# out, and a release without all fourteen binaries or all ten packages fails.
# Usage: scripts/release/collect-assets.sh <artifacts-dir> <out-dir>
set -eu
artifacts=${1:?artifacts directory}
out=${2:?output directory}
mkdir -p "$out"

ver='v?[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?'
# A package's version as its format writes it: 1.16.0-1 (.deb), 1.16.0-1 (.rpm), 1.16.0-r1 (.apk),
# with a candidate's suffix in that format's own spelling (1.16.0~rc.1).
pkgver='[0-9]+\.[0-9]+\.[0-9]+[0-9A-Za-z.~+-]*'
allowed="^((opentodo|ot)-(linux|darwin)-(amd64|arm64)|(opentodo|ot)-freebsd-amd64|(opentodo|ot)-windows-(amd64|arm64)\.exe|opentodo-browser-extension-(chrome|firefox)\.zip|opentodo-(agent|mcp)-skill\.zip|opentodo-android-${ver}\.(apk|aab)|opentodo-site-bundle-${ver}\.tar\.gz|opentodo-web-manifest-${ver}\.json|opentodo(-cli)?_${pkgver}_(amd64|arm64)\.deb|opentodo(-cli)?-${pkgver}\.(x86_64|aarch64)\.rpm|opentodo-cli_${pkgver}_(x86_64|aarch64)\.apk)$"

# Release files sit at the top of their artifact, never deeper.
for f in $(find "$artifacts" -mindepth 2 -maxdepth 2 -type f | sort); do
  name=$(basename "$f")
  printf '%s\n' "$name" | grep -Eq "$allowed" || continue
  if [ -e "$out/$name" ]; then
    echo "two artifacts hold $name" >&2
    exit 1
  fi
  cp "$f" "$out/$name"
done

missing=0
for b in opentodo ot; do
  for p in linux-amd64 linux-arm64 darwin-amd64 darwin-arm64 windows-amd64.exe windows-arm64.exe freebsd-amd64; do
    if [ ! -f "$out/$b-$p" ]; then
      echo "missing release binary $b-$p" >&2
      missing=1
    fi
  done
done
# The digit after opentodo- keeps opentodo-cli-… from standing in for the server's .rpm.
for p in 'opentodo-cli_*_amd64.deb' 'opentodo-cli_*_arm64.deb' 'opentodo-cli-*.x86_64.rpm' 'opentodo-cli-*.aarch64.rpm' \
  'opentodo-cli_*_x86_64.apk' 'opentodo-cli_*_aarch64.apk' \
  'opentodo_*_amd64.deb' 'opentodo_*_arm64.deb' 'opentodo-[0-9]*.x86_64.rpm' 'opentodo-[0-9]*.aarch64.rpm'; do
  # shellcheck disable=SC2086 # the pattern is meant to expand
  set -- "$out"/$p
  if [ ! -f "$1" ]; then
    echo "missing Linux package $p" >&2
    missing=1
  fi
done
[ "$missing" -eq 0 ] || exit 1

# The API description of this release (openapi-description): docs/openapi.json
# with the tag's version in info.version.
tag=${GITHUB_REF_NAME:-}
if [ -f docs/openapi.json ]; then
  sed "s/\"version\": \"0.0.0-dev\"/\"version\": \"${tag#v}\"/" docs/openapi.json > "$out/openapi.json"
fi

cd "$out" && sha256sum -- * > SHA256SUMS && cat SHA256SUMS
