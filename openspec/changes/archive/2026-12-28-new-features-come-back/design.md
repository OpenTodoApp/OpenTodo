# Design

## D1. What counts

The workspace's features off, for its owner and admins (never in All workspaces), plus the person's own switches that start off: People, Goals, Objectives (only while the workspace allows Reviews, which it lives in), Time sectors, Energy levels and Billing. Switches that start on (Unlinked mentions, Formatting button) and Desk (the server owner's, read over the network) stay in Settings → Features only: turning them off was a choice, not something missed. Habits stays the workspace's tile, as before.

## D2. New features

`NEW_FEATURES` in `web/src/lib/featureDiscovery.ts` lists the features added after the button existed, newest first; the change that ships a new optional feature adds it there. A feature is new to an account while it is in that list, off, and `seen:<id>` is not in `user_prefs.tips`. Opening the sheet writes `seen:<id>` for the new features it shows (one op, offline through the outbox, converging like every `tips` write: the union of ids is kept because each write starts from the synced row and writes run one at a time on a device). Hide this button writes `features` and the same ids.

## D3. After Hide this button

Hidden, the number is the count of new features only, so someone who hid the button sees it again for People and not for Goals or the workspace's switches they had already been shown. Opening the sheet records People, and the button leaves when the sheet closes. The sheet keeps the new features it opened with until it closes, so a tile never jumps while it is read.

## D4. The sheet

Three groups with a short heading each: New, For everyone in this workspace, Just for you. The tile is the setup's (`FeatureTile`, extracted from `WorkspaceFeatures`), with New in place of Off for a new feature. The workspace's tiles need a connection, as before; the person's own write offline. The sheet is its own lazy chunk, so the footer only carries the count.

## Data model

None: `seen:<id>` entries in the existing comma-separated `user_prefs.tips`, which keeps unknown ids.

## Interface budget

No new chrome: the same footer button and sheet. No shortcut. Proposal stories are not needed: the pattern (the footer sheet with tiles) is the one chosen in `start-guide-discovery`; group headings are the Settings section style at meta size.
