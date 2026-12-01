## MODIFIED Requirements

### Requirement: Inbox source lines
Each top-level task row of the Inbox SHALL carry a second line under its title, at the metadata size in the muted colour with an icon for its kind, saying where the task came from and when it was added: the source, a middle dot, and the time since its creation ("5 min ago", "2 h ago", "3 d ago", its date after a week). The source SHALL be read on the device from the task's origin when it has one ("From email", "From email (Gmail)" for a message opened in a web mail client, "From example.org" for a page, the issue's id such as "From acme/app#12", "Imported from todoist"), else from the device that wrote the task's creation ("From a calendar app" for a CalDAV app, "Added by an AI assistant" for an MCP agent, an agent token or the in-app assistant, "From a Markdown vault", "Imported"), else "Added". A task created through the REST API with a session or a full token (the command-line client, a script) SHALL read "Added" like a task made in the app; its History names the API. The line SHALL take the place of the origin item on Inbox rows; the task page and the docked task SHALL still show the origin with its link. Nothing SHALL be requested or written to show it, so it reads the same offline and on every device once the task has synced.

#### Scenario: A mail
- **WHEN** a task was created from an email to the Inbox address three days ago
- **THEN** its Inbox row reads "From email · 3 d ago" under the title, with the mail icon, and no origin item at the row's end

#### Scenario: A calendar app
- **WHEN** a task was created two hours ago in a calendar app through CalDAV
- **THEN** its Inbox row reads "From a calendar app · 2 h ago"

#### Scenario: Made in the app
- **WHEN** a task was typed into the Inbox's quick add five minutes ago
- **THEN** its row reads "Added · 5 min ago"

#### Scenario: Created through the API
- **WHEN** a script created a task without an origin through the REST API two hours ago
- **THEN** its Inbox row reads "Added · 2 h ago", and the task's History labels its creation "API"
