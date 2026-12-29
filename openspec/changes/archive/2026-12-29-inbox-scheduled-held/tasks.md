## 1. Held rows

- [x] 1.1 Keep a device-local set of held task ids for the Inbox visit in the list model: added when a scheduling write takes an Inbox task out of the Inbox while the Inbox is shown, cleared on leaving the route, on reload and on Undo, and per task on a synced remote change. Verify with a vitest in `web/src/app/task-list/` (schedule from the pane: row stays, header count drops; navigate away and back: row gone).
- [x] 1.2 Render a held row dimmed with a destination chip in the user's date words; `j`/`k` reach it; the sidebar, tab bar, "to sort" meta, Process and the Inbox zero state ignore held rows. Verify with vitest (counts, zero state) and the Inbox story.
- [x] 1.3 The phone Inbox follows the same rule. Verify with the phone list vitest.

## 2. Toast

- [x] 2.1 Scheduling from the Inbox shows "Moved to {destination}" with Open and Undo, using `addedWhere`'s mapping; bulk shows the plural. Verify with a vitest on the toast label and the Open target.
- [x] 2.2 Add the strings to every locale catalogue. Verify with the catalogue test in `npm test`.

## 3. Docs and checks

- [x] 3.1 Update `docs/today-and-upcoming.md` (the Inbox), then `make docs` and `make docs-check`.
- [ ] 3.2 Shots of the Inbox with a held row at 1280 and 390 px, light and dark (`make shots`). Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
- [x] 3.3 `npm test` and `npm run build` in web/, then `make check`.
- [x] 3.4 Changelog fragment `changelog.d/Changed/inbox-scheduled-held.md`.
