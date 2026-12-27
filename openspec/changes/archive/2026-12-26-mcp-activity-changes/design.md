## Context

The workspace activity route derives events from the op log per entity (`activity.Derive`), reads entities newest first and pages with a `(ts, id)` cursor. Its scopes are the user's own data and the shared projects they are a member of.

## Decisions

**D1. One derivation.** `feedPage` and its filter move to `internal/sync` (`FeedPage`, `FeedFilter`); the REST routes keep their behaviour and call it. A new `ActivityReader` is the union of the workspace readers over every workspace the user belongs to; `WorkspaceReader` serves a named workspace. Events are the same, with the same ids, as the app's activity views.

**D2. Kept-away projects never show.** The filter gains an optional per-event check with the event's project; the tool drops events of projects kept away from assistants (their own switch or an ancestor's, Trash included) and, for `by: others`, the user's own events, inside the page loop, so paging stays exact. A `project_id` naming a kept-away or unknown project is a not-found tool error.

**D3. Values as data.** Every user-written value (task title, project name, author name, changed values) is inside `untrusted_text`. Ciphertext reads as the encryption placeholder; a string longer than 500 characters is cut, at any depth, so one long description cannot flood the context. Opaque document fields and time-entry notes never reach an event (the activity rule already leaves them out).

**D4. Bounds.** `since` and `until` take an RFC 3339 time or a local day in `timezone` (a day for `until` runs to its end). Pages hold at most 200 events, like every list.

## Data model

None: events are derived from the op log, which is read only. Offline devices are unaffected; what a device has not synced yet is not in the server's log and appears once it syncs.

## Risks / Trade-offs

Reading every workspace costs one entity scan per shared project plus the personal scope, as the workspace route already does per workspace. No container size or memory change.
