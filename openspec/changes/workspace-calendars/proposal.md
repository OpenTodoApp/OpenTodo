# Calendars a workspace shares

## Why

A household or a team has calendars that are everyone's: school, the bins, the football club, public holidays, the rota. Today each person has to subscribe to each of them, because a subscription belongs to one account. [#2101](https://github.com/OpenTodoApp/OpenTodo/issues/2101) names this as one of the workarounds a family needs.

It also keeps apps on top of a workspace from showing them. A token limited to a workspace answers `403 token_restricted` on every calendar route, rightly so: it cannot tell the family's calendar from a private one. OpenTodoFamily needs this to say "Bo · dentist 15:30" in Today.

## What Changes

- The person who subscribed can share a calendar with one workspace. Its members see the events in Day and Week, without subscribing.
- Only they see its address, which often is a secret, and only they can change it.
- A token limited to workspaces can read and add the calendars shared with them, and nothing else.

Not a breaking change: no op, no new environment variable, no new dependency, no new outbound request. Nothing is shared until someone does so.

Out of scope: sharing a calendar of a calendar sync connection (Google, CalDAV), sharing one with several workspaces or with a project, a calendar that belongs to a workspace without a person behind it, editing events, and the rest of #2101 (a shared Inbox, shared labels, whole-workspace sharing).

## Decisions

Confirmed by the maintainer on 2026-12-14, as proposed.

1. **Who owns it.** A person does, and shares it. The alternative, a calendar of the workspace itself, survives its author's leaving, but needs its own limits, roles and an answer to who may see the address.
2. **Who may share.** Any member, with their own calendar. The alternative is admins only. Members can already share projects with the workspace.
3. **Hiding one.** Nothing new. "Calendars" already hides a calendar per workspace and syncs the choice.

## Capabilities

### Modified Capabilities

- `calendar-feeds`: sharing a subscription with a workspace; who gets its events; tokens limited to workspaces.
- `calendar-event-edits`: such a token may ask for events and gets none of a connected calendar.

## Impact

One table (a new migration), `internal/calfeed` (list, events, update), `internal/httpapi/calfeed.go`, one choice in Settings → Calendar feeds, `docs/api.md` and the calendar guide. `ROADMAP.md`: one row.
