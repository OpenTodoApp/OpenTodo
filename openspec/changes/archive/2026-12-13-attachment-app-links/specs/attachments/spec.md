## MODIFIED Requirements

### Requirement: Link attachments
An attachment MAY carry a link instead of a file. A link attachment SHALL have an `http` or `https` URL or a link to another app as `app-links` defines it, no stored bytes, size zero, SHALL not count toward any quota. An `http(s)` link SHALL be shown as a link that opens in a new tab without referrer; a link to another app SHALL be stored as written and open as `app-links` requires, only for the viewer's own list and through its confirmation. The app SHALL open a link attachment only when its URL, as the device reads it after any decryption, is `http`, `https` or such a link to another app: the server cannot check an encrypted URL. Link metadata syncs and converges like every other attachment field, offline too.

#### Scenario: Attach a link
- **WHEN** a user attaches `https://example.org/spec.pdf` to a task
- **THEN** the task lists a link attachment named after the URL's last path segment, opening in a new tab with `rel="noopener noreferrer"`

#### Scenario: Attach a link to another app
- **WHEN** a user attaches `obsidian://open?vault=V&file=Note` to a task through Add a link… or the API without a name
- **THEN** the task lists a link attachment named "Obsidian" whose URL is the address as written, and the operation is accepted by the server

#### Scenario: Unsafe scheme
- **WHEN** a device submits a link attachment whose URL scheme is `javascript`
- **THEN** the operation is rejected as invalid and nothing is stored

#### Scenario: Unsafe scheme inside an encrypted value
- **WHEN** an encrypted account's link attachment decrypts on the device to a `javascript:` or `data:` URL
- **THEN** opening it does nothing, and no page or script runs
