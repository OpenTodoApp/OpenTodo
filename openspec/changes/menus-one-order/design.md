# Design

## D1. One builder, one order

`objectMenu({ head, moves, groups, end })` in `web/src/app/menus/objectMenu.tsx` returns the groups of every object menu in one order and drops empty groups:

1. **head**: Rename, Appearance…, Pin to sidebar (each where the role allows it).
2. **moves**: Move up, Move down (Move left, Move right on a board).
3. **groups**: the object's own items (a project's placement and settings, the page's panels; a view's start view, display mode and routine; a label's merge; a section's flow).
4. **end**: Archive (projects), then Delete in the danger colour.

`renameItem`, `moveItems` and `appearanceItem` make the shared items, so a word or an icon cannot drift between menus. `pinItem` already did this for the pin. The project menu, the All projects row menu, the section, label and view menus and a pinned note's menu use them. A sidebar project menu keeps Share project first (`project-organization` "The sidebar's project menu"), then the same order with the row's moves in their place.

## D2. Appearance…

One step item, "Appearance…", the name the new-project form gives the same choice (`SidebarAppearance`). It shows what the object has: a project and a section their colours above the icon picker; a label its colours; a view the icon picker. A colour applies at once and leaves the step open while icons follow; an icon applies and closes it. "No colour" is offered only where an object may have none (a section). In the command palette the step is one picker: the colours that match the query, then the icons the search finds.

The project header's dot row (`ColourSwatches menu`) goes: it took a whole row above the first item and wrapped at 1280 px. The label edit panel goes: name (Rename), colour (Appearance…), order (the moves, Alt+↑/↓, Alt+Shift+↑/↓ for the ends), merge and delete are all in the label menu, so it was a second way to do each.

## D3. Moves only where they can happen

`moveItems(move, { first, last })` leaves out Move up on the first row and Move down on the last, instead of a disabled item with "Already first". A menu is shorter and every item does something. The keyboard moves (Alt+↑/↓) already did nothing at an edge.

## D4. Keys printed in these menus

Before, Rename showed F2 in the section and label menus but not the project and view menus; Move up and Move down showed Alt+↑/↓ in the label and sidebar project menus only. The keys only act on a focused row (the sidebar, the labels page, a section heading), not from a page header's menu, and a view row has neither. The four menus now print neither key: one rule, and no hint that does nothing where it is shown. The keys still work where they did, and the keyboard help and the drag handle's tooltip name them. Page shortcuts that act wherever the menu is (Move to `m`, Fields Shift+F, Activity Shift+H) keep their hint.

## D5. Words

- "Make a routine" for the view menu's and the column Rule dialog's conversion: the page is Routines, its button New routine, and the project menu's item Routines.
- "Merge into…" in the normal colour: the confirmation names both labels and the count, but nothing is deleted that is not merged.
- No group heading over one item: "What's next?" (the assistant) joins Activity, History and Routines.

## D6. The project menu

At 1280 px for an owner: Rename, Appearance…, Pin to sidebar | Move to…, Duplicate…, Save as template… | Fields…, List… (with Flow…, Review every…, the maintenance and next-action items in the modes that offer them, and Sort sub-projects by name) | the layout's own items (a board's Colour by) | Show completed tasks, Activity, History, Routines, What's next?, Display mode, Print… | Archive…, Delete project…. That is 17 items and no dot row, against 17 items, 12 dots and a heading before. Getting to about ten needs a product decision on what moves into submenus (for example Activity and History into one panel with two tabs, as a task has); that is left for a follow-up.

On a phone the page's items come first as one group: Layout (one item, its choice as its line, opening the four layouts), Add a note, Select tasks, Display options, Filter…; then Share project; then the project menu. Where Filter… is offered (a project, Upcoming), the quick filters are Filter…'s first choices only. On a label page, where there is no Filter…, they are one "Filter by duration" item opening them. The Inbox's and Today's menus are unchanged. The mid-size touch layout group (768–1023 px) is the same Layout item.

## D7. The Views page

A row shows the view's mark, name, open count (or the error mark) and its menu. The query, the panel count and the Pin/Unpin button go: the query is on the view's page, and pinning is the menu's Pin to sidebar, as for a project or a label.

## Interface budget

No row, scroll region, sidebar destination or task property is added. Menus get shorter: the project menu loses a 2-row dot grid and a heading; the phone project sheet loses six rows before its first project action; the label, section and view menus lose disabled items. The Views page rows lose two controls. No shortcut is added or changed.

## Data and dependencies

No data model, op, API or dependency change; image size and memory are unchanged. Every change is presentation: the writes are the same operations as before (colour, icon, order, pin), so offline and convergence behaviour are unchanged.
