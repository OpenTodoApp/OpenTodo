#!/bin/sh
# Checks that a release tag points at a commit on main or on a release/* branch, before
# any job reads a signing key. A tag on a commit that never reached those branches is
# refused, so a release only ships code that went through a pull request and CI.
# Usage: scripts/release/check-tag-origin.sh [commit] (default: GITHUB_SHA, then HEAD).
# REMOTE (default origin) is for tests.
set -eu
commit=${1:-${GITHUB_SHA:-HEAD}}
remote=${REMOTE:-origin}
if [ "$(git rev-parse --is-shallow-repository)" = true ]; then
  git fetch --quiet --no-tags --filter=blob:none --unshallow "$remote" \
    "+refs/heads/main:refs/remotes/$remote/main" "+refs/heads/release/*:refs/remotes/$remote/release/*"
else
  git fetch --quiet --no-tags "$remote" \
    "+refs/heads/main:refs/remotes/$remote/main" "+refs/heads/release/*:refs/remotes/$remote/release/*"
fi
for branch in $(git for-each-ref --format='%(refname)' "refs/remotes/$remote/main" "refs/remotes/$remote/release/"); do
  if git merge-base --is-ancestor "$commit" "$branch"; then
    echo "$commit is on ${branch#refs/remotes/$remote/}"
    exit 0
  fi
done
echo "::error::$commit is not on main or a release/* branch: tag a commit that was merged there" >&2
exit 1
