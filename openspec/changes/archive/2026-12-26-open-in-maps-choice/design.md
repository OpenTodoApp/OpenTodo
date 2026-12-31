## Decisions

**D1 Per device.** The choice is a device preference (`opentodo.mapsApp`), like the app badge: a phone and a computer often want different apps, and Automatic already differs per device. Nothing joins the op schema.

**D2 https only.** A custom link is used only when it is `https://` with a host and holds both `{lat}` and `{lon}`; anything else (another scheme, a missing coordinate) reads as Automatic, so a stored value can never become a `javascript:` or other link.

**D3 Presets.** Google Maps uses its documented search link (`/maps/search/?api=1&query=lat,lon`), Apple Maps `maps.apple.com/?ll=…&q=…`, OpenStreetMap the existing link. Other providers go through Custom rather than more presets.
