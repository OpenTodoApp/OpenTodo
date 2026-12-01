# Design

## Context

`SyncStatus` (`web/src/app/SyncStatus.tsx`) renders in the sidebar footer row (`SidebarFooter.tsx`) after the bell and the relay mark: a coloured dot, with words beside it for states that need attention, an alert and a two-line detail for a sync error. The store (`useSyncStatus` in `web/src/lib/sync.ts`) publishes `idle`, `syncing`, `reseeding`, `offline`, `error`, `unauthenticated`, `restricted`, `locked` and `limited`. `useShownStatus` holds a settled state through a retry (#2354). `syncStale` turns a quiet sync into a warning after `STALE_SYNC_MS` (15 minutes). Settings → Data (`YourDataView`) already shows the state, the pending count and the last sync time.

## Decisions

### D1: Two severities, from the state alone

`syncSeverity(state, stale)`:

| Severity | States | Look |
| --- | --- | --- |
| healthy | `idle`, `syncing`, `reseeding`, not stale | nothing |
| warning | `offline`, or stale (a reseed included), or `limited` in the demo | `hourglass`, `text-warning`; words `text-muted` |
| error | `error`, `unauthenticated`, `restricted`, `locked`, `limited` (a server's limit) | `circle-alert`, icon and words `text-danger` |

Warning means it goes away by itself: the network returns, the next exchange lands. Error means it waits for the person: sign in, unlock, set up two-factor, free space or ask the owner (a limit holds changes until something changes), or read what the server refused. A demo's write budget is the exception: it refills by itself and the demo banner already explains it, so there it is a warning. Both icons are already in the sprite; both tones are existing tokens. The shape differs as well as the colour, so the rail's icon alone still says which.

A retry keeps the settled state's severity (`useShownStatus`), with the icon pulsing (`motion-reduce:animate-none`).

### D2: The brand line's slot, so nothing moves

The footer row is full (account, assistant, bell, relay, rail controls). An indicator that appears in the row pushes the bell and shortens the name; one on a line of its own grows the footer. The brand line under the row is one quiet 24 px line (44 px on touch, `touch-target`) that only opens About. While sync needs attention, the status takes that slot with the same height and classes (`h-6`, `touch-target`, `mt-1`); once healthy the brand line returns. Nothing else in the sidebar moves. The precedent is the running entry pill taking the name's place.

`SyncStatus` takes a `fallback` (the brand line) and renders it while healthy, so the footer stays one expression and `SyncStatus` alone decides. `SyncStatusView` is the pure rendering for the workbench.

The two-line error detail under the control is gone for the same reason (it grew the footer by two lines). The sentence is in the accessible name and the tooltip (expanded, the tooltip carries only such a detail, never the visible words again), announced once through the `role="alert"` region, and a click shows it in full in a toast in both layouts (it was rail-only).

### D3: Where a healthy sync is read

No new chrome. Settings → Data already reads "Up to date", the pending count and "Last synced"; the muted line under its badge now adds whether live updates are connected, so the badge stays one short word, so `offline-first-sync` "Sync triggers and status" still holds. "Sync now" stays in the command palette, and pull to sync on touch.

### D4: Changes that cannot sync for a long time

No new threshold. Offline is a warning at once and stays until a sync lands, with "Offline · 3 pending"; its accessible name and tooltip add "Last synced {time}" so a long wait is readable. Online, changes that do not go out are caught by the existing `STALE_SYNC_MS` (15 minutes without a successful sync), which turns into "Not synced since {time}". The online pending grace (`PENDING_GRACE_MS`, 5 seconds) goes: changes that wait online while syncs succeed are uploading, which is healthy, and a change the server holds is already `limited` or `error`.

### D5: No new strings

Every word shown already exists in the catalogs ("Offline · {n} pending", "Not synced since {time}", "Last synced {time}", "Signed out", "Locked", "Sync error", the limit and two-factor phrases, "Live updates connected"). "Synced", "{n} pending", "Re-syncing after restore…" and "Click to sync now" are no longer used and leave the catalogs.

## Interface budget

Within `docs/interface-guide.md`'s budget, and lighter: the footer row loses an element; no row of chrome is added above a list, no task property, no sidebar destination, no scroll region and no shortcut. The status reuses the brand line's slot instead of adding a line.

## Phone

`web/src/phone` renders no sync status and is not touched. Below 768 px the drawer's footer is the shared `SidebarFooter`, so it gets the same behaviour.

## Data model

None. No op, field or API change.

## Risks

- A healthy sync is no longer visible at a glance. Settings → Data shows it, and a sync that stops arriving becomes a warning after 15 minutes.
- While sync needs attention the brand line (About, What's new dot) is hidden. It returns as soon as sync is healthy; About is also in Settings.
- Visual baselines of stories that render the sidebar footer change (the dot leaves the row), and the new `Shell/Sync status` stories need baselines.
