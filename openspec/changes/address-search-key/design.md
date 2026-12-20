# Design

## D1. Geoapify as the keyed service

Photon stays the default: free, no key, OpenStreetMap data, can run on the owner's network. For a keyed service the constraint is that a location keeps its coordinates for good. Google's and Mapbox's terms allow that only for a limited time or under a separate "permanent" licence; Geoapify's free plan (3,000 requests a day) allows commercial use with an attribution and has an autocomplete endpoint that ranks by a proximity bias and answers in any language. One keyed service, not a list: every service added is code, docs and a support burden.

The key lives in `settings.SecretsFile` `maps` (`<data>/secrets/`, 0600, excluded from backups), like the SMTP and OIDC secrets; the settings row stores only `geocoder: "geoapify"`. `Effective.Geocoder` is Geoapify only while a key is stored, so a deleted secrets file falls back to Photon instead of breaking search. A new key is tested with one search: a 401/403 refuses it (`400 invalid_input`, the key not stored); an unreachable Geoapify keeps it (only a refusal proves a key wrong). Errors never carry the request URL, which holds the key (`url.Error` is unwrapped).

## D2. The near point

`near=lat,lon` is optional. The client sends the device position only when the Permissions API already says `granted` (no prompt from typing), cached for the page's life, else the first saved place with plain coordinates, else nothing. The client rounds to two decimals and the server rounds again before Photon (`lat`, `lon`) or Geoapify (`bias=proximity:lon,lat`) sees it, so the provider learns a ~1 km square, not a position.

## D3. The form's Address field

A combobox popup like the time field (`datetime/TimeField.tsx`): focus stays in the field, results in a non-modal popover under it, arrows move, Enter picks, Escape closes; 3 characters and a 250 ms pause before a search, nothing while offline or with maps off (then it is the plain field). A pick sets the address and coordinates as "filled" (a later map click replaces them, as it does its own), the name only when none is typed, marks the point as looked up so no reverse search follows, and moves the draft pin on the wide page.

No workbench proposal: the form keeps its fields and layout; the Address field gains the time field's existing suggestion pattern (docs/design-patterns.md "Combobox"), and the Maps card gains one select and one field. Before/after shots go in the pull request.

Interface budget (docs/interface-guide.md): no chrome, task property, sidebar destination, scroll region or shortcut is added.

## D4. Attribution

`GET /maps/search` adds `attribution: {name, url}` while Geoapify answers. The form's result list and the task editor's privacy line show "Powered by Geoapify" linking to geoapify.com; Photon results show nothing new.

## Data model

No op, entity or field changes. Settings row `maps` gains an optional `geocoder` string; the secrets file `maps` holds `geoapify_key`. No dependency; image size and memory unchanged.
