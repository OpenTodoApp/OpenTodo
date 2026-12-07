# Proposal

## Why

The sidebar footer always shows a sync dot, green when all is well, beside the notification bell (#2132, with a screenshot). A healthy sync needs nothing from the person, yet the dot competes with the bell's badge for attention in a row of icons. #1984 and #2354 stopped the words from flickering (#1941); the dot itself stayed. When something is wrong, the dot's colour carries most of the meaning, and on the icon rail it is all there is.

## What Changes

- **Healthy shows nothing.** Synced, syncing, re-syncing after a restore and changes uploading while online show no sync status. The footer row loses the dot. The online pending grace (`sync-pending-grace`) goes with it: changes waiting online are healthy until the sync goes stale.
- **Attention takes the brand line's place.** A state that needs attention takes the one-line slot of the brand line at the sidebar's end, the same height, so nothing moves when it appears or leaves. The brand line returns once sync is healthy.
- **Two severities.** A warning for what recovers on its own (offline, a sync stale for 15 minutes): the hourglass in the warning tone, the words muted. A demo's used-up write budget is a warning too, since it refills and the demo banner explains it. An error for what needs the person (signed out, locked by encryption, two-factor required, a server's limit, a sync error such as a change the server refused): the alert circle, icon and words in the danger tone.
- **Never colour alone.** The words show beside the icon; on the icon rail the icon alone, with the words in its tooltip. The accessible name is the words followed by the detail (the server's sentence, what to do, or when it last synced). A sync error's sentence is announced once and shown in full in a toast on click, in both layouts; the two-line detail under the control goes, since it moved the footer.
- **The healthy details live in Settings.** Settings → Data already shows the status, the pending count and the last sync; the line under its badge now also says whether live updates are connected. The command palette's "Sync now" and pull to sync are unchanged.
- A retry keeps the words and severity it started from (`sync-retry-keeps-words`), with the icon pulsing.

Out of scope: the phone UI's own screens (`web/src/phone`, which shows no sync status), why a sync fails, and the Data settings badge's own labels.

Advances no ROADMAP item; it answers #2132.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: Sync status is quiet (hidden while healthy, warning and error in the brand line's slot); Sidebar structure, Compact sidebar on a desktop, Quiet markers in the sidebar and Running entry pill in the footer (the row has no sync dot); Brand line in the sidebar footer (gives its place to a sync that needs attention).
- `offline-first-sync`: Sync triggers and status (live state in Settings → Data); Sync error visible in compact layouts (label and severity icon, detail announced and in a toast).
- `design-system`: Tooltip primitive (its touch scenario names the sync status, not the dot).

## Impact

- `web/src/app/SyncStatus.tsx`, `web/src/app/SidebarFooter.tsx`, `web/src/app/DataSettings.tsx`, their tests and a new story `web/src/app/syncStatus.stories.tsx`.
- Translation catalogs lose four strings no longer used ("Synced", "{n} pending", "Re-syncing after restore…", "Click to sync now"); no new string.
- `docs/offline-and-sync.md`.
- No server, API, op or data change; no dependency.
