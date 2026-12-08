#!/bin/sh
# Updates one of the project's manifest repositories (OpenTodoApp/homebrew-tap,
# OpenTodoApp/scoop-bucket, OpenTodoApp/packages; OpenSpec change ot-package-managers D4):
# clones it, runs <command> inside the clone (REPO_DIR names it), then commits and pushes
# what changed. A run that changes nothing commits nothing, so running a publish job again
# is safe. The token (GitHub App, contents write on these repositories only) comes from
# PUBLISH_TOKEN and travels in a header, never in a URL git could print.
# Used by .github/workflows/packages.yml.
# Usage: PUBLISH_TOKEN=... scripts/release/publish-repo.sh <owner/repo> <message> <command> [args...]
set -eu
repo=${1:?owner/repo}
message=${2:?commit message}
shift 2
[ "$#" -gt 0 ] || { echo "no command to run in the clone" >&2; exit 2; }
: "${PUBLISH_TOKEN:?PUBLISH_TOKEN is not set}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
auth="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$PUBLISH_TOKEN" | base64 | tr -d '\n')"
# PUBLISH_REMOTE replaces the GitHub address in the tests.
url=${PUBLISH_REMOTE:-https://github.com/$repo.git}
git -c http.extraheader="$auth" clone --quiet --depth 1 "$url" "$work/repo"
REPO_DIR="$work/repo" "$@"
cd "$work/repo"
git add -A
if git diff --cached --quiet; then
  echo "$repo: nothing to change"
  exit 0
fi
git -c user.name="opentodo-packages[bot]" -c user.email="opentodo-packages[bot]@users.noreply.github.com" commit --quiet -m "$message"
git -c http.extraheader="$auth" push --quiet origin HEAD
echo "$repo: pushed \"$message\""
