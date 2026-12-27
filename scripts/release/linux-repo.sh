#!/bin/sh
# Builds a signed APT and RPM repository: the one of `ot` (OpenSpec change ot-package-managers
# D5), served by GitHub Pages from OpenTodoApp/packages, and the one of the server and `ot`
# (server-linux-repository), served from packages.open-todo.app. Adds the .deb and .rpm files in
# <incoming> to the repository in <site>, keeps the five newest versions of each package,
# rewrites the indexes and signs them:
#   opentodo.asc                                   the public key (fingerprint in docs/cli.md)
#   opentodo.repo                                  the DNF/Zypper repository file
#   deb/pool/main/o/<package>/*.deb
#   deb/dists/stable/{Release,Release.gpg,InRelease}
#   deb/dists/stable/main/binary-{amd64,arm64}/{Packages{,.gz},by-hash/SHA256/*}
#   rpm/{x86_64,aarch64}/*.rpm (signed), rpm/repodata (repomd.xml signed)
# PACKAGES names the packages (default opentodo-cli). What <site> already holds is signed again
# only if this key vouches for it: a .deb the signed index does not list is dropped, one whose
# content differs fails the run, and so does an .rpm without this key's signature. A published
# .rpm is never signed twice, so its checksum stays what clients have in their metadata.
# The key is SIGNING_KEY (ASCII-armoured private key) with SIGNING_PASSPHRASE, used in a
# temporary GnuPG home that is deleted afterwards. The RPM steps run in Fedora (Docker);
# LINUX_REPO_RPM=skip leaves them out (the tests, which have no Docker).
# Usage: SIGNING_KEY=... SIGNING_PASSPHRASE=... scripts/release/linux-repo.sh <site> <incoming>
set -eu
site=${1:?directory of the repository}
incoming=${2:?directory with the .deb and .rpm files of the release}
: "${SIGNING_KEY:?SIGNING_KEY is not set}"
SIGNING_PASSPHRASE=${SIGNING_PASSPHRASE:-}
KEEP=${KEEP:-5}
PACKAGES=${PACKAGES:-opentodo-cli}
BASE_URL=${BASE_URL:-https://opentodoapp.github.io/packages}
FEDORA=${FEDORA:-quay.io/fedora/fedora:43@sha256:540a478fc25d266a6c63f13050b6dfd6232e9937c8af9025e7eb3c4e6e7d8a51}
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

# Keeps the $KEEP newest versions of a package among the files matching a pattern in a directory.
prune() {
  dir=$1 package=$2 pattern=$3 strip=$4
  # shellcheck disable=SC2086 # the pattern is meant to expand
  versions=$(cd "$dir" && ls -1 $pattern 2>/dev/null | sed -E "$strip" | sort -u -V)
  count=$(printf '%s\n' "$versions" | grep -c . || true)
  [ "$count" -gt "$KEEP" ] || return 0
  printf '%s\n' "$versions" | head -n $((count - KEEP)) | while read -r old; do
    find "$dir" -maxdepth 1 -name "${package}[_-]${old}[_-]*" -print -delete
  done
}

# --- APT -------------------------------------------------------------------------------------
dists="$site/deb/dists/stable"

# What is already published: the index must carry this key's signature, and every .deb the
# checksum the index gives it. gpgv, not gpg --decrypt, which accepts a message nobody signed.
# The index is read by the hash its signed Release names, so a run that stopped before it
# uploaded the new Release leaves the old one readable. The previous index stays by its hash
# for one more release, for clients that hold the previous Release.
listed="$GNUPGHOME/listed"
previous="$GNUPGHOME/previous"
: > "$listed"
if [ -f "$dists/InRelease" ]; then
  gpg --batch --export "$fpr" > "$GNUPGHOME/ours.gpg"
  gpgv --quiet --keyring "$GNUPGHOME/ours.gpg" --output "$GNUPGHOME/Release" "$dists/InRelease" 2>/dev/null \
    || { echo "the published InRelease is not signed with $fpr" >&2; exit 1; }
  for arch in amd64 arm64; do
    for index in "main/binary-$arch/Packages" "main/binary-$arch/Packages.gz"; do
      want=$(awk -v f="$index" '$3 == f && length($1) == 64 { print $1 }' "$GNUPGHOME/Release")
      file="$dists/main/binary-$arch/by-hash/SHA256/$want"
      [ -f "$file" ] || file="$dists/$index"
      [ "$want" = "$(sha256sum "$file" | cut -d' ' -f1)" ] || { echo "the published $index does not match its signed Release" >&2; exit 1; }
      mkdir -p "$previous/$arch"
      cp "$file" "$previous/$arch/$want"
      case "$index" in *.gz) continue ;; esac
      awk '/^Filename: / { file = $2 } /^SHA256: / { print $2 "  " file }' "$file" >> "$listed"
    done
  done
fi
find "$site/deb/pool" -type f -name '*.deb' 2>/dev/null | while read -r deb; do
  file=${deb#"$site/deb/"}
  want=$(awk -v f="$file" '$2 == f { print $1 }' "$listed")
  if [ -z "$want" ]; then
    echo "dropped, not in the signed index: $file"
    rm "$deb"
  elif [ "$want" != "$(sha256sum "$deb" | cut -d' ' -f1)" ]; then
    echo "$file differs from the signed index" >&2
    exit 1
  fi
done

for package in $PACKAGES; do
  pool="$site/deb/pool/main/o/$package"
  mkdir -p "$pool"
  for deb in "$incoming/${package}"_*.deb; do
    # A version that is published stays as it is.
    [ -f "$pool/$(basename "$deb")" ] || cp "$deb" "$pool/"
  done
  prune "$pool" "$package" "${package}_*.deb" "s/^${package}_(.*)-[0-9]+_[a-z0-9]+\.deb\$/\1/"
done
rm -rf "$dists"
for arch in amd64 arm64; do
  out="$dists/main/binary-$arch"
  mkdir -p "$out"
  : > "$out/Packages"
  for deb in "$site"/deb/pool/main/o/*/*_"$arch".deb; do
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
  mkdir -p "$out/by-hash/SHA256"
  if [ -d "$previous/$arch" ]; then cp "$previous/$arch"/* "$out/by-hash/SHA256/"; fi
  for f in Packages Packages.gz; do cp "$out/$f" "$out/by-hash/SHA256/$(sha256sum "$out/$f" | cut -d' ' -f1)"; done
done
{
  echo "Origin: OpenTodo"
  echo "Label: OpenTodo"
  echo "Suite: stable"
  echo "Codename: stable"
  echo "Architectures: amd64 arm64"
  echo "Components: main"
  echo "Acquire-By-Hash: yes"
  echo "Description: OpenTodo packages"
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
  # Only packages in their place are kept: createrepo_c would index a hidden or nested file too.
  mkdir -p "$site/rpm"
  find "$site/rpm" -mindepth 1 ! -type d | while read -r f; do
    case "${f#"$site/rpm/"}" in
      */*/* | */.* | .*) rm "$f" ;;
      x86_64/*.rpm | aarch64/*.rpm) ;;
      *) rm "$f" ;;
    esac
  done
  # New files wait here until they are signed.
  new="$GNUPGHOME/new"
  for arch in x86_64 aarch64; do
    mkdir -p "$site/rpm/$arch" "$new/$arch"
    for package in $PACKAGES; do
      for rpm in "$incoming/$package"-[0-9]*."$arch".rpm; do
        [ -f "$site/rpm/$arch/$(basename "$rpm")" ] || cp "$rpm" "$new/$arch/"
      done
    done
  done
  # In Fedora: check what is published, sign the new packages. The passphrase goes in a file of
  # the temporary GnuPG home, never on a command line. The container runs as root: what it writes
  # goes back to the caller, or the temporary folders could not be removed afterwards.
  printf '%s' "$SIGNING_PASSPHRASE" > "$GNUPGHOME/passphrase"
  cp "$site/opentodo.asc" "$GNUPGHOME/opentodo.asc"
  fedora() {
    docker run --rm -e FPR="$fpr" -e OWNER="$(id -u):$(id -g)" -v "$GNUPGHOME:/gnupg" -v "$site/rpm:/rpm" "$FEDORA" sh -euc "
      trap 'chown -R \"\$OWNER\" /rpm /gnupg' EXIT
      dnf install -y -q createrepo_c rpm-sign gnupg2 >/dev/null
      export GNUPGHOME=/gnupg
      pass='--batch --pinentry-mode loopback --passphrase-file /gnupg/passphrase'
      $1"
  }
  # shellcheck disable=SC2016 # expanded in the container
  fedora '
    # A keyring with this key alone: Fedora'"'"'s own keys vouch for nothing here.
    ours() { rpmkeys --dbpath /tmp/keys --define "_pkgverify_level all" --checksig "$1"; }
    rpmkeys --dbpath /tmp/keys --import /gnupg/opentodo.asc
    for f in /rpm/*/*.rpm; do
      [ -f "$f" ] || continue
      ours "$f" >/dev/null || { echo "$f is not signed with $FPR" >&2; exit 1; }
      # An old package under a newer name would pass for that release.
      name=$(rpm -qp --nosignature --qf "%{arch}/%{name}-%{version}-%{release}.%{arch}.rpm" "$f")
      [ "/rpm/$name" = "$f" ] || { echo "$f holds $name" >&2; exit 1; }
    done
    for f in /gnupg/new/*/*.rpm; do
      [ -f "$f" ] || continue
      rpmsign --define "_gpg_name $FPR" --define "_gpg_sign_cmd_extra_args $pass" --addsign "$f" >/dev/null
      ours "$f" >/dev/null
      mv "$f" "/rpm/${f#/gnupg/new/}"
    done'
  for arch in x86_64 aarch64; do
    for package in $PACKAGES; do
      prune "$site/rpm/$arch" "$package" "$package-[0-9]*.$arch.rpm" "s/^$package-(.*)-[0-9]+\.$arch\.rpm\$/\1/"
    done
  done
  # shellcheck disable=SC2016 # expanded in the container
  fedora '
    for d in /rpm/x86_64 /rpm/aarch64; do
      createrepo_c --quiet "$d"
      gpg $pass --yes -u "$FPR" --armor --detach-sign "$d/repodata/repomd.xml"
    done'
fi
echo "signed with $fpr"
