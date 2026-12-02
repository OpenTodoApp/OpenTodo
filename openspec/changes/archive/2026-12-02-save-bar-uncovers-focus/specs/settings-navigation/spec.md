## MODIFIED Requirements

### Requirement: Settings save behaviour
Every Settings control SHALL follow one save rule. A single control (a switch, a select, a segmented control, a radio group) SHALL save when its value changes, with no Save button, and SHALL show the saved value in place. A form of several fields that belong together (for example the outgoing email server, single sign-on, attachment limits, the focus timer's lengths, a workspace's name and colour) SHALL show a save bar while it has unsaved changes, holding Save and Discard; the bar SHALL NOT be shown when nothing has changed. The bar stays in view at the bottom of the page while the form runs on below the window,. When the bar appears or grows over the field that has focus, the page SHALL scroll that field clear of it through the app's focus-not-obscured handling, without moving focus; focus that lies outside the bar's column or in a menu, sheet or dialog drawn over it SHALL not move the page. Leaving a page or closing a form with unsaved changes SHALL ask whether to discard them. A save that fails SHALL put back the last saved value, keep a form's draft, and say what went wrong next to the control or in the save bar. Settings are server or device state, not ops: a save that needs the server SHALL be disabled offline with the panel's offline note, and a device setting SHALL save offline.

#### Scenario: A switch saves at once
- **WHEN** the owner turns on Allow attachments on `/settings/server/attachments`
- **THEN** the setting is saved without pressing a button, and the switch shows On after the server confirms

#### Scenario: Save bar on a form
- **WHEN** the owner changes the maximum file size on the same page
- **THEN** a save bar with Save and Discard appears, Discard restores the saved size and hides the bar, and Save stores the size and hides the bar

#### Scenario: The bar does not cover the field being typed in
- **WHEN** an owner in a short window clicks the workspace's Name field near the bottom of the page and types one character
- **THEN** the save bar appears, the page scrolls so the Name field sits just above it, and the typing goes on in the field

#### Scenario: Leaving with unsaved changes
- **WHEN** the owner has edited the outgoing email host without saving and opens another settings page
- **THEN** a dialog asks whether to discard the change, and Cancel keeps the page and the draft

#### Scenario: Failed save
- **WHEN** a switch's save is refused by the server
- **THEN** the switch returns to its previous position and a message next to it says why

#### Scenario: Offline
- **WHEN** a user opens Attachments offline
- **THEN** the switch and the fields are disabled with the offline note, while a device setting such as the calendar grid hours still saves
