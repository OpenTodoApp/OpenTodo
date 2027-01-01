# Design

## D1. A board is a list view whose sections are columns

The web app already builds the board's columns (`useBoardColumns`: by section, by request status on a desk, by assignee on a shared project, Completed last while shown). For a shell that lists `board-native`, `useListView` turns each column into a list group (`boardGroups`), named as the web board names it (`columnName`), and sends the `list` view with `board: true`. A column by section is keyed as the list keys its section (`section:<id>`), so its add and its menu work unchanged; other columns are `column:<key>` and take no add. The menu offers the other layouts, List among them. The page's `navigated` says the route is a list (`list: true`) for a board too, so the frame shows the native screen.

## D2. Columns side by side on the phone

The iPhone draws a `board` view as columns in a horizontal scroll, each 88 % of the screen wide (at most 420 pt), snapping to a column on iOS 17 and later, as the web board on a phone. A column has its heading (name, count, menu, add) and its own vertical scroll of cards. While the menu offers Add a section, a dashed last column offers it too, as the web board's. A card is the native row on a card of its own, with the row's tap, circle and hold menu.

## D3. A card moves to another column

A card held and dragged onto another column of sections goes last there, written as the list's cross-section move (`reorder` with the column as `section`; `dropInSection` on the web), so it is one op with Undo. Columns by status or by assignee take no drop, and the order inside a column stays the web board's (`reorderable` false).

## D4. Capability and contract

Everything new is a new name under `x-since` 6, which is not released yet, so the contract `VERSION` stays 6. An older shell gets `native: false` for a board, as before.
