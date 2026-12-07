## MODIFIED Requirements

### Requirement: A task's link in its row
A task whose row shows no origin (it has none, or an import without a URL) and that has at least one link attachment of its own, not one on a comment, SHALL show its earliest link attachment (by creation time) in the row's trailing group and at the end of a card, where and as an origin with a URL shows: the link icon and the address's host without `www.`, quiet like the counts, with the attachment's name as its tooltip when it differs from the host. It SHALL be a link that opens the address in a new tab without passing the opener or the referrer, SHALL never open, select or drag the task, and SHALL be named "Open link <name>, <host>" when the attachment's name differs from the host it shows, else "Open link <host>", so the name holds the words the item shows (WCAG 2.5.3 Label in Name). Only an `http` or `https` address, as the device reads it after any decryption, SHALL be shown; any other address SHALL not be shown in the row. A row SHALL show at most one item at its end: the origin when it has one, else the link. The display option that hides the origin SHALL hide the link; a link SHALL count as an origin when the list decides whether its trailing group takes width; and the narrow-row rules of "The title comes first on a narrow row" SHALL apply to it as to an origin. It is display only: it writes nothing, shows offline from the device's rows at once, and follows the attachment as it syncs and converges.

#### Scenario: Open a link from the list
- **WHEN** a task "Review the mockup" without an origin has a link attachment "Mockup" to `https://design.example.com/m/1`, and the user clicks the link item at the end of its row
- **THEN** the page opens in a new tab without the referrer, the task does not open, and the item reads "design.example.com" with the tooltip "Mockup" and the name "Open link Mockup, design.example.com"

#### Scenario: The origin wins
- **WHEN** a task with the origin `{kind: "issue", provider: "github", id: "o/r#7", url: "https://github.com/o/r/issues/7"}` also has a link attachment
- **THEN** its row ends with the issue's item only, and the link is in the task's attachments

#### Scenario: Not every link shows
- **WHEN** a task's only links are one on a comment and one that decrypts on the device to `javascript:alert(1)`
- **THEN** its row ends with no link item

#### Scenario: Added offline
- **WHEN** the device is offline and the user adds a link with **Attach › Add a link…** to a task without an origin
- **THEN** its row shows the link at once, and the other devices show it after the next sync

#### Scenario: The columns line up
- **WHEN** the only task of a project list with something at its row's end has a link attachment and no origin
- **THEN** every row of the list keeps the trailing group's width, so the date column ends at the same place on every row

#### Scenario: The name holds what the item shows
- **WHEN** the accessibility gate checks a list whose row shows a link attachment named "Mockup" as "design.example.com"
- **THEN** the item's accessible name contains "design.example.com" and the gate reports no label-content-name-mismatch
