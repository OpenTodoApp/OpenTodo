# Proposal

## Why

A review of the screens found ten places where the app breaks its own rules about state:

- The calendar's Day, Week and Month draw empty days ("0m / 8h", an empty Unscheduled lane, a slot's "0 of 0 done", "Nothing planned.") for up to a second before their tasks arrive. Loading must never show an empty state.
- Focus is drawn three ways: the token ring, the browser's black outline (a task row's open button, a tab panel) and a near-black or white box around the assistant's composer.
- The phone's date sheet opens with focus on its red Clear button.
- A bulk change that changed nothing still says "Priority removed from 2 tasks", with no Undo. The toast names a change it did not make.
- A disabled primary button in the dark theme keeps its deep accent fill at half opacity and looks enabled.
- The Inbox has three numbers: 5 in the sidebar, "3 to sort" in its header and "Process 3" on a phone. The phone's tab bar shows filled counts and the bell switches between a dot and a filled count; the guide says state is one accent dot.
- A row's project cell is cut mid-word ("Home renovation with a") with no ellipsis.
- The Statistics hour grid is wider than its card at 1280 px, so Thursday's late dot is cut at the edge.
- The phone's theme picker scrolls sideways inside the page, with cards cut at the edge.
- Role names in the Share dialog's select and chips read in lowercase ("editor"), and the select's options are not translated.

## What Changes

- The Day, Week and Month keep their grid while the tasks are read and leave out only what would read as an empty day (load figures, slots, the lane's word, "Nothing planned.").
- Toasts on one side stack in a column instead of overlapping.
- One focus ring: a base rule draws the token ring on anything focused from the keyboard that has no ring of its own, the composer frame shows a field's focus, and tab panels and scroll regions draw the ring inside, and an overlay a tap opened rests on itself.
- An overlay opening without a field to focus skips a danger button; the date sheet's Clear is a `danger` button.
- A bulk toast counts what changed; an action that changed nothing says "Nothing to change" with no Undo. Real changes keep their Undo (they already had it).
- A disabled primary button loses the accent: a neutral fill with muted text, in both themes.
- The Inbox has one number, its Inbox tasks with their subtasks, as the sidebar, the tab bar and the spec count it: the header and the daily check use it, the phone's Process button drops its own count. The tab bar's counts and the bell's count become one accent dot each; the number stays in the accessible name.
- A row's cut value ends in an ellipsis (its full text is already in the tooltip).
- The hour grid's columns are 16 px with a mouse, so it fits a half-width card.
- Theme cards and accent tiles wrap, two a row on a phone.
- Role labels come capitalised from the message catalog ("Editor", "Viewer").

Out of scope:
- New op types or fields. Bulk Undo uses the existing batch log.
- Any change to what the triage mode walks (its queue stays the top-level Inbox tasks).
- The sidebar's own "No projects yet." flash before projects load, which belongs to the sidebar.

Advances no ROADMAP item; these are fixes against existing rules (interface guide, design system).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-list-presentation`: the calendar waits with the skeleton; a phone's Process button carries no count; a cut cell ends in an ellipsis.
- `design-system`: a disabled primary loses the accent; one focus ring, also where a control has none; focus on open skips destructive controls.
- `bulk-actions`: the toast counts what changed and says "Nothing to change" when nothing did.
- `app-shell`: the bell and the phone tab bar show one accent dot, never a filled count.
- `inbox-triage`: the header uses the Inbox's one number.
- `project-sharing`: role labels are capitalised.
- `themes`: theme cards wrap.
- `statistics`: the weekday and hour grid fits a half-width card.

## Impact

- `web/src/app`: `CalendarView.tsx`, `MonthView.tsx`, `TabBar.tsx`, `NotificationBell.tsx`, `tabCounts.ts`, `task-list/useInboxSplit.tsx`, `task-list/ListChrome.tsx`, `task-list/useListScreen.tsx`, `review/DailyCheck.tsx`, `review/charts.tsx`, `AppearanceSection.tsx`, `ShareDialog.tsx`, `ShareDirectory.tsx`, `InviteLinksSection.tsx`, the workspace role screens and `ProjectHeader.tsx`.
- `web/src/ui`: `overlay/stack.ts`, `Tabs.tsx`, `ThemeList.tsx`, `patterns/ComposerFrame.tsx`; `web/src/index.css`.
- `web/src/lib`: `bulk.ts`, `roleNames.ts`; `web/src/phone/screens/TaskDateSheet.tsx`.
- Catalogs: "Editor" and "Viewer" added, "Process {count}" removed.
- No dependency, no op schema change, no server change, no new environment variable.
