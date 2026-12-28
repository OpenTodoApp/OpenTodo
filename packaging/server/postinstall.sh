#!/bin/sh
# After the files of the opentodo package are in place (OpenSpec change
# server-packages D3, D4). dpkg calls it with "configure" and the version it
# replaces, rpm with the number of versions installed: 1 is a first install.
set -e

case "$1" in
  configure) format=deb; [ -n "$2" ] && upgrade=yes || upgrade=no ;;
  1) format=rpm upgrade=no ;;
  [0-9]*) format=rpm upgrade=yes ;;
  *) exit 0 ;; # dpkg's abort-* calls: nothing to undo
esac

if ! getent passwd opentodo >/dev/null; then
  if getent group opentodo >/dev/null; then own_group="--gid opentodo"; else own_group=--user-group; fi
  # shellcheck disable=SC2086 # one or two words on purpose
  useradd --system $own_group --home-dir /var/lib/opentodo --no-create-home \
    --shell /usr/sbin/nologin --comment "OpenTodo server" opentodo
fi

# An image build or a container has no running systemd: enabling is all there is to do.
running() { [ -d /run/systemd/system ]; }
masked() { [ -L /etc/systemd/system/opentodo.service ]; }

if [ "$format" = deb ] && command -v deb-systemd-helper >/dev/null 2>&1; then
  # Removing the package masked the service. dpkg calls an installation after
  # that with the old version too, as it does an upgrade; the mask tells them apart.
  if masked; then
    deb-systemd-helper unmask opentodo.service >/dev/null || true
    masked || upgrade=no
  fi
  # A service the administrator disabled stays disabled.
  if deb-systemd-helper --quiet was-enabled opentodo.service; then
    deb-systemd-helper enable opentodo.service >/dev/null || true
  else
    deb-systemd-helper update-state opentodo.service >/dev/null || true
  fi
fi
if running; then systemctl daemon-reload || true; fi

if [ "$upgrade" = yes ]; then
  # Only a server that was meant to run is started again, a crashing one included.
  if running; then
    case "$(systemctl is-active opentodo.service 2>/dev/null || true)" in
      active | activating | reloading | failed) systemctl restart opentodo.service || true ;;
    esac
  fi
  exit 0
fi

if [ "$format" = rpm ]; then
  # Fedora and its relatives leave starting a service to the administrator.
  systemctl preset opentodo.service >/dev/null 2>&1 || true
  echo "OpenTodo is installed. Start it now and at every boot with: sudo systemctl enable --now opentodo"
elif running && systemctl --quiet is-enabled opentodo.service 2>/dev/null; then
  # deb-systemd-invoke respects policy-rc.d, the switch against starting services.
  deb-systemd-invoke start opentodo.service >/dev/null || true
fi
echo "While it runs, OpenTodo answers on http://127.0.0.1:8080 (this machine only). It keeps its data in /var/lib/opentodo."
echo "To set it up from another machine, read https://open-todo.app/docs/self-hosting/linux-packages/"
