## MODIFIED Requirements

### Requirement: Task origin
A task SHALL have an optional `origin`: where it came from, as one value `{kind, provider?, id?, url?, title?}` with `kind` one of `url`, `email`, `issue`, `import`, `obsidian`, `note`. The default SHALL be none. It SHALL be stored, synced and converge by last-writer-wins as one whole value, like `due`: two devices that set it concurrently end with one of the two origins on every device, never a mix. It SHALL be set and removed offline and survive edits to any other field. An `email` origin MAY carry a `url` and a `provider` when it comes from a message open in a web mail client (`gmail`, `outlook`): it then opens that message, while an `email` origin without a `url` (email to task) has no link to open. An `obsidian` origin names a note in an Obsidian vault: its `id` is the note's vault-relative path, its `url` the Obsidian link that opens that note, and its chip reads the note's name (the `title` when set, else the last segment of `id` without `.md`) with a note icon. A `note` origin names a standalone note in this app: its `id` is the note's id and its `title` the note's title when the task was made; its chip reads the `title` (else "Note") with a note icon, in a task row the icon alone with the title as its tooltip and accessible name, and opens the note in the app when the note is on the device and not in the Trash, and otherwise says the note is no longer here. A client that does not know a kind SHALL show the origin's `id` without a link and keep the value unchanged.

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

### Requirement: Origin validation
The sync and API write paths SHALL accept an origin only when `kind` is from the closed list, `url` (when present) is an `http` or `https` URL with a host or, for `kind: "url"` alone, an app link (OpenSpec `app-links`: a scheme of the RFC 3986 grammar that is not denied and not `http`, `https` or `mailto`, a colon and a rest without whitespace or control characters, at most 2048 bytes), `provider` (when present) is 1 to 32 lower-case letters, digits or hyphens, and no other member is present. For `kind: "obsidian"` alone, `url` SHALL instead be an Obsidian note link of exactly the form `obsidian://open?vault=<vault>&file=<note>`: scheme `obsidian`, action `open`, no path, fragment or user information, exactly the two query members `vault` (1 to 255 characters) and `file` (1 to 1024 characters) once each, and `id` SHALL equal the decoded `file` (with `.md` appended when it has no extension) or, when the decoded `file` has a `#` with text on both sides, the part before the first `#` (with `.md` appended the same way): Obsidian's `open` action reads `Plan#Next steps` and `Plan#^abc123` as the note `Plan` at a heading or block, while a note whose own name has a `#` keeps the whole `file`; an `obsidian` origin SHALL carry no `provider`. A `note` origin SHALL carry neither a `url` nor a `provider`. Every kind but `url` and `obsidian` SHALL keep the `http(s)` rule, so an `obsidian:` URL on an `issue`, `email` or `import` origin is refused; on a `url` origin it is an app link, which opens only for a viewer whose own list allows it. Anything else SHALL be refused as invalid and change nothing. Go and TypeScript SHALL implement these rules against one shared set of vectors.

#### Scenario: Provider shape
- **WHEN** a client submits `origin: {kind: "issue", provider: "My Tracker", id: "1"}`
- **THEN** the write is rejected as invalid

#### Scenario: Unsafe URL refused
- **WHEN** a client submits `origin: {kind: "url", url: "javascript:alert(1)"}`
- **THEN** the write is rejected as invalid and the task's origin is unchanged

#### Scenario: Unknown kind or member refused
- **WHEN** a client submits `origin: {kind: "ticket", id: "1"}` or `origin: {kind: "url", url: "https://a.example", favicon: "x"}`
- **THEN** the write is rejected as invalid

#### Scenario: Email origin without a URL
- **WHEN** a client submits `origin: {kind: "email", id: "<a1@mail.example>"}`
- **THEN** the write is accepted, and the task shows an origin with no link to open

#### Scenario: Cleared
- **WHEN** a client submits `origin: null`
- **THEN** the origin is removed and the task's other fields are untouched

#### Scenario: Obsidian note link accepted
- **WHEN** a client submits `origin: {kind: "obsidian", id: "Meetings/Kick-off.md", url: "obsidian://open?vault=Work%20notes&file=Meetings%2FKick-off"}`
- **THEN** the write is accepted and every device receives the origin unchanged

#### Scenario: Other Obsidian actions refused
- **WHEN** a client submits an `obsidian` origin whose `url` is `obsidian://new?vault=Notes&name=x`, `obsidian://open?path=%2FUsers%2Fme%2FNotes%2Fa.md`, `obsidian://open?vault=Notes&file=a&content=x` or `obsidian://open?vault=Notes&file=a#h`
- **THEN** each write is rejected as invalid and the task's origin is unchanged

#### Scenario: Label and link disagree
- **WHEN** a client submits `origin: {kind: "obsidian", id: "Daily/2026-10-29.md", url: "obsidian://open?vault=Notes&file=Private%2Fdiary"}`
- **THEN** the write is rejected as invalid

#### Scenario: Obsidian scheme on another kind
- **WHEN** a client submits `origin: {kind: "issue", provider: "github", id: "o/r#1", url: "obsidian://open?vault=Notes&file=a"}`
- **THEN** the write is rejected as invalid

#### Scenario: App link on a url origin
- **WHEN** a client submits `origin: {kind: "url", url: "zotero://select/items/ABC"}`
- **THEN** the write is accepted, every device receives it unchanged, and its chip reads "Zotero"

#### Scenario: Link to a block or heading
- **WHEN** a client submits `origin: {kind: "obsidian", id: "Projects/Plan.md", url: "obsidian://open?vault=Notes&file=Projects%2FPlan%23%5Eabc123"}`
- **THEN** it is accepted, the chip reads "Plan" and opens the note at block `^abc123`, and `origin:` search finds it by `Projects/Plan.md`
- **AND** `file=Inbox%23` or `file=%23Heading` has no anchored reading, so only an `id` equal to the whole file (`Inbox#.md`, `#Heading.md`) is accepted

#### Scenario: Note origin with a link refused
- **WHEN** a client submits `origin: {kind: "note", id: "5f0c", url: "https://a.example"}` or `origin: {kind: "note", id: "5f0c", provider: "x"}`
- **THEN** the write is rejected as invalid

#### Scenario: Note origin accepted
- **WHEN** a client submits `origin: {kind: "note", id: "5f0c", title: "Kitchen plan"}`
- **THEN** the write is accepted and every device receives the origin unchanged
