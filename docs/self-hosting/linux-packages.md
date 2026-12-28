---
title: Linux packages and Homebrew
summary: Install the OpenTodo server as a .deb or .rpm with a systemd service, or with Homebrew on a Mac or Linux - settings, the setup code, upgrades and removal.
audience: admin
specs: [self-hosting]
screens: []
order: 11
---
# Linux packages and Homebrew

Run OpenTodo without Docker, as a service of your system. The packages hold the same program as the [releases](https://github.com/OpenTodoApp/OpenTodo/releases), with nothing else to install.

| System | What to install |
| --- | --- |
| Debian, Ubuntu and relatives | [the `.deb`](#debian-and-ubuntu) |
| Fedora, RHEL, AlmaLinux, Rocky Linux | [the `.rpm`](#fedora-and-rhel) |
| macOS, or Linux with Homebrew | [`opentodoapp/tap/opentodo`](#homebrew) |

These packages are the **server**. The command-line client is a separate package, `opentodo-cli` ([Install `ot`](../cli.md#install)).

## Debian and Ubuntu

```sh
version=$(curl -fsSLo /dev/null -w '%{url_effective}' https://github.com/OpenTodoApp/OpenTodo/releases/latest | sed 's/.*v//')
curl -fLO "https://github.com/OpenTodoApp/OpenTodo/releases/download/v$version/opentodo_$version-1_$(dpkg --print-architecture).deb"
sudo apt install "./opentodo_$version-1_$(dpkg --print-architecture).deb"
```

The service starts at once and at every boot. Go on with [First start](#first-start).

## Fedora and RHEL

```sh
version=$(curl -fsSLo /dev/null -w '%{url_effective}' https://github.com/OpenTodoApp/OpenTodo/releases/latest | sed 's/.*v//')
sudo dnf install "https://github.com/OpenTodoApp/OpenTodo/releases/download/v$version/opentodo-$version-1.$(uname -m).rpm"
sudo systemctl enable --now opentodo
```

The package is not signed. If your system refuses it for that, download it, [check it](docker.md#verifying-the-image-and-downloads) and add `--nogpgcheck`.

## Homebrew

```sh
brew install opentodoapp/tap/opentodo
brew services start opentodo
```

It runs as you and starts when you log in. Homebrew prints where it keeps the data, the settings and the log; `brew info opentodo` shows them again.

## First start

Open <http://127.0.0.1:8080> on that machine and create the owner account.

OpenTodo listens on that machine only. To reach it from others, put a [reverse proxy with https](README.md#3-reverse-proxy-and-tls) beside it and set `OPENTODO_BASE_URL`, or, on a network you trust, set `OPENTODO_ADDR=:8080`. From another machine, the setup screen asks for the [setup code](docker.md#the-setup-code) in the log:

```sh
sudo journalctl -u opentodo | grep setup_code
```

## Settings

| | Linux package | Homebrew |
| --- | --- | --- |
| Settings | `/etc/opentodo/opentodo.env` | `$(brew --prefix)/etc/opentodo/opentodo.env` |
| Data | `/var/lib/opentodo` | `$(brew --prefix)/var/opentodo` |
| Log | `journalctl -u opentodo` | `$(brew --prefix)/var/log/opentodo.log` |
| After a change | `sudo systemctl restart opentodo` | `brew services restart opentodo` |

Write one `NAME=value` per line. Put a value with spaces, quotes, `\` or `#` in single quotes. No setting is required: [configuration reference](configuration.md).

The Linux service may write to its data directory only. Two settings need more, added with `sudo systemctl edit opentodo`:

- A [backup folder](../backups.md#folder-on-the-server) elsewhere, which the user `opentodo` must be able to write to:

  ```ini
  [Service]
  ReadWritePaths=/srv/backups/opentodo
  ```

- A port below 1024:

  ```ini
  [Service]
  AmbientCapabilities=CAP_NET_BIND_SERVICE
  CapabilityBoundingSet=CAP_NET_BIND_SERVICE
  ```

## Upgrade

The Linux packages do not update by themselves: install the new release's file the same way. The service restarts on the new version. With Homebrew:

```sh
brew upgrade opentodo
brew services restart opentodo
```

An upgrade that changes the database keeps [a copy of it first](../backups.md#the-copy-before-an-upgrade).

## Restore and other commands

Run them as the service's user, with its data directory. For [a restore](../backups.md#restore-from-the-command-line), stop the service first. The user `opentodo` must be able to read the archive, so the second line gives it a copy:

```sh
sudo systemctl stop opentodo
sudo install -o opentodo -g opentodo -m 600 backup.tar.gz /var/lib/opentodo/backup.tar.gz
sudo -u opentodo opentodo restore --data-dir /var/lib/opentodo /var/lib/opentodo/backup.tar.gz
sudo systemctl start opentodo
```

## Move from a service you set up yourself

If you followed [the binary as a service](README.md#the-binary-as-a-service), your data is already where the package looks for it.

1. Copy the settings out of `/etc/systemd/system/opentodo.service`, then stop the service and remove your two files. Your unit would otherwise win over the package's.

   ```sh
   sudo systemctl disable --now opentodo
   sudo rm /etc/systemd/system/opentodo.service /usr/local/bin/opentodo
   ```

2. Install the package, put your settings into `/etc/opentodo/opentodo.env` and restart the service.

## Remove

`sudo apt remove opentodo`, `sudo dnf remove opentodo` or `brew services stop opentodo && brew uninstall opentodo`. Your data stays, even after `apt purge`. Delete the data directory yourself when you no longer need it.
