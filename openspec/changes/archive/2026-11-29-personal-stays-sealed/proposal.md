# Proposal

## Why

End-to-end encryption seals the person's own projects and leaves shared projects plaintext for their members. While encryption is on, sharing a project is refused (409 `encryption_enabled`), so a project the device holds as personal stays personal for as long as the account encrypts. The device should keep that guarantee on its own: once it has held a project as personal, its content leaves the device sealed until the person changes that on the device. The encrypted re-import (`encrypted-reimport` D4) already keeps its own content sealed this way; this change makes the same guarantee hold for every edit.

## What Changes

- **Projects stay sealed.** The device keeps a local list of the projects it has held as personal while the account encrypts (and of every project it sealed import content for). Every scope decision of end-to-end encryption reads it: the upload, a new file's bytes, the re-write job and its catch-up, and incoming values. A project on the list is personal on this device whatever memberships later sync responses carry.
- **Recorded before every upload.** The device adds every project it holds as personal right before it prepares a batch, so the list is complete before any response that could carry a membership.
- **The person decides.** Turning encryption off on the device forgets the list, so a project the person shares afterwards is plaintext for its members. Projects first received as shared, shared before encryption, or shared by others stay plaintext as before.
- **Import content is held sealed.** An import value whose target is listed as shared by the time it is uploaded is sealed with the account key instead of being left out, and its project joins the list. Nothing of the import is dropped, so the device and the server stay in step.

No **BREAKING** change: no op schema change, no wire format change, no server change, no environment variable. The list lives in the device's `meta` table.

**Out of scope:** sharing a project while encryption is on (still refused, `end-to-end-encryption` "Server behaviour for encrypted accounts"); projects a device first receives together with a membership; the server and other clients (`ot`), which already never decide on scope for the device.

ROADMAP.md: none of its rows; this strengthens the shipped end-to-end encryption.

## Capabilities

### New Capabilities

### Modified Capabilities

- `end-to-end-encryption`: personal projects stay sealed on the device until the person turns encryption off there.
- `data-import`: content written by the device for an encrypted re-import is always uploaded sealed.

## Impact

- **Web:** `web/src/lib/e2ee.ts` (the list, forgotten when encryption is turned off), `web/src/lib/e2eeSync.ts` (scope resolver, `prepareOutgoing`, re-write job), `web/src/lib/attachments.ts` (file encryption and the file migration).
- **Docs:** `docs/e2ee.md`, `docs/security/threat-model.md`.
- **Dependencies:** none.
