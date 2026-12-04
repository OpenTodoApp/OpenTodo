# Proposal

## Why

The project, section, label and view menus each grew on their own, and it shows:

- The project menu holds 20 items in 9 groups at 1280 px, under a row of 12 colour dots that wraps 11 + 1, with an "Assistant" heading over a single item. On a phone the sheet repeats the page's actions, then lists the four layouts and the four duration filters as eight rows before the first project action.
- The same action looks different in each menu. Colour is a dot row (project), "Colour…" and "Icon…" (section), "Edit…" with a palette icon beside "Rename" (label), "Icon…" (view). Rename shows F2 in two menus out of four, Move up and Move down show Alt+↑/↓ in one. Moves at the edges are disabled with a second line, "Already first". "Merge into…" is red like Delete, though nothing is deleted. Each menu puts its moves, pin and delete in a different order.
- "Make an automation rule" (view menu) and "Routines" (project menu) name one feature two ways; the product calls it a routine everywhere else.
- The label edit panel repeats the label menu (name, colour, order, merge, delete) in a popover.
- The Views page shows each view's raw query ("@deep-work | p1", "due <= today", "2 panels") and a Pin/Unpin text button on every row, while pinning is already in the row's menu.

## What Changes

- **One order for the four menus**: Rename, Appearance…, Pin to sidebar; then Move up / Move down; then the object's own items; then Archive (projects) and Delete last, in the danger colour. A shared builder (`web/src/app/menus/objectMenu.tsx`) makes the order, words and icons.
- **Appearance…** is one step with the object's colours above its icons (a project, a section), its colours (a label) or its icons (a view), the name the new-project form already uses for the same choice. The project menu loses its row of dots; the label menu loses "Edit…" and the label edit panel.
- **Moves are offered only where the row can go**: the first row has no Move up, the last no Move down, never a disabled item with "Already first".
- **One rule for printed keys:** Rename shows F2 and the moves Alt+↑/↓ wherever that key acts on the menu's object (its row), and nowhere else.
- **Pin** reads "Pin to sidebar" or "Unpin from sidebar" with the pin icon in every menu, never a check mark.
- **One closing group**: Archive and Delete, or Merge into… and Delete.
- **Names say what they do**: "Reusable list…" for "List…", "Show on a display" for "Display mode"; Layout gets its own icon.
- **One header in a phone sheet**: a menu step's Back and title are the sheet's title row.
- **Merge into…** is in the normal colour.
- **"Make a routine"** replaces "Make an automation rule" in the view menu and the board column's Rule dialog.
- **The project menu**: no "Assistant" heading ("What's next?" sits with Activity, History and Routines); Move to and the copies together; the project's settings (Fields…, List…, Flow…, Review every…) together; Print… and Display mode before Archive and Delete.
- **On a phone and in a narrow header**: Layout is one item opening its four choices; where the menu offers Filter… (a project, Upcoming), the quick filters are only Filter…'s first choices, not a second group in the menu.
- **The Views page**: a row shows the view's icon, name and count, and its menu; no query, panel count or Pin button.

Out of scope:
- The order and wording of the task menu, the Notes menus and the inbox menu.
- "Show completed tasks" stays in the project menu: a project's display options exist only in the list layout, and the board needs the switch too (`task-list-presentation` "Completed group in a project"). Moving it needs the board to get display options first.
- Activity and History keep their names: they are the same two things, with the same names, as on a task.
- Making F2 and Alt+↑/↓ work on every row (a view row has neither).

No ROADMAP item: one of the interface fixes found with the UI workbench (`ui-workbench`, #2473).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `action-menus`: the four menus share one order and wording; moves only where possible; Merge in the normal colour; no keys printed on Rename and the moves.
- `labels`: the edit panel is removed; recolour is the menu's Appearance….
- `custom-views`: the view menu's items and order; "Make a routine"; the Views page rows without query or Pin button.
- `project-organization`: the sidebar project menu's items.
- `task-list-presentation`: the phone overflow's Layout item and the quick filters under Filter….
- `display-mode`: "Show on a display".
- `reusable-lists`: "Reusable list…".

## Impact

- `web/src/app/menus/objectMenu.tsx` (new), `projectMenu.tsx`, `useProjectMenu.tsx`, `projectAppearance.tsx`, `stylePickers.tsx`; `ProjectHeader.tsx`, `ProjectRowMenu.tsx`, `Sections.tsx`, `LabelsView.tsx`, `ViewsView.tsx`, `FavouritesGroup.tsx`, `RuleEditor.tsx`, `task-list/ListChrome.tsx`, `palette/registry.ts`; their tests; the locale catalogs (14 strings removed, one renamed).
- Docs: `manage-labels.md`, `saved-views.md`, `automations.md`, `projects.md`, `interface-guide.md`.
- No data, op, API or dependency change. No new environment variable.
