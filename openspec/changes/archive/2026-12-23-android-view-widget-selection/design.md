# Design

## Context

The web app already computes per-workspace Today, Upcoming and Inbox lists before limiting rows. The global Inbox follows the current workspace and the global Today and Upcoming lists include hidden workspaces. Neither gives the widget the scope the person asked for.

## Goals / Non-Goals

Reuse the existing sheet, task rows and bridge. Keep task filtering, workspace ownership and redaction in the web engine. Leave the fixed widgets and the sync protocol alone.

## Decisions

1. Publish the membership of All workspaces using the same account preference as the switcher, even while a single workspace is open. Supply saved list matches in their owning workspace before applying the row cap. Keep the existing Project widget publication intact. Reading the web app's database from native code would bypass the publishing rules.
2. Keep the sheet's workspace chips and view rows. Apply the checkbox pattern in docs/design-patterns.md to the choices saved together. All is exclusive. A blank choice cannot be saved. One header action, one vertical scroller, the same two control groups and no new shortcuts, task properties or destinations fit the existing budget.
3. Store sets of identifiers in each widget's private preference. Read a legacy single choice as a singleton. Keep All distinct from explicit IDs so adding a workspace only changes All. Recheck membership on every publication. Missing choices cannot broaden a filter.
4. Combine the published rows in a stable order and retain the source list on each line for navigation, occurrence ticks and overflow. Collapse repeated matches across lists while keeping distinct projected dates. Keep the full count for disjoint workspace slices. With truncated overlapping lists the true union is unknown, so omit that total and keep each list's overflow link.

## Risks / Trade-offs

- A web app without per-workspace data cannot supply a fixed selection. Leave those rows unavailable until the app publishes them.
- Widget payloads are bounded. Reuse the bridge's row limits and trimming. Locked publications must omit sensitive content.
- No dependencies, op changes or new server resources. The optional fields add bounded publication data and leave older receivers compatible.
