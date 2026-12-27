---
title: Your first install
summary: Never run a server before? Where OpenTodo can run (no server at all, a laptop, a NAS, a Raspberry Pi), how your phone and laptop reach it, and https at home with Tailscale without opening ports.
audience: admin
specs: [self-hosting]
screens: []
order: 0
---
# Your first install

This page is for you if you have never run a server. It answers three questions in order, and then sends you to the one page you need. The [handbook](README.md) has everything else, once OpenTodo runs.

1. [Where can it run?](#1-where-can-it-run)
2. [How do my phone and laptop reach it?](#2-how-do-my-phone-and-laptop-reach-it)
3. [How do I get https at home?](#3-https-at-home-with-tailscale)

## 1. Where can it run?

OpenTodo is one program with one data folder. It runs on any computer that stays on while you use it. Pick the first row that fits you:

| You have | Pick | Page |
| --- | --- | --- |
| No server, and you don't want one | **PikaPods**: a managed OpenTodo from $2.00 a month. Updates, backups to your own storage and https are handled; nothing to install. | [Running on PikaPods](pikapods.md) |
| A Synology NAS | Container Manager, by pasting one file | [Running on Synology](synology.md) |
| Another NAS or home server | Its app store: Unraid, TrueNAS, CasaOS and ZimaOS, Umbrel, Runtipi, Cosmos Cloud | the [platform table](README.md#1-install) |
| Home Assistant | The add-on | [Running as a Home Assistant add-on](home-assistant-addon.md) |
| A Raspberry Pi or another small Linux computer | Docker | [Running with Docker](docker.md) |
| Only your laptop | Docker Desktop (below) | [Running with Docker](docker.md#plain-docker-run) |

A household runs comfortably on a Raspberry Pi 3 ([Sizing](README.md#8-sizing)). If you are unsure, start with PikaPods: you can move your data to your own server at any time ([Move to your own server](pikapods.md#move-to-your-own-server)).

### Only a laptop

Yes, you can skip the NAS. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/), open a terminal and run:

```bash
docker run -d --name opentodo --restart unless-stopped -p 8080:8080 -v opentodo-data:/data ghcr.io/opentodoapp/opentodo:stable
```

To open a terminal, use **Terminal** on a Mac (Applications › Utilities) or **PowerShell** on Windows (Start menu).

Docker Desktop must be running before you run the command; an error like "failed to connect to the docker API" means it isn't, so start Docker Desktop, wait until it says it is running, and try again.

OpenTodo's port is 8080: the number after the colon in its address, which `-p 8080:8080` publishes on the laptop.

Open <http://localhost:8080> and create your account: **the first visitor becomes the owner**. Your tasks live in the `opentodo-data` volume on the laptop.

Keep in mind: your phone can only reach OpenTodo while the laptop is on and awake. The installed app (it needs [https](#3-https-at-home-with-tailscale)) keeps working offline and catches up when the laptop is back, but a NAS, a Pi or PikaPods is always there.

## 2. How do my phone and laptop reach it?

Every device opens OpenTodo in a browser, at the server's address. There are three ways, from simplest to most complete:

| Way | Works from | Address looks like | https |
| --- | --- | --- | --- |
| Your home network | only at home, on the same Wi-Fi | `http://192.168.1.20:8080` | no |
| [Tailscale](#3-https-at-home-with-tailscale) | anywhere, only your own devices | `https://nas.example-tailnet.ts.net:8443` | yes |
| A domain with a reverse proxy | anywhere, anyone with the address | `https://todo.example.com` | yes |

**Your home network** needs nothing extra: find the server's address (your NAS's or router's page lists it; on a laptop, its Wi-Fi details), and open `http://<that address>:8080` on the phone. Tasks, projects, sync, sharing and attachments all work. If you can't find a home-network address, skip to [Tailscale](#3-https-at-home-with-tailscale), which gives you an address of its own.

What needs https: installing the app on your phone's home screen, working offline, push notifications, passkeys and end-to-end encryption. Browsers only allow them on https addresses. For those, use Tailscale.

**A domain with a reverse proxy** means opening ports on your router to the internet; it is covered in the [handbook](README.md#3-reverse-proxy-and-tls) and on each platform's page. You don't need it to use OpenTodo at home and on the go.

## 3. https at home with Tailscale

[Tailscale](https://tailscale.com/) connects your own devices into a private network (a *tailnet*), wherever they are, without opening ports on your router. It can also give OpenTodo an https address with a real certificate. Nobody outside your tailnet can reach OpenTodo at all. The personal plan is free.

1. Create a Tailscale account, and install Tailscale on the machine that runs OpenTodo, on your phone and on your laptop. Sign in to the same account on each.
2. In the [Tailscale admin console](https://login.tailscale.com/admin/dns), under **DNS**, turn on **MagicDNS** and **HTTPS Certificates**.
3. On the machine that runs OpenTodo, publish OpenTodo's port on the tailnet over https:

   ```bash
   tailscale serve --bg --https=8443 http://localhost:8080
   ```

   The command prints the address, for example `https://nas.example-tailnet.ts.net:8443`. It stays on after a restart; `tailscale serve --https=8443 off` removes it.
4. Set `OPENTODO_BASE_URL` to that address and restart OpenTodo. With Docker, remove the container and run it again with `-e OPENTODO_BASE_URL=https://nas.example-tailnet.ts.net:8443` added (your data stays in the volume).
5. Open that address on every device. Install the app from there. The first https request can fail while the certificate is issued: wait a few seconds and reload.

Your platform's page has the exact steps where they differ: [Synology](synology.md#https-at-home-with-tailscale), [Unraid](unraid.md#tailscale), [Home Assistant](home-assistant-addon.md#tailscale).

With a base URL set, open OpenTodo only at that address; at another one, signing in fails.

## Next steps

- Invite the people you live or work with: [Managing users](docker.md#managing-users).
- Turn on backups, and keep one copy off the machine: [Backups](../backups.md).
- When you are ready for more, read the [handbook](README.md) from step 4.
