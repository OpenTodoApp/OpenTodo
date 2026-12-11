#!/bin/sh
# The Linux packages of `ot` (OpenSpec change ot-package-managers D3): from the release
# binaries ot-linux-amd64 and ot-linux-arm64 in <dist>, writes the shell completion once
# (the scripts call `ot __complete`, so they are the same on every architecture) and then
# opentodo-cli_<v>_<arch>.deb, opentodo-cli-<v>-1.<arch>.rpm and
# opentodo-cli_<v>_<arch>.apk with nfpm (packaging/nfpm.yaml) into <dist>.
# Used by `make cli-packages` and the linux-packages job of .github/workflows/ci.yml.
# Usage: scripts/release/linux-packages.sh <version> <dist>
set -eu
version=${1:?version, such as 1.16.0 or v1.16.0}
dist=${2:?directory with ot-linux-amd64 and ot-linux-arm64}
version=${version#v}
case "$version" in
  [0-9]*.[0-9]*.[0-9]*) ;;
  *) echo "not a release version: $version" >&2; exit 2 ;;
esac
# nfpm at one exact version; the Go checksum database checks the module it downloads.
NFPM=${NFPM:-go run github.com/goreleaser/nfpm/v2/cmd/nfpm@v2.49.0}
root=$(cd "$(dirname "$0")/../.." && pwd)
dist=$(cd "$dist" && pwd)

for arch in amd64 arm64; do
  [ -f "$dist/ot-linux-$arch" ] || { echo "missing $dist/ot-linux-$arch" >&2; exit 1; }
done

# The completion of the binary this machine can run: the amd64 one on CI's runners.
host=$(uname -m)
case "$host" in x86_64) run=amd64 ;; aarch64|arm64) run=arm64 ;; *) echo "cannot run ot on $host" >&2; exit 1 ;; esac
chmod +x "$dist/ot-linux-$run"
mkdir -p "$dist/completions"
"$dist/ot-linux-$run" completion bash > "$dist/completions/ot.bash"
"$dist/ot-linux-$run" completion zsh > "$dist/completions/_ot"
"$dist/ot-linux-$run" completion fish > "$dist/completions/ot.fish"

stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
for arch in amd64 arm64; do
  rm -rf "${stage:?}"/*
  cp "$dist/ot-linux-$arch" "$stage/ot"
  cp -R "$dist/completions" "$stage/completions"
  for format in deb rpm apk; do
    (cd "$stage" && OT_VERSION=$version OT_ARCH=$arch \
      $NFPM package --config "$root/packaging/nfpm.yaml" --packager "$format" --target "$dist/")
  done
done
ls -1 "$dist" | grep '^opentodo-cli'
