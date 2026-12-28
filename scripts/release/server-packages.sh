#!/bin/sh
# The Linux packages of the server (OpenSpec change server-packages D2): from the release
# binaries opentodo-linux-amd64 and opentodo-linux-arm64 in <dist>, writes
# opentodo_<v>-1_<amd64|arm64>.deb and opentodo-<v>-1.<x86_64|aarch64>.rpm into <dist> with
# nfpm (packaging/server/nfpm.yaml). ARCHES limits the architectures (the package test needs one).
# Used by `make server-packages` and the linux-packages job of .github/workflows/ci.yml.
# Usage: scripts/release/server-packages.sh <version> <dist>
set -eu
version=${1:?version, such as 1.32.0 or v1.32.0}
dist=${2:?directory with opentodo-linux-amd64 and opentodo-linux-arm64}
version=${version#v}
case "$version" in
  [0-9]*.[0-9]*.[0-9]*) ;;
  *) echo "not a release version: $version" >&2; exit 2 ;;
esac
# nfpm at one exact version, the one of linux-packages.sh.
NFPM=${NFPM:-go run github.com/goreleaser/nfpm/v2/cmd/nfpm@v2.49.0}
root=$(cd "$(dirname "$0")/../.." && pwd)
dist=$(cd "$dist" && pwd)

stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
for arch in ${ARCHES:-amd64 arm64}; do
  [ -f "$dist/opentodo-linux-$arch" ] || { echo "missing $dist/opentodo-linux-$arch" >&2; exit 1; }
  rm -rf "${stage:?}"/*
  cp "$root"/packaging/server/* "$stage/"
  cp "$dist/opentodo-linux-$arch" "$stage/opentodo"
  for format in deb rpm; do
    (cd "$stage" && OT_VERSION=$version OT_ARCH=$arch $NFPM package --config nfpm.yaml --packager "$format" --target "$dist/")
  done
done
