# Design

## Context

`FeaturesSettings.tsx` renders one `SettingsSection` of `SettingRow`s; the copy (name and one line per feature) is already in `settingsCopy.ts` under `features`. The page is registered as `general/features` in `settingsSections.ts`, `settingsPages.tsx` and the settings index. `SettingRow` has no icon, and the only "Learn more" is at the end of a section's line (`LearnMore`, which opens a Help screen id).

## Decisions

### D1. A section of its own, after General

`features` joins `SETTINGS_SECTION_IDS` after `general`, in the App group, with the `sliders-horizontal` icon and the line "Habits, Goals, Time sectors, Billing and other optional features". A section without sub-pages is one page (like About and Data), so the pane shows one row and the page opens directly. Placing it right after General keeps it near the top of the App group without moving General.

Rejected: first in the App group (moves General, which people expect first), a group of its own (one section in a group adds a heading for one row).

### D2. A row with an icon and a Learn more

`SettingRow` takes an optional `icon`: a muted icon in a fixed column before the label and line, top-aligned with the label. Only the Features page uses it now; it is a primitive prop so the anatomy stays one component. Its line ends with `LearnMore` (the one element every Learn more comes from), opening the feature's Help screen `features/<id>`, which each guide declares in its front matter (`screens: [features/habits]`, `method/set-up.md#energy-levels`, `note-links.md#unlinked-mentions`, `formatting-row.md`). The accessible name stays "Learn more: Habits". With eight in a column, the accent would lead the eye before the names, so a row's Learn more takes the line's muted colour (`LearnMore quiet`), underlined. A row with an icon puts its switch on the label's line, top-aligned, also on a phone. Icons avoid those the pane already uses for something else (`at-sign` for mentions, not `link`, which is Integrations).

Rejected: an "Open" link per feature (only Habits and Goals have a place; the Habits row already says where it went once turned on), a card per feature (larger, and the page stops reading as a list of switches).

### D3. Two groups

Eight rows in one list read as a wall. Two `SettingsSection`s, "Planning" (what the week and the year are for) and "Tasks and notes" (what a task or note carries, Energy levels included), each with no line of its own; the page lead keeps "Optional features you can turn on or off. Turning one off keeps your data." with Learn more to `settings/features`.

### D4. The old address

`parseRoute('/settings/general/features')` returns `{ section: 'features' }` and `canonicalPath` replaces it, like the other legacy ids. The page's earlier anchors (`habits`, `time-sectors`, …) move to the index entry of the new section, so `/settings/account/profile#habits` opens Features at the Habits row.

## Risks

- Bookmarks and help links to `/settings/general/features` keep working through D4; tests cover it.
- Thirteen sections: the phone list is one row longer. Accepted: this is the point of the change.
