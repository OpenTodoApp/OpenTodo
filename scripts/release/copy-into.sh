#!/bin/sh
# Copies a directory's contents into the clone publish-repo.sh made (REPO_DIR).
# Usage: REPO_DIR=... scripts/release/copy-into.sh <src-dir>
set -eu
src=${1:?directory to copy}
: "${REPO_DIR:?REPO_DIR is not set}"
cp -R "$src"/. "$REPO_DIR"/
