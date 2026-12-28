# Design

## Context

Settings grew one card at a time: 13 sections, about 50 sub-pages, a description line under almost every row and a "Learn more" on most cards. The structure was regrouped twice (`settings-calm`, `settings-regroup`); this change is about the pages themselves. Three clickable directions were drawn on a canvas, at 1280 and 390 px, in Luce and Notte:

- **A · See while you choose**: controls beside a live preview, no description lines, forms as choices with Try it.
- **B · Summary and discovery**: a home of cards that say each subject's values in words, a drawer of a few controls, and "Try something new".
- **C · One list, one level**: macOS/iOS rows with the value on the right and a full page per choice.

The maintainer chose **A, with B's "Try something new" on the Settings home** (2026-12-28).

Proposal stories: `Proposals/settings-see-and-try` (`web/src/proposals/settings-see-and-try.stories.tsx`): Look (computer), Today (computer), Reminders (computer), Maps (computer), Settings home with Try something new (computer), Look (phone). Patterns used from `docs/design-patterns.md`: setting rows, segmented control, switch, page header, settings section.

## Goals / Non-Goals

Goals: a person finds a setting in one step from the list, sees what a choice does before leaving the page, reads no more than a row's name, and meets the features they have not turned on. Non-goals: changing what a setting does, its default or where it is stored; new settings; native settings screens.

## Decisions

### D1. Thirteen pages, no third level; heavy things are detail views

The list holds 13 pages in five groups (You; Your day; Extras; Connected; This server). Within a page, settings sit in titled groups. A list of records or a set-up flow (webhooks, API tokens, app passwords, calendar apps, issue sources, backups, audit log, users, single sign-on, outgoing email, sidebar destinations, task fields, your themes, the Focus timer, Notes and Maps settings of Features) is one row with its state and a chevron that opens a detail view at `/settings/<page>/<detail>`, not listed in the pane. This keeps every current address that holds a list or a flow, and removes the overviews whose only job was to list sub-pages.

*Alternative rejected:* keeping sub-pages and only trimming rows (the audit's main pain was the three levels).

### D2. Route ids stay, labels change

`appearance` is labelled Look, `general` Tasks, `notifications` Reminders, `integrations` Apps and calendars; `today` is new. Bookmarks, help screen ids and the search index keep working; the legacy table only grows (`general/start` → `today`, sub-pages that became groups → their page scrolled to the group).

### D3. The preview is sample data, drawn from the real row components

`SettingsPreview` renders a short Today list (four sample tasks), a sample day, a lock screen with sample reminders, or a sample map, using the same row, circle and chip components as the app with the page's unsaved-or-saved value applied locally, so it shows exactly what the list will show. Sample data, never the user's tasks: no privacy question in screenshots, the same picture in docs, and no load. It sits in a sticky column from 1024 px and under the header below it; it is a labelled region with no controls and no scroll of its own (interface budget: the page keeps its two scroll regions, pane and page).

### D4. No description lines; words move into choices

`SettingRow` keeps its `description` prop for the Features page only; elsewhere the copy rows' descriptions are removed and, where a name alone is unclear, the row is renamed ("Group by day part" → "Morning, afternoon, evening") or becomes a segmented choice whose labels say the effect ("10 min before"). One Help link per page, in the header. The copy lint (settings-navigation "Settings copy lint") gains a check that no row outside Features has a description.

### D5. Scope chip

`PageHeader` gains an optional `scope` chip ("On all your devices", "Only on this device", "Everyone on this server"); rows get a small `This device` tag where they differ. The repeated "On all your devices" sentences in copy go.

### D6. Provider choices with Try it, through existing routes

Choice cards (the `RadioGroup` with the card look) for the map style, address search and speech to text. Choosing a known provider saves at once (one control, "Settings save behaviour"). The own-address card shows a field and Try it, which saves the field, then runs one request through routes that exist today (a sample search on `GET /api/v1/maps/search`, the style load of `GET /api/v1/maps/style`, the existing `POST /api/v1/settings/stt/test` for speech to text) and reports in one line. No new route and no new outbound target: the request goes where the saved setting already sends it. A failure offers "Put back <last provider that worked>".

### D7. Try something new

The Settings home shows, after Needs attention, up to six cards for features that are off and that this user may turn on, in the Features page's order, each with its icon, a sample line, where it shows up, and Turn on, which calls the same setter as the Features row. Cards for workspace switches appear only for the owner and admins. Below 1024 px the cards follow the page list as a row that scrolls sideways. The sample lines are new copy rows, translated like the others. This complements, not replaces, the sidebar footer's "more features" button (decision of 2026-12-15).

## Interface budget

Settings pages are not lists: no task properties; chrome above content stays the page header (title + scope chip) and nothing else; scroll regions: the pane and the page (the preview does not scroll); no new shortcut.

## Risks / Trade-offs

- **A long Account page.** Account gathers Profile, Security, Language and region and Invitations. Mitigation: Security's heavy parts (passkeys, sessions, recent activity) are detail views; "Settings page length" (1.5 screens) still applies and `settings-heights.mjs` checks it.
- **Search and help links.** Every moved card keeps its anchor; the search index is regenerated from the copy rows, and the legacy table covers each old sub-page address (tests per row).
- **Preview drift.** The preview uses the real components, so a change to a row's look shows there too; its stories get baselines.

## Migration

No data migration. Old addresses redirect (D2). Docs (`docs/settings*.md`) and the help screens are updated per page as it ships.

## Data model

None: no op, field, setting or route is added, renamed or removed. Container image and memory unchanged; no dependency.
