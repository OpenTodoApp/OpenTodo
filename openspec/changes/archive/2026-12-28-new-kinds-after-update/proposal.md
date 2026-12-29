# New kinds after an update

## Why

A device whose app is older than the server skips operations on kinds it does not know (people, goals, sections) and its cursor moves on. After the app updates, nothing pulls them again: a person written on the phone while the laptop ran the old build never reaches the laptop. The server has it, and a new device has it; that one laptop does not. `docs/sync.md` said a resync brings them back, but nothing started one.

## What Changes

- The app records each kind it skips with the cursor from before that page. When an update teaches it the kind, the next exchange pulls again from there.
- A device from before this record was kept cannot say what it skipped, so its first exchange after the update pulls once from the start. This also repairs what was missed for the kinds added until now.

## Capabilities

### Modified Capabilities

- `offline-first-sync`: a device gets what it skipped once it knows the kind.

## Impact

`web/src/lib/sync.ts`, `docs/sync.md`, `docs/build-a-client.md`. No server, schema or API change. One full pull per device, once.
