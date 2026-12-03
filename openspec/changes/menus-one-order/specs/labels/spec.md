# Spec Delta

## MODIFIED Requirements

### Requirement: Inline rename of a label row
A label row SHALL switch to an inline name field on double-click, on F2 while the row is focused, or from the "Rename" menu item. Enter or leaving the field SHALL save, Escape SHALL cancel, and an empty name or a name another label already has SHALL be refused with a message, keeping the old name.

#### Scenario: Rename with F2
- **WHEN** a label row has focus and the user presses F2, types "errands" and presses Enter
- **THEN** the label is renamed with one operation and focus returns to the row

## REMOVED Requirements

### Requirement: Label edit panel
**Reason**: The panel repeated the label menu: its name is Rename, its colours are the menu's Appearance…, its order is Move up and Move down (and Alt+↑/↓, Alt+Shift+↑/↓ for the ends), and its merge and delete are the menu's last items. One way to do each (menus-one-order).
**Migration**: Recolour from Appearance… in the label menu (`action-menus` "Appearance in one step"); rename, reorder, merge and delete from the same menu or the row.
