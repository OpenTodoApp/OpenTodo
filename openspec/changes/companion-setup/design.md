# Design

## D1. Read when used

`OPENTODO_SETUP_TOKEN_FILE` is validated at start (a path, not both settings) but read at each first-registration attempt,
because the companion that writes it may start after OpenTodo. The file is read with a 1 KB limit; its content is trimmed and
must be at least `MinSetupTokenLen` characters, else that attempt is refused with `setup_token_invalid` and a log line that
names the file, never its content. `GET /api/v1/auth/status` reports `setupTokenRequired` when the file exists and holds a
token. Once an owner exists the file is never read again.

## D2. The code

A row "Connect an app" in Settings → Sessions opens a sheet with the server's address (the origin the page was opened at:
with `OPENTODO_BASE_URL` set the app opens only there) as text with Copy, and the same address as a QR code. The maintainer chose this place (A) on a clickable
prototype over a page "Connected apps" with the code always shown (B) and OpenTodo Family offered among the Features (C);
proposal stories `Proposals/companion-setup` A: Row in Sessions and A: Its sheet. It uses the existing setting-row and
sheet patterns: a secondary "Show code" button on the row, `Dialog` with `placement="sheet"`, the address copied with
`useCopy`. The row's label is the one the Assistants panel uses for AI apps; the description tells them apart. Interface budget unchanged: one row in an existing panel.

## Data model

None.

## Size

No dependency; `QrCode` is already in the app and loaded with Settings.
