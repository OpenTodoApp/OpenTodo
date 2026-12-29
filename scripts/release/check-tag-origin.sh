#!/bin/sh
# Checks that a release tag points at a commit on main before any job reads a signing
# key. main takes changes only through pull requests with CI (its ruleset), so a release
# ships only code that went through them; other branches have no such rule.
# Usage: scripts/release/check-tag-origin.sh [commit] (default: GITHUB_SHA, then HEAD).
# REMOTE (default origin) is for tests.
set -eu
commit=${1:-${GITHUB_SHA:-HEAD}}
remote=${REMOTE:-origin}
if [ "$(git rev-parse --is-shallow-repository)" = true ]; then
  git fetch --quiet --no-tags --filter=blob:none --unshallow "$remote" "+refs/heads/main:refs/remotes/$remote/main"
else
  git fetch --quiet --no-tags "$remote" "+refs/heads/main:refs/remotes/$remote/main"
fi
if git merge-base --is-ancestor "$commit" "refs/remotes/$remote/main"; then
  echo "$commit is on main"
  exit 0
fi
echo "::error::$commit is not on main: tag a commit that was merged there" >&2
exit 1
