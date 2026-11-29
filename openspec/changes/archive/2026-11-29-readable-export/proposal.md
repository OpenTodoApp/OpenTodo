# Proposal

## Why

With end-to-end encryption on, the export the server writes holds only ciphertext for titles, notes and every other content field, as the spec says ("Consequences for server-side reads and integrations"). That file restores and decrypts elsewhere with the passphrase, but no person and no spreadsheet can read it ([#2108](https://github.com/OpenTodoApp/OpenTodo/issues/2108)). The server can't write a readable file because it never has the plaintext; an unlocked device does. The same issue asks for CSV, which is useful for every account.

## What Changes

- **Readable export, built on the device.** Settings → Data gains a **Readable copy** row. On an unlocked device of an encrypted account, **JSON** downloads a file in the same shape as the own-format export (`opentodo-export` version 1), every content value taken from the device's already-decrypted local data, so the importer reads it like any export. Values the device can't decrypt are left out and counted.
- **CSV for every account.** **Tasks (CSV)** and **Notes (CSV)** download spreadsheet files (UTF-8 with a byte order mark, CRLF line ends, RFC 4180 quoting). The tasks file's headers are the CSV importer's columns, so it imports again as CSV. Projects, sections and labels appear as columns of the task rows; deleted rows are left out.
- **The server never sees plaintext.** The device reads the ciphertext export the server already serves for the structure the file needs (`GET /api/v1/export`, unchanged) and fills in content from its local data. No new route, nothing uploaded, no op written.
- **A one-line warning first.** On an encrypted account every readable download asks first: "This file is not encrypted. Anyone who has it can read your tasks and notes."
- **Re-import into an encrypted account is not changed here.** The import runs on the server, which can't encrypt; today it writes plaintext ops that an unlocked device re-encrypts on sight. That uploads plaintext and seals text the server chose, so it is not a safe path for this file. The docs say so, and design.md lists the options for a later change (a device-side import that writes through the normal stamp-checked write path).

No **BREAKING** change: no new route, no op schema change, no environment variable.

**Out of scope**: re-encrypting an imported readable export (see design, Deferred); a readable ZIP with decrypted attachment files; CSV of other kinds (time entries already have their own CSV); a readable export on a locked device.

ROADMAP.md: none of its rows; this answers issue #2108.

## Capabilities

### New Capabilities

- `readable-export`: the readable JSON and the CSV files a device builds from its local data, their shape, the warning and what the server sees.

### Modified Capabilities

- `end-to-end-encryption`: an unlocked device can make a readable copy of the account's content without the server receiving plaintext; importing such a copy into an encrypted account is documented as sending its text in plaintext.

## Impact

- **Web:** a new `web/src/lib/readableExport.ts` (overlay of local plaintext on the export document, CSV writer), Settings → Data (`DataSettings.tsx`, `settingsCopy.ts`), the 13 catalogs in `web/src/locales/`.
- **Server:** none. `internal/importer` gains a test that imports a readable export fixture the web tests write.
- **Docs:** `docs/import-export.md`, `docs/settings-data.md`, `docs/e2ee.md`.
- **Dependencies:** none.
