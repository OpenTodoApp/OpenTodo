# Proposal

## Why

The maintainer (2026-12-28): the settings are hard to get around, most pages are dense, people miss the customisations and the features, and the parts that are forms are not intuitive.

An audit of main (71c5c703) at 1280 and 390 px found:

- **Three levels to walk.** 13 sections, about 50 sub-pages and a tree in the navigation pane. The Today limit lives in Tasks › Start view and briefing; the daily focus in Account › Profile.
- **Mixed, long pages.** Theme and density holds the theme, text size, task rows, priority circles, sound and vibration; Layout holds the sidebar and 16 task fields with three buttons each.
- **A grey line under every row**, plus a "Learn more" on most cards: the eye cannot find the thing to change.
- **The effect is invisible.** Detailed rows or outline priority circles make sense only after going back to a list.
- **Technical forms.** The maps settings ask for a "Map tiles" style URL and a "Photon server", with a Save button of their own while the rest saves at once, and no way to see that it works.
- **Hidden features.** Routines, Objectives, Time sectors or the Focus timer are found only by opening Features › All features.

## What Changes

The maintainer chose **"A + Try something new from B"** from the clickable prototypes (canvas "Impostazioni di OpenTodo · prototipi", https://claude.ai/artifact/LKCHiFrXF8Nmq1fNQ191pH):

- **One page per subject, no third level.** 13 pages in five groups: You (Account, Look), Your day (Today, Tasks, Reminders, Capture), Extras (Features), Together and connected (Workspaces, Apps and calendars, AI, Data), This server (People, Server). A page holds its settings in titled groups; a record list or a set-up flow (webhooks, API tokens, backups, users, the sidebar destinations, the task fields…) is one row with its state that opens a detail view. Route ids stay where a page keeps its subject (`appearance` is Look, `general` is Tasks, `notifications` is Reminders, `integrations` is Apps and calendars); `today` is new.
- **See while you choose.** Look, Today, Reminders and the maps settings show a live preview, from sample data, beside the controls (under the header on a phone).
- **One line per row.** No description line under a setting's name; the words go into the choice or the preview. One Help link per page.
- **Scope said once.** A chip beside the title says "On all your devices", "Only on this device" or "Everyone on this server"; a row that differs carries a "This device" tag.
- **Provider choices with Try it.** Map style, address search and speech to text become choice cards with a recommended default; an own address or key shows its field and Try it, which saves and checks with one real request through the server's existing routes.
- **Try something new.** The Settings home lists the features that are off and that the user may turn on, each with a sample of what it does and Turn on.

Out of scope: what any setting does, its default, its storage (synced preference, device setting or server setting) and its op; new features; the native apps' own settings screens (they open these pages). No new route, op field, setting, dependency or environment variable. Not **BREAKING**.

ROADMAP: continues "UX polish (2026-11 feedback)" after `settings-calm` and `settings-rethink`; ROADMAP.md itself is not edited (maintainer, 2026-12-22).

## Capabilities

### Modified Capabilities

- `settings-navigation`: ADDED "Today settings page", "Live preview beside the settings", "One line per setting row", "Where a setting applies, said once", "Provider choices with Try it", "Try something new on the Settings home"; MODIFIED "Settings groups", "Settings sub-pages", "Sub-page navigation", "Settings sections and routes", "Settings overview", "Account and General section contents", "Legacy settings addresses".

## Impact

- `web/src/app/settingsSections.ts`, `SettingsView.tsx`, `SettingsHome.tsx`, the page components (`AppearanceSection`, `TasksSettings`, `NotificationsSettings`, the server defaults), `settingsIndex` (search), `router` legacy table, `lib/settingsCopy` (descriptions removed), the help screens' names, the Settings stories and their baselines, `docs/settings*.md`.
- New UI pieces: `SettingsPreview` (Look, Today, Reminders, Maps samples), a scope chip, choice cards with Try it. All in `web/src/ui` or `web/src/app`; the first-load budget is unaffected (Settings is lazy).
