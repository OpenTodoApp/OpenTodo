# Design

## D1. Read when used

`OPENTODO_SETUP_TOKEN_FILE` is validated at start (a path, not both settings) but read at each first-registration attempt,
because the companion that writes it may start after OpenTodo. The file is read with a 1 KB limit; its content is trimmed and
must be at least `MinSetupTokenLen` characters, else that attempt is refused with `setup_token_invalid` and a log line that
names the file, never its content. `GET /api/v1/auth/status` reports `setupTokenRequired` when the file exists and holds a
token. Once an owner exists the file is never read again.

## D2. The code

A row "Connect an app" in Settings → Sessions opens a sheet with the server's address (`OPENTODO_BASE_URL`, else the origin
the page was opened at) as text with Copy, and the same address as a QR code. Proposal story: `Proposals/companion-setup`
in the workbench before it is built (`docs/design-system.md#proposing-a-design`); it uses the existing sheet and list-row
patterns. Interface budget unchanged: one row in an existing panel.

## Data model

None.

## Size

No dependency; `QrCode` is already in the app and loaded with Settings.
