# Proposal

## Why

Some people start from their projects, not from a list of tasks: they open the app, pick a project, then work in it, as Microsoft To Do opens on its lists on a phone. The start view offers task lists, saved views and displays, but not the Projects page, so they tap past the Inbox on every launch (#2302).

## What Changes

- **All projects** is a Start view choice in Settings → General → Start view and briefing, in the Built-in group. With it, the device opens on the Projects page (the Active tab), the same page as **All** next to Projects in the sidebar.
- **Per device**, like every start view: stored in the device's `meta` table as the built-in value `projects`. Nothing is synced and no op is written.
- **Older clients fall back.** An earlier version of the app reading `projects` on the same device opens the Inbox, as it does for any value it does not know (its Settings shows its first choice). From this version on, Settings shows a value it does not know as the Inbox.
- **Focus at launch.** Opened as the start view, the page leaves focus where the browser put it, so shortcuts work at once; opened from the sidebar it still focuses its find field.
- **Launch only.** It applies where the start view already applies: the app opening at its root and the sidebar's Tasks space. A deep link, a reload of another page and a notification tap keep their page.

Out of scope: a start view on a single project (use a saved view or Last used); a Labels or Views start view. Advances no ROADMAP item. Not **BREAKING**: no op, field, route or environment variable.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `custom-views`: an All projects start view beside "Start view per device".

## Impact

- `web/src/lib/views.ts` (the `projects` built-in start view), `web/src/app/PreferencesPanels.tsx` (the option, and an unknown value shown as the Inbox), `web/src/app/startView.ts` and `web/src/app/ProjectsView.tsx` (no autofocus at launch). The label "All projects" is already in every catalog.
- `docs/views.md`.
- No API, op schema, stored server data or dependency change.
