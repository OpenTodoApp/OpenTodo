#!/bin/sh
# A re-run of a release's run publishes only while its tag is the newest final release tag
# (OpenSpec change one-tap-release): a re-run of an older release's docker, plugin or package jobs
# would otherwise move `stable`, the plugins or the package managers back to it, without anyone's
# yes. A release candidate publishes none of those, so it passes. The first attempt of a run is
# not limited (a patch for an older line can still be released): call this only on a re-run.
# Usage: scripts/release/check-newest-tag.sh <tag>. REMOTE (default origin) is for tests.
set -eu
tag=${1:-}
remote=${REMOTE:-origin}
case "$tag" in
  v*-*) echo "$tag is a release candidate"; exit 0 ;;
  v[0-9]*) ;;
  *) echo "::error::$tag is not a release tag" >&2; exit 1 ;;
esac
newest=$(git ls-remote --tags --refs "$remote" 'v*' | sed 's|.*refs/tags/||' | grep -Ex 'v[0-9]+\.[0-9]+\.[0-9]+' | sort -V | tail -n 1)
if [ "$tag" != "$newest" ]; then
  echo "::error::$tag is not the newest release ($newest): a re-run of its run publishes nothing" >&2
  exit 1
fi
echo "$tag is the newest release"
