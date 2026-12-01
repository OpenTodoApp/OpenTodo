# Design

## Context

The list header's Filter button (`DurationFilterControl` in `task-list/ListChrome.tsx`) is a `Menu kind="menu"` with four `MenuItem`s carrying descriptions and a **Filter…** item that opens `QueryFilterDialog` (a `Dialog size="md"`) through `listExtras`. The phone overflow (`usePhoneListActions`) repeats the four as a "Filter by duration" group plus **Filter…**. The active duration filter is per view and per device (`localStorage`, `lib/filters.ts`); a query filter is per view and per device (device meta, `lib/deviceFilters.ts`) on Upcoming and projects only.

## Decisions

### D1. One `ActionMenu`, two steps

The Filter button renders an `ActionMenu`: `check` items for the shown quick filters, a `step` item **Custom…** and a `step` item **Edit quick filters…**, and an `action` **Clear filter** while one is on. `ActionMenu` already gives the anchored surface, the sheet below 640 px, the menu keyboard model, steps with a Back button and Escape back to the items. `startPicker` learns to open a `step` too, so the query chip opens the menu at **Custom…**.

Rejected: a new popover component for filters (a second menu model to keep in step with `ActionMenu`, and W4 owns the floating surfaces); keeping the dialog and only shrinking it (still a modal for one field, away from its trigger).

### D2. One line per quick filter

The descriptions ("Estimated at 15 minutes or less") are cut: three of the four names say it, and the docs say what Quick wins is. Four choices fit in about 150 px instead of 360.

Rejected: descriptions as tooltips (a menu item's tooltip is not reachable by touch, and adds nothing the docs do not).

### D3. The query editor is shared

`QueryFilterForm` holds the query field, its error and the label checkboxes, lifted out of `QueryFilterDialog`; the dialog (Calendar) wraps it, the **Custom…** step renders it compact. The helper sentence and the "Tasks with any of the ticked labels" line are cut in the step; the field's placeholder shows an example. It loads lazily, as the dialog did, so the first load does not grow.

Typing stays immediate, applying waits: a valid query is applied 150 ms after the last key, so a long list (a 1,200-task Inbox took 1.85 s per keystroke in review) re-filters once per pause instead of once per key; a label tick, Enter and leaving the step apply at once, and the dialog's Clear drops a query still waiting. Applying is an IndexedDB write whose re-render arrives later through the live query, so a transition around it would do nothing; making the list's own re-render interruptible (`useDeferredValue` on the filtered rows) is a follow-up, as that re-render on a large list is slow before this change too. The parser's error shows after 500 ms without typing, on Enter or on blur, so `p` and `search:` on the way to a valid query never flash red. In the compact step it takes the Labels heading's row, on one line with the whole text in its tooltip and for assistive technology, so nothing moves and no empty line is reserved; with no labels it is the step's last line. Rejected: applying on every valid key (the review's long tasks); applying only on Enter (the list no longer follows the edit).

### D4. Inbox and Today get the query filter

**Custom…** is the same in every list that has quick filters: Inbox and Today get their own device meta keys (`inbox.filter`, `today.filter`), evaluated with the duration filter, also on Today's context rows. Rejected: **Custom…** opening the New view page from Inbox and Today (leaves the list; two meanings for one item).

### D5. `user_prefs.quick_filters`, one ordered string

Which quick filters show and in what order is one additive `user_prefs` string: the ids in order, comma-separated, a hidden one prefixed with `-` (`under30,quick,-over60,-unestimated`). Empty (every existing account) reads as all four in the default order; ids not in it follow in the default order, shown; unknown ids are ignored on read and kept on write, so a later quick filter stays additive. One string is one last-writer-wins value, so two devices never mix one order with another's hiding. Written through `mutate('user_prefs', 'me', …)`, so it syncs to the account's devices, works offline and converges like `sidebar_order`. The active filter stays per device (unchanged).

Rejected: device-only storage (the owner's other preferences of the same kind, the sidebar's order and destinations, sync); two fields for order and hiding (two values that can disagree after concurrent edits).

### D6. Editing

**Edit quick filters…** lists every quick filter in the stored order: a checkbox named by the filter, then Move up and Move down icon buttons (disabled at the ends); Alt+↑ and Alt+↓ anywhere on the row do the same. Each change writes the whole string at once; no Save. The editor keeps its own order and ignores the values it wrote as they read back one by one, so quick moves never take back each other; a value it did not write (another device's) replaces its rows.

Rejected: `MoveHandle` (a grip that suggests dragging, and its Move up/Move down menu is a popover in a popover, a sheet over a sheet on a phone). Hiding every quick filter leaves **Custom…** and **Edit quick filters…**, so the edit is always reachable.

### D7. Phone

The overflow keeps the quick filters the person shows as its "Filter by duration" group, in their order (two taps, as today), and **Filter…** opens the same Filter menu as a sheet (**Custom…**, **Edit quick filters…**). The menu has no button in the bar: `ActionMenu` and `Menu` learn `headless`, opened by the overflow item and placed at (and giving focus back to) the overflow's button. The chips in the bar are unchanged. The phone overflow offers **Filter…** in Upcoming and projects, as before; the Inbox's and Today's phone menus are unchanged.

This PR leaves two phone questions to the phone screen's owner: the overflow shows the quick filters as its own group and again inside the Filter sheet, and the Inbox and Today have no **Filter…** on a phone, so their query filter and **Edit quick filters…** are not reachable there yet.

Rejected: one **Filter…** item replacing the group (a third tap for the most common choice); **Custom…** in the group opening the sheet at its step (Edit quick filters… only behind a Back).

## Data model

`user_prefs.quick_filters` (`kString`, default `""`), additive. No new route, no migration, no new dependency.

## Interface budget

No new row of chrome: the button and the chips stay where they were. No task property, sidebar destination, scroll region or shortcut is added. The popover is about 40 % of the menu's former height, at the menu width of `sm:w-56`: the query field and the editor's rows (a name and two 28 px buttons) fit in it.

## Size

No dependency. `QueryFilterForm` replaces code that was already in the lazy dialog chunk; the first load gains the quick filter parser (well under 1 kB gzipped).
