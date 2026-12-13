## MODIFIED Requirements

### Requirement: Task origin
A task SHALL have an optional `origin`: where it came from, as one value `{kind, provider?, id?, url?, title?}` with `kind` one of `url`, `email`, `issue`, `import`, `obsidian`, `note`, `form`. The default SHALL be none. It SHALL be stored, synced and converge by last-writer-wins as one whole value, like `due`: two devices that set it concurrently end with one of the two origins on every device, never a mix. It SHALL be set and removed offline and survive edits to any other field. An `email` origin MAY carry a `url` and a `provider` when it comes from a message open in a web mail client (`gmail`, `outlook`): it then opens that message, while an `email` origin without a `url` (email to task) has no link to open. An `obsidian` origin names a note in an Obsidian vault: its `id` is the note's vault-relative path, its `url` the Obsidian link that opens that note, and its chip reads the note's name (the `title` when set, else the last segment of `id` without `.md`) with a note icon. A `form` origin marks a desk request a request form created (OpenSpec `desk-forms`): its `id` is the form's id and its `title` the form's name, which its chip reads. A `note` origin names a standalone note in this app: its `id` is the note's id and its `title` the note's title when the task was made; its chip reads the `title` (else "Note") with a note icon, in a task row the icon alone with the title as its tooltip and accessible name, and opens the note in the app when the note is on the device and not in the Trash, and otherwise says the note is no longer here. A client that does not know a kind SHALL show the origin's `id` without a link and keep the value unchanged.

#### Scenario: Default on creation
- **WHEN** a task is created with only a title
- **THEN** it has no origin, and its export and API representation carry `origin: null`

#### Scenario: Concurrent origins converge whole
- **WHEN** one offline device sets `{kind: "url", url: "https://a.example/x"}` and another sets `{kind: "issue", provider: "github", id: "o/r#7", url: "https://github.com/o/r/issues/7"}` on the same task, and both sync
- **THEN** every device shows the same one of the two origins, with all of its members from the same write

#### Scenario: Origin survives other edits
- **WHEN** a task with an origin is retitled and rescheduled on another device while this one is offline, then both sync
- **THEN** the task keeps its origin and takes the new title and date on every device

#### Scenario: Web mail origin
- **WHEN** a task carries `{kind: "email", provider: "gmail", id: "18f2c3", url: "https://mail.google.com/mail/u/0/#inbox/18f2c3", title: "Boiler service quote"}`
- **THEN** every device shows an origin chip reading "Gmail" with the title as its tooltip that opens the message in a new tab, and `origin: gmail` lists the task in a filter

#### Scenario: Email origin without a link
- **WHEN** a task carries `{kind: "email", id: "<a1@mail.example>"}`
- **THEN** the chip reads "Email" and has no link to open, as before

#### Scenario: Obsidian origin
- **WHEN** a task carries `{kind: "obsidian", id: "Daily/2026-10-29.md", url: "obsidian://open?vault=Notes&file=Daily%2F2026-10-29", title: "2026-10-29"}`
- **THEN** every device shows a chip reading "2026-10-29" with a note icon and the tooltip "Open in Obsidian: Notes › Daily/2026-10-29.md", and `origin: obsidian` lists the task in a filter

#### Scenario: Obsidian origin on an older client
- **WHEN** a client released before the `obsidian` kind syncs a task carrying an `obsidian` origin, and the user retitles the task there
- **THEN** that client shows the chip with the note's path and no link, and after sync every device still holds the same `obsidian` origin and the new title


#### Scenario: Note origin
- **WHEN** a task carries `{kind: "note", id: "5f0c…", title: "Kitchen plan"}` and that note is on the device
- **THEN** its chip reads "Kitchen plan" with a note icon and opens the note in the app, and `origin: note` lists the task in a filter

#### Scenario: Note origin whose note is gone
- **WHEN** the note a `note` origin names is in the Trash or not on the device
- **THEN** the chip still reads its title, activating it says the note is no longer here and opens nothing, and the origin is kept unchanged

#### Scenario: Form origin
- **WHEN** a request form "Hardware problem" creates a request
- **THEN** the task carries `{kind: "form", id: <form id>, title: "Hardware problem"}` and its chip reads "Hardware problem"
