---
title: Maps
summary: The map provider behind task locations - what the server sends to OpenFreeMap and Photon, the tile cache, turning maps off, and running your own providers.
audience: admin
specs: [self-hosting]
screens: []
order: 46
---
# Maps

Task locations can show a map and search addresses ([Locations](../locations-and-places.md)). Maps are **on by default** and are the one outbound destination OpenTodo uses without being configured: **OpenFreeMap** for the map tiles and **Photon** for address search, both built on OpenStreetMap data.

## What reaches the provider

Browsers never contact the provider. They ask your server, which fetches from the provider with the user agent `OpenTodo/<version> (+https://open-todo.app)` and without cookies, tokens or the viewer's address. The provider sees:

- the tiles, fonts and icons of the areas being viewed;
- the text typed into the address search, with a point about a kilometre wide that its results should be near (the device's position when the user has already allowed it, otherwise their first saved location), and the point picked for a reverse search.

It never sees accounts, task content or stored locations. Searches are limited to 30 a minute per user and are not stored.

## Tile cache

Tiles, fonts and icons are kept under `<data>/cache/maps`, at most 200 MB, the least recently used first out. While the provider is unreachable the cached areas still show. The folder is not part of [backups](../backups.md); delete it at any time.

## Turn maps off or change providers

As the owner, open **Settings → Server → Defaults**: switch maps off, or choose **Your own map style** or **Photon server** and type its address. **Test** saves it and tries it at once: the map loads, or the search finds a place, and if it does not, the line says why and offers to put back the default. Each field can also be set by a variable, which wins over Settings and shows there as read-only:

| Variable | Meaning |
| --- | --- |
| `OPENTODO_MAPS` | `on` or `off` |
| `OPENTODO_MAPS_TILES_URL` | a map style URL (default `https://tiles.openfreemap.org/styles/liberty`) |
| `OPENTODO_MAPS_GEOCODER_URL` | a Photon server (default `https://photon.komoot.io`) |

### Address search with an API key

Photon is free and needs no key, but it finds house numbers less reliably than a commercial service. For better results, choose **Geoapify (your API key)** under **Address search**, paste a key from [geoapify.com](https://myprojects.geoapify.com/): its free plan covers 3,000 searches a day, and press **Test**. The server tries the key once before keeping it, stores it under `<data>/secrets/maps.json` (never in backups, never shown again) and sends Geoapify the same things it sends Photon. The results then credit Geoapify, as its free plan asks, beside the OpenStreetMap credit every search shows. **Remove the key** goes back to Photon.

An invalid value stops the server at startup with a message naming the variable. With maps off, the app makes no request to any map route. A [demo instance](demo.md) has maps off unless `OPENTODO_MAPS=on`.

## Run your own providers

Photon runs as one container next to OpenTodo ([komoot/photon](https://github.com/komoot/photon)); point `OPENTODO_MAPS_GEOCODER_URL` at it, private network addresses included. For tiles, any vector style with its sources works, such as your own OpenFreeMap or Protomaps instance. Please credit OpenStreetMap: the map shows the provider's attribution.

On the local network, the server reaches only the two hosts you typed (the style's host and the search host). The tile, font and sprite addresses inside a local style must therefore be on the same host as the style; addresses on other local hosts, and redirects to them, are refused like a webhook to a private address, so a provider cannot point your server at the rest of your network. Link-local and cloud metadata addresses are always refused. On a [hosted service](host-mode.md) the map proxy reaches only public addresses.
