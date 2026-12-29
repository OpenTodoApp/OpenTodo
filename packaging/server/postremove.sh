#!/bin/sh
# After the opentodo package is gone. The data stays, on purge too: a package
# manager never deletes someone's tasks.
set -e
case "$1" in
  remove | 0)
    if [ -d /run/systemd/system ]; then systemctl daemon-reload || true; fi
    if [ "$1" = remove ] && command -v deb-systemd-helper >/dev/null 2>&1; then
      deb-systemd-helper mask opentodo.service >/dev/null || true
    fi
    ;;
  purge)
    if command -v deb-systemd-helper >/dev/null 2>&1; then
      deb-systemd-helper purge opentodo.service >/dev/null || true
      deb-systemd-helper unmask opentodo.service >/dev/null || true
    fi
    ;;
  *) exit 0 ;;
esac
if [ "$1" != purge ] || [ -d /var/lib/opentodo ]; then
  echo "Your OpenTodo data is still in /var/lib/opentodo. Delete that folder if you no longer need it."
fi
