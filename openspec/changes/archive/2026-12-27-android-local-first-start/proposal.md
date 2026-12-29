## Why

Opening a cached task or habit on Android can still wait two seconds for the account check. A cold start can also spend its first frame showing the previous list when the person asked for a detail page. When a reminder links to a habit by task ID, the phone can also waste time preparing the ordinary task editor.

## What Changes

- Let a visible Android app begin reading the device's copy while the first status request is in flight.
- Check the local owner and respect the existing lock, encryption, enrolment and account boundaries. Keep sync and relay waiting for the status result.
- Start the requested detail without first drawing an unrelated saved list. Keep the saved list on ordinary launches.
- Prepare the habit page directly when a task link names a cached habit series. Keep the task editor for ordinary tasks and individual occurrences.

This advances offline use and the native surfaces in ROADMAP.md. Other clients and background actions keep their existing startup behavior.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `offline-first-sync` — a matching local Android account can start sooner.
- `native-shells` — opening a detail takes precedence over a saved list image.

## Impact

The engine still owns session and data decisions. Android selects the launch path. No new storage, dependencies, permissions, server routes or operations.
