## ADDED Requirements

### Requirement: Label icon
A label MAY carry an icon from the icon catalogue (`design-system` "Icon catalogue"), stored as an additive `icon` field on the label and changed as an ordinary label operation (applied locally first, converging by last-writer-wins). The label menu's Appearance… SHALL offer the searchable icon picker after the colours, with "No icon" first. The sidebar, the Labels page and the label's page header SHALL show the icon in the label's colour in place of the colour dot, and a label chip on a task row SHALL show the icon before the name in the chip's text colour; the icon is decorative and the name stays visible and read. Without an icon, or with a name the device does not know, the label SHALL look as it does without this field. The API (`/api/v1/labels`) and the assistant tools SHALL accept `icon` as a catalogue name or null and reject any other value with `invalid_input`.

#### Scenario: Pick an icon offline
- **WHEN** the device is offline and the user picks the shopping cart icon for "errand" from its menu
- **THEN** the sidebar, the label's page and every "errand" chip show the cart at once, no task is changed, and other devices show it after sync

#### Scenario: Concurrent icon changes
- **WHEN** two devices set different icons for the same label while offline and both sync
- **THEN** every device shows the icon written with the greater timestamp

#### Scenario: No icon
- **WHEN** a label has no icon, or an older client reads a label with one
- **THEN** the label shows its colour dot in the sidebar and its name on a tint on chips, as before

#### Scenario: Set an icon via the API
- **WHEN** a script PATCHes `{"icon":"phone"}` to `/api/v1/labels/<id>` with a bearer token
- **THEN** the response is 200 with `icon` set, and `{"icon":"nope"}` is rejected with 400 `invalid_input`

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials patches a label's icon
- **THEN** the response is 401 `unauthorized`
