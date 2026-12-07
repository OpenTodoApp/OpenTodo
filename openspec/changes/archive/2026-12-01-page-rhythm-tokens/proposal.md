# Proposal

## Why

The page header has a lot of room to its left and above it, and that room is not even the same everywhere (GitHub issue 2405). Measured at 1280 px, a list (Inbox, Today, a project) wraps itself in 20 px of top padding while every other page starts its header at the surface's top edge, so lists sit 20 px lower; the side gutter is 32 px on every page; Settings adds 64 px of side and 40 px of top padding to its page column. Each view sets its own padding (`px-4 md:px-8` repeated by hand), so nothing keeps them in step. Today and Upcoming also give "Display mode" a header icon of its own, beside Filter, Display options, the menu and Help.

## What Changes

- One page rhythm as spacing tokens in `index.css` (`page-gutter`, `page-top`, `page-row`, `page-gap`, `page-section`), applied by `PageBody` and `PageHeader` only: a 16 px gutter on a phone (unchanged) and 24 px from 768 px (was 32), 8 px above a 40 px header row (was 0 or 20 above a 46 px row), 12 px between the header and the content, a day page's head 16 px above it.
- The room above the header is part of the sticky header, so a list no longer needs the `--page-head-top` filler.
- The views that set their own page padding (the list, the task page, the routine editor and its phone action bar, the Process the Inbox bar, the loading screen, Settings, the notes graph, the sticky quick add) use the tokens; Settings' navigation pane and page column start at the gutter, the pane widened from 228 to 240 px so its names keep their room.
- Display mode is an item of Today's and Upcoming's header menu instead of a header icon, as it already is on a phone.
- A test fails when a screen sets its own page padding or bleeds into the gutter by hand again.

Out of scope: page contents (quick filters, task rows, habits, Close the day, the calendars and the Plan, Loop and Next, Statistics, Locations), which other changes redesign on top of this rhythm; the phone UI's own bar and screens; the public list and the display screens, which have no shell. No **BREAKING** change: no environment variable, no op or data change. Advances the ROADMAP's interface polish before the release.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `app-shell`: "Page template" has a 40 px compact row; new "One page rhythm" defines the gutter, the room above and under the header and the Settings pane's edge.
- `settings-navigation`: "Settings overview" has a 240 px pane whose controls start at the page gutter.
- `display-mode`: "Entering and leaving display mode" offers Display mode in the Today and Upcoming header menus, not as a header button.

## Impact

- `web/src/index.css` (tokens, the notes graph), `web/src/ui/patterns/PageHeader.tsx`, `web/src/app/TaskListView.tsx`, `App.tsx`, `SettingsView.tsx`, `task-detail/TaskPageView.tsx`, `routines/RoutineEditor.tsx`, `task-list/stickyQuickAdd.ts`, `task-list/ListChrome.tsx`, `task-list/ListMenu.tsx`.
- Tests: `ui/patterns/pageRhythm.test.tsx`, `app/display/displayEntries.test.tsx`.
- Baselines: every story with a page header.
- No server, data or sync change.
