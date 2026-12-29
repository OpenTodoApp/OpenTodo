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

The list holds 13 pages in five groups (You; Your day; Extras; Together and connected, the name it already has in every language; This server). Within a page, settings sit in titled groups. A list of records or a set-up flow (webhooks, API tokens, app passwords, calendar apps, issue sources, backups, audit log, users, single sign-on, outgoing email, sidebar destinations, task fields, your themes, the Focus timer, Notes and Maps settings of Features) is one row with its state and a chevron that opens a detail view at `/settings/<page>/<detail>`, not listed in the pane. This keeps every current address that holds a list or a flow, and removes the overviews whose only job was to list sub-pages.

*Alternative rejected:* keeping sub-pages and only trimming rows (the audit's main pain was the three levels).

### D2. Route ids stay, labels change

`appearance` keeps its name, Appearance (its translated name is in many "Settings → Appearance" paths), `general` Tasks, `notifications` Reminders, `integrations` Apps and calendars; `today` is new. Bookmarks, help screen ids and the search index keep working; the legacy table only grows (`general/start` → `today`, sub-pages that became groups → their page scrolled to the group).

### D3. The preview is sample data, drawn from the real row components

Each page's preview renders sample data with the app's own components: Appearance draws four of the theme preview's sample tasks (theme-editor D9, titles already translated, dates moved to today) with the real `TaskRow`, so the mode, theme, accent, density, task rows, priority circles and full titles reach it through the same root attributes and preferences as every list; Today and Reminders do the same on their pages; Maps draws the sample place, or the place a Test search found, with the app's own map above the map choices on the server's Defaults, which hold other panels too. Sample data, never the user's tasks: no privacy question in screenshots, the same picture in docs, and no load. `SettingsWithPreview` lays the page out by its own width (a container query): from 52 rem the preview is a sticky 20 rem column beside the rows; narrower it stays at the top of the page cut to two rows while the rows scroll under it, so the effect stays in view on a phone too. The preview is `aria-hidden` and `inert` (the controls carry the state) and has no scroll of its own (interface budget: the page keeps its two scroll regions, pane and page). A page with a preview has no lead line and takes the wide column.

Detail views are pages of a section marked `detail`: on no overview and not in the pane, opened from a `SettingsDetailRow` on the section's page, with the section in Back and the breadcrumb. A section whose other pages fold into one (Appearance: Theme and density) is that page at `/settings/<section>`; its old sub-page address opens it through the existing address repair.

### D4. No description lines; words move into choices

`SettingRow` keeps its `description` prop for the Features page only; elsewhere the copy rows' descriptions are removed and, where a name alone is unclear, the row is renamed ("Group by day part" → "Morning, afternoon, evening") or becomes a segmented choice whose labels say the effect ("10 min before"). One Help link per page, in the header. In code, `lineShown` in `settingsCopy.ts` decides: a line shows on Features and About, when it changes with state, and where it says what a choice costs or where data goes (a password change signs out other sessions, a server archive holds sign-in data, the email address lets anyone add tasks, the day-start rule); the copy lint checks that each named line exists. Every other line stays in the table, because the settings search matches it and shows it under the result. A card that is alone on its page still hands its line to the page head, which keeps the page's one lead line (settings-foundation D1).

### D5. Scope chip

`PageHeader` gains an optional `scope` chip ("On all your devices", "Only on this device", "Everyone on this server"); rows get a small `This device` tag where they differ. The repeated "On all your devices" sentences in copy go.

### D6. Provider choices with Try it, through existing routes

Choice cards (the `RadioGroup` with the card look) for the map style, address search and speech to text. Choosing a known provider saves at once (one control, "Settings save behaviour"). The own-address card shows a field and Try it, which saves the field, then runs one request through routes that exist today (a sample search on `GET /api/v1/maps/search`, the style load of `GET /api/v1/maps/style`, the existing `POST /api/v1/settings/stt/test` for speech to text) and reports in one line. No new route and no new outbound target: the request goes where the saved setting already sends it. A failure offers "Put back <last provider that worked>".

### D7. Try something new

The Settings home shows, after Needs attention, up to three cards for features that are off, the same list as the sidebar's features button (`lib/featureDiscovery.ts`, new-features-come-back): a feature a release added and the account has not been offered yet first, then the workspace's features in the setup's discovery order for its owner and admins while online, then the person's own off-by-default switches (People, Goals, Objectives where Reviews is allowed, Time sectors, Energy levels, Billing). Each card has its icon, name, line and Turn on, which calls the same setter as the Features row; showing a new feature records it as offered (`markTipsOffered`), as opening the sheet does. A link names how many more are off and opens the Features page. Not on the demo. Below 1024 px the cards follow the page list, one per row. This complements, not replaces, the sidebar's button.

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
