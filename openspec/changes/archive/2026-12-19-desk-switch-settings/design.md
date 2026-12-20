## Context

`desks.enabled` is an owner switch (`switchRoutes` in `internal/httpapi/forms.go`): `GET /api/v1/settings/desks` for anyone signed in, `PUT` for the owner, refused on the demo, where the switch is fixed off by `OPENTODO_DEMO`. The web app reads it only in `lib/desk.ts` to explain why "Desk…" can't turn desk mode on.

## Decisions

**D1. A row on All features, not a new page.** Desk is a feature that is off until turned on, so it sits with the others (features-one-list D1), in Work, after Locations. It uses the same `SettingRow` with icon, line, Learn more and switch (D2 there), plus `scope="server"`, the "This server" badge other owner switches carry, since it applies to everyone on the server.

**D2. Only the owner sees it.** Only the owner can change it, and the people who can't already get the reason in "Desk…". A row they could never use would be noise.

**D3. Read and write through `api.desksSwitch`** (`ownerSwitch('desks')`). The row follows the press at once and the server's answer replaces it; a failure goes back to the stored value and shows the error toast. It is disabled until the first read, offline and on the demo.

**D4. No workbench proposal.** One more row of an existing pattern on an existing page; no new layout or pattern.

## Data model

None: the existing `desks.enabled` server setting.

## Interface budget

A settings page: no list chrome, no task properties, no sidebar destination, one scroll region. One row more for the owner.

## Size

No dependency; a few lines in a chunk that is already lazy.
