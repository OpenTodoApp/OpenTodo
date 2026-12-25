---
title: Install and offline on an http address
summary: Why the browser offers no install and no offline use on a plain http:// address at home, and how to give your server an https:// one.
audience: admin
specs: [web-app, self-hosting]
screens: []
order: 21
---

# Install and offline on an http address

Browsers install OpenTodo and keep it working offline only on a secure address: one starting with `https://`, or `localhost` on the computer the server runs on. On a plain `http://` address, such as `http://192.168.1.20:8080` on your home network, OpenTodo works while the server is reachable, but the browser offers no install option (or installs a shortcut that needs the server), and when the server is off the page doesn't open at all; Edge and Chrome also mark the address as not secure. Nothing on the device is blocking it: that is how browsers treat `http://`.

Give the server an `https://` address and open OpenTodo there:

- **Tailscale**: its https name works at home and away, with no certificate to install on each device. See [One address at home and over Tailscale](self-hosting/docker.md#one-address-at-home-and-over-tailscale).
- **A reverse proxy** with a certificate, such as Caddy or NGINX Proxy Manager, on your own domain. See [Behind a reverse proxy](self-hosting/docker.md#behind-a-reverse-proxy).
- **A host** that runs OpenTodo for you comes with https.

Then sign in at the new address and [install the app](install-app.md) again. If you only use OpenTodo on the computer it runs on, `http://localhost:8080` is already secure.
