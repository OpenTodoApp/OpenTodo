# Proposal

## Why

People work through one list over days: a shopping list, a packing list. Each device opens on a fixed start view, so they find the list again on every launch (#2237).

## What Changes

- **Last used** is the first Start view choice in Settings → General → Start view and briefing. With it, the device opens on the list it showed last.
- **A list** is a page of tasks or an overview of lists: Inbox, Today, Upcoming and the other built-in lists, a project, a label, a saved view, the calendar pages (on today), Projects, Labels and Views. A task page, Settings, a new view's query, Help, Notes, Focus and the rituals are not lists, so the list under them stays the last one.
- **Per device.** The device keeps one last list, in its `meta` table like the start view, and records it only while Last used is chosen. Nothing is synced and no op is written.
- **Quiet fallback.** A list that is gone (deleted, archived, no longer shared), in another workspace than the current one, of a feature switched off, or none yet opens the Inbox without a notice, and the choice stays Last used.
- **Launch only.** It applies where the start view already applies: the app, the installed web app or a native shell opening at its root. A deep link, a reload of another page and a notification tap keep their page.

Out of scope: an All projects start view (#2302); this change keeps the start view a list of choices it can join. Advances no ROADMAP item. Not **BREAKING**: no op, field, route or environment variable.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `custom-views`: a Last used start view beside "Start view per device".

## Impact

- `web/src/lib/lastList.ts` (new), `web/src/lib/views.ts` (the `last` start view), `web/src/app/startView.ts`, `web/src/app/Shell.tsx` (remembering), `web/src/app/PreferencesPanels.tsx` (the option), one string in every catalog.
- `docs/views.md` (where Settings links for the start view), `docs/sync.md`.
- No API, op schema, stored server data or dependency change.
