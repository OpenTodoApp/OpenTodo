# Companion setup: a setup token from a file, and a code to connect an app

## Why

OpenTodo Family starts OpenTodo beside itself in one Compose file. To install with no settings (OpenTodo Family change
`install-in-one-step`), Family must be the one that creates OpenTodo's first account, so that nobody else on the home
network claims the server while it starts. Today the only guard is `OPENTODO_SETUP_TOKEN`, which a person has to invent
and type into a `.env`. And a Family, an app or a phone that wants to reach an existing OpenTodo has to have its address
typed by hand.

## What Changes

- **`OPENTODO_SETUP_TOKEN_FILE`**, optional: the setup token read from a file, like the other `_FILE` settings
  (`OPENTODO_GOOGLE_CLIENT_SECRET_FILE`, `OPENTODO_BACKUP_PASSPHRASE_FILE`). It is read when the first account is created,
  not only at start, so a companion can write it after OpenTodo started. Setting both it and `OPENTODO_SETUP_TOKEN` is an
  error. A missing or empty file means no token, as when neither is set.
- **A code to connect an app.** Settings → Sessions, beside Connected apps, shows "Connect an app" with this server's
  address as text and as a QR code (the existing `QrCode`). Nothing secret is in it: the app still signs in.

Not **BREAKING**: no new mandatory environment variable, no change to the op log.

Advances OpenTodo Family's stage 0.4 ("installs anywhere"); in this repository, self-hosting.

## Out of scope

- Signing an app in through the code (a device-pairing flow): the code carries the address only.
- Any change to how the first account is guarded when neither setting is used.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `self-hosting`: the setup token can come from a file.
- `account-access`: a code to connect an app.

## Impact

`internal/config` and `internal/auth` (read the file at first registration), Settings → Sessions, docs
(`docs/self-hosting/`), `changelog.d/Added/companion-setup.md`. No dependency.
