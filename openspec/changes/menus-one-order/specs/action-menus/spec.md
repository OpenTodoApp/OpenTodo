# Spec Delta

## MODIFIED Requirements

### Requirement: Stateful items show their state
An action that toggles a state SHALL be a checkable item with a fixed label whose checked state reflects the current value, instead of a label that changes wording. Activating it SHALL toggle the state and SHALL keep the label unchanged. Pinning is the exception (menus-one-order): in the project, section, label and view menus it SHALL read "Pin to sidebar" while the object is not pinned and "Unpin from sidebar" while it is, always with the pin icon and never a check mark, the same in every menu of the object.

#### Scenario: Pin a view
- **WHEN** the user opens the menu of an unpinned view, sees "Pin to sidebar" with the pin icon and activates it
- **THEN** the view is pinned and the next time the menu opens the same place reads "Unpin from sidebar", with the same icon and no check mark

### Requirement: Every action menu uses the shared menu behaviour
The view, label, section and project menus SHALL each be a design-system menu, with its keyboard navigation, item anatomy and overlay behaviour, so a user who learns one menu can operate them all. Each menu item SHALL show an icon and a label of at most four words; no action menu SHALL contain a native select or a row of side-by-side buttons. The four menus SHALL share one order and one wording: Rename, Appearance…, Pin to sidebar; then Move up and Move down (Move left and Move right on a board); then the object's own items; then one closing group: Archive (a project) or Merge into… (a label), then Delete last in the danger colour. The same action SHALL have the same label and icon in each of them. Move up SHALL NOT be offered on the first row and Move down SHALL NOT be offered on the last; no item SHALL be shown disabled because the row is at an edge. Only deleting SHALL use the danger colour: Merge into… SHALL be in the normal colour. A group heading SHALL NOT stand over a single item. Rename SHALL show F2 and the moves Alt+↑ and Alt+↓ in every menu that belongs to a row where that key acts (a label's row, a section's heading, a project, label or note in the sidebar or Favourites), and no key in a menu where it does not (a page header's menu, a view's).

#### Scenario: View menu layout
- **WHEN** the user opens the menu of a saved view that is neither first nor last
- **THEN** the items appear in groups (Rename, Appearance…, Pin to sidebar; Move up and Move down; Start view on this device, Display mode, Make a routine; Delete view), each with an icon, and "Delete view" is last, separated and in the danger colour

#### Scenario: Disabled with reason
- **WHEN** the user opens the menu of the first section of a project
- **THEN** it offers Move down and no Move up: no item is shown disabled with a reason such as "Already first"

#### Scenario: The same words in every menu
- **WHEN** the user opens the menus of a project, a section, a label and a view in turn
- **THEN** each starts with Rename and Appearance…, with the same icons, and ends with its Delete in the danger colour

#### Scenario: Merge is not destructive
- **WHEN** the user opens the menu of a label while another label exists
- **THEN** "Merge into…" is shown in the normal colour, in one closing group with the red "Delete label…" under it

#### Scenario: Screen reader announcement
- **WHEN** a screen reader user opens a label menu
- **THEN** the panel is announced as a menu named after the label, and each item as a menu item with its checked or disabled state

## ADDED Requirements

### Requirement: Appearance in one step
A project's, a section's, a label's and a view's menu SHALL offer "Appearance…" to editors (a viewer of a shared project gets none), opening in the same overlay what the object has: a project's and a section's colours above their icon picker, a label's colours, a view's icon picker. Choosing a colour SHALL apply it at once and keep the step open while icons follow it; choosing an icon SHALL apply it and close the menu. "No colour" SHALL be offered only for a section. The colours SHALL be laid out in even rows. The command palette SHALL offer the same choice as one picker of the colours and icons that match. Each choice is the same single operation as before, applied locally first, so it works offline and converges per field.

#### Scenario: Recolour and icon a project
- **WHEN** the owner chooses Appearance… in the project menu, picks blue and then the briefcase
- **THEN** the project turns blue while the step stays open, the briefcase replaces its dot, the menu closes, and two project operations are queued, offline included

#### Scenario: A label's colour
- **WHEN** the user chooses Appearance… in the menu of "errand" and picks teal
- **THEN** every chip of "errand" turns teal at once, the menu closes, and one label operation is queued

#### Scenario: No dot row
- **WHEN** the owner opens the project menu at 1280 px
- **THEN** its first item is Rename, with no row of colours above it
