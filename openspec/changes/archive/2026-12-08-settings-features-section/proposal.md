# Proposal

## Why

The maintainer, 2026-12-08: Features must be more visible, a first-class part of Settings. Today the optional features (Habits, Goals, Objectives, Time sectors, Energy levels, Billing, Unlinked mentions, Formatting button) sit on the last sub-page of General, at `/settings/general/features`, as plain rows: a name, a line and a switch. Nothing says what a feature looks like, where it lives or where to read about it, and someone looking for "what can this app do" does not think of General.

## What Changes

- Features becomes its own Settings section, `/settings/features`, in the App group right after General. It is listed in the pane, on the Settings home and in the phone's section list. General no longer has a Features sub-page.
- Each feature is one row: its icon, its name, its one-line description ending in "Learn more", which opens that feature's guide beside the page, and its switch. Goals is in the specified order, which missed it.
- The rows are in two groups: **Planning** (Habits, Goals, Objectives, Time sectors) and **Tasks and notes** (Energy levels, Billing with its snippets, Unlinked mentions, Formatting button). The Learn more of a row is in the line's own colour, underlined, so the names lead.
- `/settings/general/features`, its anchors and the earlier How you work anchors open the new section; the address is replaced in place. In-app links ("Manage features" in How you work and on the Goals screen) open it.
- The guides name the new place, and each feature's guide declares a screen id `features/<feature>` so Learn more lands on its section.

Nothing new is stored: each switch keeps its synced `user_prefs` field, works offline and keeps the feature's data when off. Sync, the op schema and the server are untouched.

Out of scope: the workspace feature switches (Workspaces → Features), new features, what each feature does.

Advances the ROADMAP section "UX polish (2026-11 feedback)".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `settings-navigation`: "Settings sections and routes" (a `features` section), "Settings groups" (Features after General), "Account and General section contents" (General without Features), "Legacy settings addresses" (`general/features` → `features`), "Settings sub-pages" (General's list), "Features page" (its own section, rows with icon, line, Learn more and switch, in two groups).
