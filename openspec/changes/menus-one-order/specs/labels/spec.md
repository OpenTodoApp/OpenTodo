# Spec Delta

## MODIFIED Requirements

### Requirement: Pin a label
Every label menu (the sidebar row, the labels overview, the label view header) SHALL offer "Pin to sidebar", or "Unpin from sidebar" while the label is pinned, with the pin icon (`action-menus` "Stateful items show their state"), that adds the label to, or removes it from, the user's favourites, as a change to the user's preference and not to the label. The label SHALL stay in the Labels group either way.

#### Scenario: Pin from the overview
- **WHEN** the user opens the menu of "errand" on the labels overview and chooses "Pin to sidebar"
- **THEN** "errand" appears in the Favourites group with its count, the sidebar row's menu offers "Unpin from sidebar", and exactly one preference operation is queued

#### Scenario: Merged away
- **WHEN** a pinned label is merged into another label
- **THEN** it leaves the Favourites group and the surviving label is not pinned unless it already was

### Requirement: Inline rename of a label row
A label row SHALL switch to an inline name field on double-click, on F2 while the row is focused, or from the "Rename" menu item. Enter or leaving the field SHALL save, Escape SHALL cancel, and an empty name or a name another label already has SHALL be refused with a message, keeping the old name.

#### Scenario: Rename with F2
- **WHEN** a label row has focus and the user presses F2, types "errands" and presses Enter
- **THEN** the label is renamed with one operation and focus returns to the row

## REMOVED Requirements

### Requirement: Label edit panel
**Reason**: The panel repeated the label menu: its name is Rename, its colours are the menu's Appearance…, its order is Move up and Move down (and Alt+↑/↓, Alt+Shift+↑/↓ for the ends), and its merge and delete are the menu's last items. One way to do each (menus-one-order).
**Migration**: Recolour from Appearance… in the label menu (`action-menus` "Appearance in one step"); rename, reorder, merge and delete from the same menu or the row.
