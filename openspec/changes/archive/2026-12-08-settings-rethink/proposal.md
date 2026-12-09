# Proposal

## Why

Settings has grown to about 200 rows in twelve sections, and the owner cannot find things: the search field matches only a hand-kept list of 86 entries, requires every typed word to match one entry, shows results in the 240 px navigation pane, and the feature switches sit inside the How you work card among the method choices. The Settings page reads as a long list of equal-weight rows, which the owner calls confusing and overwhelming. This change makes Settings findable by any keyword, moves the feature switches to one place, and gives the desktop Settings a home that says what needs attention.

## What Changes

Delivered in three phases, each shippable on its own (see tasks.md):

1. **Find by any words.** The settings index is generated from the settings copy table and the section table instead of a second hand-kept list, so every row is findable. Search matches all typed words across label, keywords, description, section and page, ranks label matches first, shows results full width in the main pane, offers suggested queries when nothing matches, and feeds the command palette. The `/` shortcut stays.
2. **A Features page.** The seven feature switches (Habits, Time sectors, Objectives, Energy levels, Billing with its snippets, Unlinked mentions, Formatting button) move from How you work to General → Features, one row each, with the same synced preferences and the same save behaviour. How you work keeps the method choices and the start guide.
3. **A Settings home on wide screens.** At 1024 px and wider, `/settings` shows a home with a "Needs attention" strip, drawn only from state the app already holds, and one card per group, instead of opening Account beside a list that repeats it.

- **BREAKING**: none. Preferences, operations and API fields are unchanged. Bookmarks to How you work keep working, and old anchors for the moved switches open the Features page.
- No new mandatory environment variable. No new op fields. No new routes beyond `/settings/general/features`.
- Out of scope: changing what any switch does, a new paid or hosted feature, redesigning the Settings rows themselves (anatomy, copy and save behaviour stay as specified), the mobile app's settings screens, and any new search engine or dependency. Typo tolerance is not part of this change.
- ROADMAP.md: no existing row covers Settings. This change advances the "UX polish (2026-11 feedback)" table, and a row for it is added there (see tasks.md).

## Capabilities

### New Capabilities

None. The Features page and the search are behaviours of the existing Settings capability, so they live in `settings-navigation`.

### Modified Capabilities

- `settings-navigation`: the desktop Settings home replaces the Account default; search ranks full-width results and reaches every row; General gains a Features sub-page that lists the feature switches; Account and General contents change accordingly.
- `command-palette`: settings rows are offered in the palette from the same index.
- `habits`: the Habits switch is listed on General → Features, not in How you work.
- `plan-objectives`: the Objectives switch is listed on General → Features, not in How you work.
- `time-sectors`: the Time sectors switch is listed on General → Features, not in How you work.
- `task-energy`: the Energy levels switch is listed on General → Features, not in How you work.
- `billable-tasks`: the Billing switch and Billing snippets are listed on General → Features, not in How you work.
- `note-links`: the Unlinked mentions switch is listed on General → Features, not in How you work.
- `rich-text-editing`: the Formatting button switch is listed on General → Features, not in How you work.

## Impact

- Web client: `web/src/app/SettingsView.tsx`, `settingsSections.ts`, `settingsPages.tsx`, `settingsIndex.ts` (replaced by a generated index), `settingsCopy.ts` (new entries for the Features page and the home; keywords field), `web/src/app/method/HowYouWorkSection.tsx` (switches move out), new Features page under `web/src/app/settings/`, `web/src/ui/Combobox/match.ts` (reused, not forked), the command palette registry, and the keyboard shortcut registry.
- Copy and translations: new settings copy entries in all six languages (`make i18n-check`).
- Docs: `docs/settings.md`, `docs/habits.md`, `docs/goals.md` if present, and the feature guides that say "How you work" for a switch (regenerated with `make docs`).
- APIs and data: none. The switches keep the `user_prefs` fields they use today.
- Dependencies: none. Container image size and memory are unchanged, since the index is built from data the bundle already contains.
- Coordination: the Goals switch (change `goals`, PR #2704, not yet merged) is added to the Features page only when it lands; this change does not depend on it.
