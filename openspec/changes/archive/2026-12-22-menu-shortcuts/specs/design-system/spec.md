## MODIFIED Requirements

### Requirement: Menus are keyboard navigable
Action menus SHALL expose menu semantics. When a keyboard user opens a menu, focus SHALL move to its first enabled item; a tap-opened menu may rest focus on the overlay itself. Unmodified Up and Down SHALL move between items, Home and End SHALL jump to the first and last item, and Enter or Space SHALL activate the focused item. Escape SHALL close the topmost menu or return from its current step. A shortcut shown on an enabled item SHALL activate that item in the open menu, even with focus on another item or on the overlay itself, except for the ordinary navigation and focused-item activation keys. Shortcut matching SHALL support the advertised chords, alternatives and sequences, the existing keyboard layout rules, and the device's Single-key shortcuts setting. A matching shortcut SHALL take precedence over type-ahead. An unmatched letter SHALL move focus to the next item starting with it. An incomplete sequence SHALL expire after the same interval as the other shortcut sequences. Ordinary navigation and focused-item activation SHALL cancel a pending sequence and keep their usual behavior. A wrong continuation otherwise SHALL cancel it without activating another item. The menu SHALL use only its current visible enabled items, ignore composition and keys in text fields, and never run a shortcut behind the overlay. Selecting by shortcut SHALL run the same action as clicking, including its confirmation, picker, menu closing or staying open, and focus restoration. Data changes SHALL work offline and converge exactly as selecting by pointer, through the existing operations.

#### Scenario: Arrow keys move through items
- **WHEN** a keyboard user opens a view's "more" menu and presses Down twice, then Enter
- **THEN** the third enabled item runs and focus returns to the menu button

#### Scenario: Type-ahead
- **WHEN** a menu is open and the user types "d" and no enabled item's shortcut starts with that key
- **THEN** focus moves to the next item whose label starts with "d", such as "Delete view"

#### Scenario: Advertised chord
- **WHEN** a habit menu opens with Check in focused and the user presses Shift+Space
- **THEN** the habit logs the tiny version with the same Undo as selecting that item and the menu closes

#### Scenario: Keyboard after touch
- **WHEN** a person taps a menu open and then presses a displayed shortcut on their attached keyboard while focus rests on the overlay
- **THEN** the same enabled menu item activates without first moving keyboard focus to it

#### Scenario: Modified arrow
- **WHEN** a row's action menu offers Move up with Alt+Up and the user presses it
- **THEN** the row moves as if the item was clicked

#### Scenario: Sequence wins over a single key
- **WHEN** the account menu offers Help with `g` then `?` and Keyboard shortcuts with `?`, and the user presses `g` then `?`
- **THEN** Help opens

#### Scenario: Single-key shortcut preference
- **WHEN** the Single-key shortcuts preference is off and an open menu advertises `c` for Complete and F2 for Edit
- **THEN** `c` performs only type-ahead, while F2 still activates Edit

#### Scenario: Disabled item and confirmation
- **WHEN** a menu offers Delete as a disabled item, the user presses its shortcut, and later opens a menu with an enabled Delete action requiring confirmation and presses that shortcut
- **THEN** the disabled item has no effect and the enabled item opens its usual confirmation without performing the deletion

#### Scenario: Focused activation
- **WHEN** a user moves focus to an item in a menu and presses Enter or Space
- **THEN** that item activates, regardless of any other item's row shortcut hint
