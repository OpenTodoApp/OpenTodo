## Context

`desk-forms` serves a public form at `/f/<token>`: its name, its fields, the requester's name and email, files and Send, in the app's colours. The maintainer asked for the team's own logo, text and colour. Three layouts were drawn on a clickable prototype (https://claude.ai/artifact/RwkQHz94msiEBSTpvJ7bmB); the maintainer chose A.

## Decisions

### D1 Data model

Four additive fields on the `form` entity, last writer wins per field like the others, written only by the desk's owner and admins (`CanWrite`, as `redirect_url` and `origins`: they decide what a stranger sees under their link):

- `logo`: the logo's version (a number; 0 is none), written by the server on upload.
- `brand`: text, 0 to 60 characters, one line.
- `intro`: text, 0 to 500 characters; line breaks kept, shown as plain text.
- `accent`: `{input, light, dark, on, button?}`, each `#rrggbb`, or null. The builder derives it with `deriveAccent` (the custom accent of `accent-colour`) when the colour is picked; the server checks only that each value is a colour, and the page sets them as the accent's properties. The form page loads no derivation code.

On an encrypted account desks are refused (`desk-forms` D7); `brand` and `intro` are still marked content, like the form's name. The export carries the fields; the logo's file is in the server's backups.

### D2 The logo

- `PUT /api/v1/forms/{id}/logo` (session or full token; desk owner and admins; the picture as the request body): 401 without credentials, 403 for an editor or viewer, 404 for a form the caller can't read, 400 `invalid_input` for anything but PNG or JPEG by its first bytes, 413 above 1 MB, 400 for more than 4,096 pixels on a side (read from the header before decoding).
- The server decodes it like a profile picture and stores a re-encoded PNG of at most 512 pixels on its longer side at `<data>/form-logos/<form id>.png`, part of the server's backups. Re-encoding drops metadata (a phone photo's place) and anything that is not a picture. `form.logo` holds the logo's version, written by the server through `ApplyStrict` like every other write; the picture is found by the form's id, never by a value a client wrote, so a forged `logo` op can't point a public link at another file. `DELETE` sets it to 0 and removes the file.
- `GET /api/v1/form-logos/{id}` shows it to the desk's members, for the builder.
- `GET /api/v1/forms/{token}/logo`: no authentication, only while the link is live (404 after revocation), `image/png`, `nosniff`, `Cache-Control: public, max-age=3600`, the same rate limits as `GET /api/v1/forms/{token}`. The form definition carries `logo` as its version, never a file name.

### D3 The page (proposal stories `Proposals/desk-form-look`)

- **A: Form page** (chosen): logo (44 px, its own shape, no frame) and brand in one row, then the form's name as the page's only `h1`, the introduction in `text-prose text-muted`, a rule, the form. Background `bg-canvas`, as today.
- **A: Embedded in a site**: no logo and no brand; the name, the introduction and the form.
- **A: Look in the builder**: a section "Look" at the end of the form builder (owner and admins; read-only for editors): Logo with Change and Remove, Name beside the logo, Introduction, Colour (a button opening the app's accent picker, and "Use the app colour").
- The accent applies only inside the page's `main`, through `customAccentStyle`: the Send button, links and focus. The light and dark values keep text readable on both, as for a custom app accent.
- Not chosen: B "Fascia" (the heading on a band in the colour, the form in a card over it: heavy inside a site, and a light colour makes the band's white text unreadable) and C "Due colonne" (a tinted panel beside the form: a second layout to keep for phones).
- Patterns used (`docs/design-patterns.md`): The control for a setting; Words on screen. Decision row added to `docs/design-decisions.md`.

### D4 Copy

No new helper text. A wrong logo file is an inline error naming what is accepted ("Use a PNG or JPEG picture of up to 1 MB."). Labels: Look, Logo, Change, Remove, Name beside the logo, Introduction, Colour, Use the app colour.

## Data model impact

Additive fields `form.logo`, `form.brand`, `form.intro`, `form.accent`; no rename. No new table: the logo is a blob referenced by the form.

## Size impact

No dependency, and no new code in the binary for pictures: avatars already decode and re-encode PNG and JPEG. The form page's chunk grows by under 1 KB gzip; the builder reuses the lazy accent picker.

## Interface budget

The form page is outside the app: no chrome, no sidebar, no list. The builder gains one section at its end. No shortcut.

## Risks

- **A picture as an attack** (script in SVG, polyglot files, decompression bombs): PNG and JPEG only by their bytes, dimensions checked before decoding, re-encoded, served with a fixed type and `nosniff`.
- **A look that impersonates someone else** (a bank's logo on a phishing form): the same risk as any page a user can publish; the link stays revocable, the page keeps `noindex`, and the server owner can revoke any link. Accepted.
- **Unreadable colours**: the derivation adjusts contrast for light and dark, as for the app's own custom accent.
