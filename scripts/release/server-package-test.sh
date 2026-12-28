#!/bin/sh
# Installs, upgrades, removes and installs again the server's Linux package on a machine or
# container with a running systemd (OpenSpec change server-packages D6), and checks that the
# service follows and that the data survives every step. Run as root, on a throwaway machine:
# it installs a service and leaves its data behind.
# Usage: scripts/release/server-package-test.sh <old package> <new package> (both .deb or both .rpm)
set -eu
old=${1:?old package} new=${2:?new package}
base=http://127.0.0.1:8080
mail=owner@example.com pass='correct horse battery'

step() { echo "== $*"; }
fail() { echo "FAILED: $*" >&2; systemctl status opentodo --no-pager >&2 || true; journalctl -u opentodo --no-pager -n 40 >&2 || true; exit 1; }
healthy() {
  for _ in $(seq 60); do
    if curl -fsS -m 2 "$base/healthz" >/dev/null 2>&1; then return 0; fi
    sleep 0.5
  done
  fail "the server does not answer"
}
sign_in() {
  curl -fsS -m 10 -H 'Content-Type: application/json' -d "{\"email\":\"$mail\",\"password\":\"$pass\"}" "$base/api/v1/auth/login" >/dev/null \
    || fail "the owner cannot sign in after $1"
}
pid() { systemctl show -p MainPID --value opentodo; }

case "$new" in
  *.deb)
    kind=deb
    # Keep the changed settings when the package brings new defaults, as an unattended upgrade does.
    put() { dpkg --force-confold -i "$1"; }
    remove() { dpkg -r opentodo; } ;;
  *.rpm)
    kind=rpm
    # The packages are not signed until a repository serves them.
    put() { rpm -U --nosignature --oldpackage --replacepkgs "$1"; }
    remove() { rpm -e opentodo; } ;;
  *) echo "neither a .deb nor a .rpm: $new" >&2; exit 2 ;;
esac

step "install the old version"
put "$old"
if [ "$kind" = rpm ]; then
  [ "$(systemctl is-active opentodo || true)" = inactive ] || fail "the .rpm started the service by itself"
  systemctl enable --now opentodo
fi
healthy
systemctl --quiet is-enabled opentodo || fail "the service does not start at boot"
[ "$(stat -c '%U %a' /var/lib/opentodo)" = "opentodo 700" ] || fail "data directory: $(stat -c '%U %a' /var/lib/opentodo)"
[ "$(stat -c '%U %a' /etc/opentodo/opentodo.env)" = "root 600" ] || fail "settings: $(stat -c '%U %a' /etc/opentodo/opentodo.env)"
[ "$(stat -c %U "/proc/$(pid)")" = opentodo ] || fail "the server runs as $(stat -c %U "/proc/$(pid)")"
# 1F90 is port 8080, an address of zeros every interface.
if grep -qE ' 0+:1F90 ' /proc/net/tcp /proc/net/tcp6; then fail "the server listens on every address"; fi
curl -fsS -m 10 -H 'Content-Type: application/json' -d "{\"email\":\"$mail\",\"password\":\"$pass\",\"name\":\"Owner\"}" "$base/api/v1/auth/register" >/dev/null || fail "cannot create the owner"

step "settings are used"
echo 'OPENTODO_ADDR=127.0.0.1:8099' >> /etc/opentodo/opentodo.env
systemctl restart opentodo
base=http://127.0.0.1:8099
healthy

step "upgrade"
before=$(pid)
put "$new"
healthy
[ "$(pid)" != "$before" ] || fail "the old process still runs"
grep -q '^OPENTODO_ADDR=127.0.0.1:8099$' /etc/opentodo/opentodo.env || fail "the upgrade replaced the settings"
sign_in "the upgrade"

step "an upgrade leaves a stopped service stopped"
systemctl stop opentodo
put "$new"
[ "$(systemctl is-active opentodo || true)" = inactive ] || fail "the upgrade started a stopped service"
systemctl start opentodo
healthy

step "remove"
remove
if curl -fsS -m 2 "$base/healthz" >/dev/null 2>&1; then fail "the server still runs"; fi
[ ! -e /usr/bin/opentodo ] || fail "the program is still there"
[ -f /var/lib/opentodo/opentodo.db ] || fail "removing the package deleted the data"

step "install again on the same data"
put "$new"
if [ "$kind" = rpm ]; then
  # rpm keeps changed settings as .rpmsave and writes the default file.
  base=http://127.0.0.1:8080
  systemctl enable --now opentodo
fi
healthy
sign_in "installing again"

if [ "$kind" = deb ]; then
  step "purge"
  dpkg -P opentodo
  [ ! -e /etc/opentodo/opentodo.env ] || fail "purge left the settings"
  [ -f /var/lib/opentodo/opentodo.db ] || fail "purge deleted the data"
fi
echo "the $kind package passed"
