#!/bin/sh
# Before the opentodo package goes: stop the service, but not for an upgrade
# (dpkg says "upgrade", rpm the number of versions left).
set -e
case "$1" in
  remove | 0) ;;
  *) exit 0 ;;
esac
if [ -d /run/systemd/system ]; then systemctl stop opentodo.service || true; fi
if [ "$1" = 0 ]; then systemctl --no-reload disable opentodo.service >/dev/null 2>&1 || true; fi
