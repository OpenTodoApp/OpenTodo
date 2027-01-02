#!/bin/sh
# Checks a request to release (OpenSpec change one-tap-release), before the owner is asked and
# again after the yes, right before the tag is made: the version is a release version, its tag
# does not exist yet, the commit is on main and its CHANGELOG.md has the version's section.
# The tag's own run checks the rest (every gate of ci.yml) before anything is published.
# Usage: scripts/release/check-release-request.sh <version> <commit>
# (version without the v, such as 1.37.0 or 1.37.0-rc.1; commit as a full SHA).
# REMOTE (default origin) is for tests.
set -eu
version=${1:-}
commit=${2:-}
remote=${REMOTE:-origin}
here=$(dirname "$0")
fail() {
  echo "::error::$1" >&2
  exit 1
}
printf '%s' "$version" | grep -Eqx '[0-9]+\.[0-9]+\.[0-9]+(-rc\.[0-9]+)?' || fail "\"$version\" is not a release version, such as 1.37.0 or 1.37.0-rc.1"
printf '%s' "$commit" | grep -Eqx '[0-9a-f]{40}' || fail "\"$commit\" is not a full commit SHA"
if git ls-remote --exit-code --tags "$remote" "refs/tags/v$version" >/dev/null 2>&1; then
  fail "v$version already exists: a tag never moves, release the next version"
fi
REMOTE="$remote" "$here/check-tag-origin.sh" "$commit"
escaped=$(printf '%s' "$version" | sed 's/\./\\./g')
git show "$commit:CHANGELOG.md" | grep -Eq "^## \[$escaped\]" || fail "CHANGELOG.md at $commit has no section for $version: merge the release pull request first"
echo "v$version on $commit: ready for the owner's yes"
