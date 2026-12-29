## MODIFIED Requirements

### Requirement: Buttons
The client SHALL offer buttons in four emphasis levels (primary, secondary, ghost, danger), in three sizes, and as icon-only buttons. Every button SHALL show visible hover, focus-visible, pressed and disabled states; a disabled primary button SHALL lose the accent fill (a neutral fill with muted text), so it reads as disabled in the light and the dark theme alike. A button performing a pending action SHALL show a busy state, announce it, and ignore repeated activation until the action settles.

#### Scenario: Busy button ignores double activation
- **WHEN** a user presses "Save" twice quickly while the save is in progress
- **THEN** the action runs once, and the button shows a busy indicator with `aria-busy` until it finishes

#### Scenario: Focus is visible
- **WHEN** a keyboard user tabs onto any button
- **THEN** a focus ring in the accent colour is visible, with at least 3:1 contrast against the surface

#### Scenario: Disabled primary in the dark theme
- **WHEN** the Share dialog's email field is empty in the dark theme
- **THEN** its Share button has a neutral fill and muted text, not the accent, as it has in the light theme

### Requirement: One focus style
Every interactive control in screens SHALL show the token focus ring on keyboard focus and nothing else; a control SHALL not draw its own border or colour change for focus. An element without a ring of its own (a row's open button, a tab panel) SHALL draw the token ring too, never the browser's default outline; a field and a frame around a field (the composer) SHALL show the field's focus border and soft ring. A tab panel and a scroll region SHALL draw the ring inside their edge. What a tap focused SHALL show no ring. The accessibility gate SHALL include a focus-visibility check on the core-screen stories.

#### Scenario: Priority chip focus
- **WHEN** a keyboard user focuses a priority option
- **THEN** the token focus ring is shown and the option's border does not change

#### Scenario: A task row opened from the keyboard
- **WHEN** a keyboard user opens a task from the Inbox and focus returns to its row
- **THEN** the row shows the token focus ring, not a black or white browser outline

#### Scenario: The assistant's composer
- **WHEN** the assistant opens with its composer focused, in the light or the dark theme
- **THEN** the composer's frame shows the field's focus border and soft ring, not a thick near-black or white box

## ADDED Requirements

### Requirement: Focus on open never lands on a destructive control
An overlay (a dialog, a sheet, a popover) that opens without a field asking for focus SHALL focus its first control that is neither its Close button nor destructive (a danger button such as Clear), else the overlay itself. One a tap opened SHALL rest on the overlay itself, so no choice is marked before a finger picks one.

#### Scenario: The phone's date sheet
- **WHEN** the task page's Do row opens the date sheet on a phone for a task that has a date
- **THEN** focus is on the first choice (Today) when a key opened it and on the sheet itself when a tap did, never on Clear

### Requirement: Toasts stack
Toasts shown at once on the same side SHALL stack in one column, 8 px apart, the one shown last nearest the screen's edge and the earlier ones pushed away from it; two toasts SHALL never overlap.

#### Scenario: An Undo over a reminder
- **WHEN** a reminder toast is showing and a bulk action shows its Undo toast
- **THEN** the Undo toast sits at the bottom corner and the reminder moves up above it, both whole
