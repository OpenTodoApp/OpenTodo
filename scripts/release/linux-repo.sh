#!/bin/sh
# The signed APT and RPM repository of `ot` (OpenSpec change ot-package-managers D5), served by
# GitHub Pages from OpenTodoApp/packages. Adds the .deb and .rpm files in <incoming> to the
# checkout <site>, keeps the five newest versions, rewrites the indexes and signs them:
#   opentodo.asc                                   the public key (fingerprint in docs/cli.md)
#   opentodo.repo                                  the DNF/Zypper repository file
#   deb/pool/main/o/opentodo-cli/*.deb
#   deb/dists/stable/{Release,Release.gpg,InRelease}
#   deb/dists/stable/main/binary-{amd64,arm64}/Packages{,.gz}
#   rpm/{x86_64,aarch64}/*.rpm (signed), rpm/repodata (repomd.xml signed)
# The key is SIGNING_KEY (ASCII-armoured private key) with SIGNING_PASSPHRASE, used in a
# temporary GnuPG home that is deleted afterwards. The RPM steps run in Fedora (Docker);
# LINUX_REPO_RPM=skip leaves them out (the tests, which have no Docker).
# Usage: SIGNING_KEY=... SIGNING_PASSPHRASE=... scripts/release/linux-repo.sh <site> <incoming>
set -eu
site=${1:?checkout of OpenTodoApp/packages}
incoming=${2:?directory with the .deb and .rpm files of the release}
: "${SIGNING_KEY:?SIGNING_KEY is not set}"
SIGNING_PASSPHRASE=${SIGNING_PASSPHRASE:-}
KEEP=${KEEP:-5}
BASE_URL=${BASE_URL:-https://opentodoapp.github.io/packages}
FEDORA=quay.io/fedora/fedora:43@sha256:540a478fc25d266a6c63f13050b6dfd6232e9937c8af9025e7eb3c4e6e7d8a51
site=$(cd "$site" && pwd)
incoming=$(cd "$incoming" && pwd)

GNUPGHOME=$(mktemp -d)
export GNUPGHOME
trap 'rm -rf "$GNUPGHOME"' EXIT
chmod 700 "$GNUPGHOME"
printf '%s\n' "$SIGNING_KEY" | gpg --batch --quiet --import
fpr=$(gpg --batch --with-colons --list-secret-keys | awk -F: '/^fpr:/ { print $10; exit }')
[ -n "$fpr" ] || { echo "SIGNING_KEY holds no secret key" >&2; exit 1; }
sign() { gpg --batch --yes --quiet --pinentry-mode loopback --passphrase "$SIGNING_PASSPHRASE" --local-user "$fpr" "$@"; }
gpg --batch --armor --export "$fpr" > "$site/opentodo.asc"

# Keeps the $KEEP newest versions of the files matching a pattern in a directory.
prune() {
  dir=$1 pattern=$2 strip=$3
  # shellcheck disable=SC2086 # the pattern is meant to expand
  versions=$(cd "$dir" && ls -1 $pattern 2>/dev/null | sed -E "$strip" | sort -u -V)
  count=$(printf '%s\n' "$versions" | grep -c . || true)
  [ "$count" -gt "$KEEP" ] || return 0
  printf '%s\n' "$versions" | head -n $((count - KEEP)) | while read -r old; do
    find "$dir" -maxdepth 1 -name "*[_-]${old}[_-]*" -print -delete
  done
}

# --- APT -------------------------------------------------------------------------------------
pool="$site/deb/pool/main/o/opentodo-cli"
dists="$site/deb/dists/stable"
mkdir -p "$pool"
cp "$incoming"/opentodo-cli_*.deb "$pool/"
prune "$pool" 'opentodo-cli_*.deb' 's/^opentodo-cli_(.*)-[0-9]+_[a-z0-9]+\.deb$/\1/'
rm -rf "$dists"
for arch in amd64 arm64; do
  out="$dists/main/binary-$arch"
  mkdir -p "$out"
  : > "$out/Packages"
  for deb in "$pool"/opentodo-cli_*_"$arch".deb; do
    [ -f "$deb" ] || continue
    {
      dpkg-deb -f "$deb"
      echo "Filename: ${deb#"$site/deb/"}"
      echo "Size: $(wc -c < "$deb" | tr -d ' ')"
      echo "SHA256: $(sha256sum "$deb" | cut -d' ' -f1)"
      echo
    } >> "$out/Packages"
  done
  gzip -9nc "$out/Packages" > "$out/Packages.gz"
done
{
  echo "Origin: OpenTodo"
  echo "Label: OpenTodo"
  echo "Suite: stable"
  echo "Codename: stable"
  echo "Architectures: amd64 arm64"
  echo "Components: main"
  echo "Description: The OpenTodo command-line client"
  echo "Date: $(LC_ALL=C date -u '+%a, %d %b %Y %H:%M:%S UTC')"
  echo "SHA256:"
  (cd "$dists" && for f in main/binary-*/Packages main/binary-*/Packages.gz; do
    printf ' %s %s %s\n' "$(sha256sum "$f" | cut -d' ' -f1)" "$(wc -c < "$f" | tr -d ' ')" "$f"
  done)
} > "$dists/Release"
sign --armor --detach-sign --output "$dists/Release.gpg" "$dists/Release"
sign --clearsign --output "$dists/InRelease" "$dists/Release"

# --- RPM -------------------------------------------------------------------------------------
cat > "$site/opentodo.repo" <<REPO
[opentodo]
name=OpenTodo
baseurl=$BASE_URL/rpm/\$basearch
enabled=1
gpgcheck=1
repo_gpgcheck=1
gpgkey=$BASE_URL/opentodo.asc
REPO
if [ "${LINUX_REPO_RPM:-}" != skip ]; then
  for arch in x86_64 aarch64; do
    mkdir -p "$site/rpm/$arch"
    cp "$incoming"/opentodo-cli-*."$arch".rpm "$site/rpm/$arch/"
    prune "$site/rpm/$arch" "opentodo-cli-*.$arch.rpm" "s/^opentodo-cli-(.*)-[0-9]+\.$arch\.rpm\$/\1/"
  done
  # In Fedora: sign every package, then write and sign each architecture's repodata. The
  # passphrase goes in a file of the temporary GnuPG home, never on a command line.
  printf '%s' "$SIGNING_PASSPHRASE" > "$GNUPGHOME/passphrase"
  # The container runs as root: what it writes goes back to the caller, or the temporary folders
  # could not be removed afterwards.
  docker run --rm -e FPR="$fpr" -e OWNER="$(id -u):$(id -g)" -v "$GNUPGHOME:/gnupg" -v "$site/rpm:/rpm" "$FEDORA" sh -euc '
    dnf install -y -q createrepo_c rpm-sign gnupg2 >/dev/null
    export GNUPGHOME=/gnupg
    pass="--batch --pinentry-mode loopback --passphrase-file /gnupg/passphrase"
    for f in /rpm/*/*.rpm; do
      rpmsign --define "_gpg_name $FPR" --define "_gpg_sign_cmd_extra_args $pass" --addsign "$f" >/dev/null
    done
    for d in /rpm/x86_64 /rpm/aarch64; do
      createrepo_c --quiet "$d"
      gpg $pass --yes -u "$FPR" --armor --detach-sign "$d/repodata/repomd.xml"
    done
    chown -R "$OWNER" /rpm /gnupg
  '
fi
echo "signed with $fpr"
