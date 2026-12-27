#!/bin/sh
# Publishes the release's packages to the APT and RPM repository at packages.open-todo.app, a
# Cloudflare R2 bucket (OpenSpec change server-linux-repository D2): fetches what is published,
# has linux-repo.sh check it, add <incoming> and sign the indexes, then uploads in the order
# that keeps the repository usable: packages, indexes, signatures, and only then deletes what
# the indexes no longer name. Running it again repairs an interrupted run.
# Needs the AWS CLI. The bucket is R2_BUCKET at R2_ENDPOINT; AWS_ACCESS_KEY_ID and
# AWS_SECRET_ACCESS_KEY are a token that reaches this bucket alone. SIGNING_KEY and
# SIGNING_PASSPHRASE go to linux-repo.sh.
# Used by the server-repo job of .github/workflows/packages.yml.
# Usage: R2_ENDPOINT=... R2_BUCKET=... scripts/release/r2-repo.sh <incoming>
set -eu
incoming=${1:?directory with the .deb and .rpm files of the release}
: "${R2_ENDPOINT:?R2_ENDPOINT is not set}" "${R2_BUCKET:?R2_BUCKET is not set}"
export AWS_DEFAULT_REGION=auto
# R2 does not take the checksums newer AWS CLIs add to every request.
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
here=$(cd "$(dirname "$0")" && pwd)
site=$(mktemp -d)
trap 'rm -rf "$site"' EXIT
s3() { aws --endpoint-url "$R2_ENDPOINT" s3 "$@" --only-show-errors; }
bucket="s3://$R2_BUCKET"

for d in deb rpm; do
  mkdir -p "$site/$d"
  s3 sync "$bucket/$d" "$site/$d"
done
PACKAGES="opentodo opentodo-cli" BASE_URL=${BASE_URL:-https://packages.open-todo.app} "$here/linux-repo.sh" "$site" "$incoming"

# A package file never changes once published; everything else is asked for again every time.
s3 sync "$site" "$bucket" --exclude '*' --include '*.deb' --include '*.rpm' --cache-control 'public, max-age=31536000, immutable'
fresh() { s3 cp "$site" "$bucket" --recursive --cache-control no-cache --exclude '*' "$@"; }
fresh --include 'deb/dists/*/Packages*' --include 'deb/dists/*/by-hash/*' --include 'rpm/*/repodata/*' --exclude '*/repomd.xml*'
fresh --include 'deb/dists/*Release*' --include 'rpm/*/repodata/repomd.xml*' --include opentodo.asc --include opentodo.repo
for d in deb rpm; do
  s3 sync "$site/$d" "$bucket/$d" --delete --cache-control no-cache
done
echo "published to $R2_BUCKET"
