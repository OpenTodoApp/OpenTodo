## Why

On a computer the field to add a task sits at the top of the list, under the page header. pixari wanted the add bar at the bottom, always in reach, with care for its motion and details, and suggestions that appear only when they help. The prototype (bottom bar, 30 and 31 December) was seen and approved to be built as it is.

## What Changes

- From 768 px, on the list pages, the add field becomes a bar floating at the bottom of the list's column: always in sight, on its own surface, with the list given room at its end. The page header gets back the room it held.
- Every choice the bar opens (the typed `#`, `@`, `&`, `p` lists, the project, label and priority buttons, the date and reminder cards) appears in one place, just above the bar at its left edge. Nothing opens downwards, flips side or scrolls the page.
- After adding, the new task shows where it went: in sight, its row glows briefly; out of sight, a small note over the bar says where ("Added to Work · Show"), in place of today's toast.
- Suggestions over the bar, at most three, never applied on their own: a project, a label or a person taken from the open tasks that share words with the line, a day when the line names none, and "with …" / "waiting for …" when the line says so, in every language the app has.
- The bar's look: one pill shape for chips and choices, a calm accent edge while focused, the tint of the chosen project. Reduced motion turns the motion off.
- Below 768 px nothing changes: the phone keeps its add sheet.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-app`: the add bar at the bottom, its choices in one place, where a new task went, suggestions over the bar.
- `design-system`: the quick add's sticky row becomes the bottom bar from 768 px.

## Impact

`web/src/app/TaskListView.tsx`, the quick add (`web/src/app/QuickAdd*`, `TokenSuggest.tsx`), `web/src/ui/overlay/anchored.ts`, `web/src/app/addedWhere.ts`, `web/src/index.css`, locales. No data model change, no op, no server change, no dependency.
