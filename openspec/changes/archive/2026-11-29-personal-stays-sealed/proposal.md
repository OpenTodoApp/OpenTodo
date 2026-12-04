# Proposal

## Why

End-to-end encryption seals the person's own projects and leaves shared projects plaintext for their members. While encryption is on, sharing a project is refused (409 `encryption_enabled`), so a project the device holds as personal stays personal for as long as the account encrypts. The device should keep that guarantee on its own: once it holds a project as personal, its content leaves the device sealed until the person changes that on the device. The encrypted re-import (`encrypted-reimport` D4) already keeps its own content sealed this way; this change makes the same guarantee hold for every edit.

## What Changes

- **Projects stay sealed.** The device keeps a local list of the projects it holds as personal: those it creates, those whose content it receives sealed and authenticated under the account key, those it sealed import content for, and those it holds when encryption turns on for it. Every scope decision of end-to-end encryption reads it: the upload, a new file's bytes, the re-write job and its catch-up, and incoming values.
- **Bound to the account key.** The list carries a check value sealed with the key it was built under; a device that unlocks with another account key starts a new list.
- **The re-write job only encrypts** while the account encrypts.
- **Scopes before rows.** A sync response's project scopes are stored before its operations are applied, in one step.
- **The person decides.** Turning encryption off on the device forgets the list, so a project the person shares afterwards is plaintext for its members, and the screen offering it says so. Projects shared before encryption, or shared by others, stay plaintext as before.
- **Import content is held sealed.** An import value is sealed with the account key at upload and its project joins the list, so the device and the server stay in step.

No **BREAKING** change: no op schema change, no wire format change, no server change, no environment variable. The list lives in the device's `meta` table.

**Out of scope:** sharing a project while encryption is on (still refused, `end-to-end-encryption` "Server behaviour for encrypted accounts"); the server and other clients (`ot`), which never decide on scope for the device.

ROADMAP.md: none of its rows; this strengthens the shipped end-to-end encryption.

## Capabilities

### New Capabilities

### Modified Capabilities

- `end-to-end-encryption`: personal projects stay sealed on the device until the person turns encryption off there.
- `data-import`: content written by the device for an encrypted re-import is always uploaded sealed.

## Impact

- **Web:** `web/src/lib/e2ee.ts` (the list and its key check, forgotten when encryption is turned off), `web/src/lib/e2eeSync.ts` (scope resolver, `prepareOutgoing`, `decryptIncoming`, re-write job), `web/src/lib/sync.ts` (scopes stored with the page's operations), `web/src/lib/attachments.ts` (file encryption and the file migration), the turn-off screen and its strings.
- **Docs:** `docs/e2ee.md`, `docs/security/threat-model.md`.
- **Dependencies:** none.
