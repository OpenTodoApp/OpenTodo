## MODIFIED Requirements

### Requirement: Notes in the API
`GET /api/v1/notes`, `POST /api/v1/notes`, `GET /api/v1/notes/{id}`, `PATCH /api/v1/notes/{id}` and `DELETE /api/v1/notes/{id}` SHALL list, create, read, update and delete notes the caller can see, through the same policies, scope checks and refusals as the other collections, writing through the operation log with `ApplyStrict` and waking devices. A read SHALL return the note's `body_version` and its pending appends, and `pinned`, whether the caller has pinned it. A write of `description` without `notes_doc` SHALL be folded into the document by the next device that opens the note (the fold-back rule of `rich-text-editing`). `POST /api/v1/notes/{id}/append`, `POST /api/v1/tasks/{id}/note/append` and `POST /api/v1/notes/{id}/to-task` SHALL require a signed-in caller with a token or session that may write, SHALL refuse `read` and `agent` tokens, and SHALL write one batch: an append writes one pending append (see "Appended text merges into the document"); to-task creates a task with the note's title, document, projection, project and labels and moves the note to the Trash. Offline devices receive these writes on their next sync and converge on them like any other operation. `PUT /api/v1/notes/{id}/pin` and `DELETE /api/v1/notes/{id}/pin` SHALL pin and unpin a live note the caller can read, a viewer included, as an entry of the caller's own favourites with the same refusals for `read` and `agent` tokens, SHALL answer 200 with the note, and SHALL write nothing when it is already so. `pinned` in the body of any other write SHALL be ignored. On an encrypted account the server SHALL show that the note is encrypted instead of its text, and to-task SHALL require the new task's values sealed by the caller.

#### Scenario: Create through the API
- **WHEN** a script posts `{"title": "Wi-Fi", "description": "- network: home"}` to `/api/v1/notes` with a full token
- **THEN** the response is 201 with the note, and the app shows it with a bullet after sync

#### Scenario: Unauthenticated request
- **WHEN** a request without credentials asks `GET /api/v1/notes` or posts to `/api/v1/notes/{id}/append`
- **THEN** the response is 401 `unauthorized`

#### Scenario: Read token cannot write
- **WHEN** a request with a `read` token posts to `/api/v1/notes` or to `/api/v1/notes/{id}/to-task`
- **THEN** the response is 403 and nothing is written

#### Scenario: Viewer writes a shared note
- **WHEN** a viewer of a shared project patches one of its notes or appends to it
- **THEN** the response is 403 `forbidden` and the note is unchanged

#### Scenario: Unknown note
- **WHEN** an authenticated caller asks for, appends to or converts a note id that does not exist for them
- **THEN** the response is 404 `not_found`

#### Scenario: Turn into a task through the API
- **WHEN** a script with a full token posts to `/api/v1/notes/{id}/to-task` for the note "Call the plumber" in "Home"
- **THEN** the response is 201 with a task "Call the plumber" in "Home" carrying the same note, and the note is in the Trash on every device after sync

#### Scenario: Pin through the API
- **WHEN** a script with a full token sends `PUT /api/v1/notes/{id}/pin` twice for the note "Wi-Fi"
- **THEN** both answers are 200 with `pinned` true, one change is written, and "Wi-Fi" is pinned on the user's devices after sync

#### Scenario: Another member's pin
- **WHEN** Anna pins a note of a project shared with Bob and Bob reads the note
- **THEN** Bob's answer has `pinned` false

### Requirement: Notes in the CLI
The CLI SHALL offer `ot notes list` (also bare `ot notes`, with `--source`, `--standalone`, `--project`, `--label`, `--pinned`, `--search` and `--limit`), `ot notes search <text>`, `ot notes show <ref>`, `ot notes add <title>` (with `--project`, `--label`, `--body` or `--body-file`, `--idempotency-key`), `ot notes edit <ref>` (with `--title`, `--project`, `--label`, `--body` or `--body-file`), `ot notes append <ref> <text>` (or `--body-file`), `ot notes pin <ref>...`, `ot notes unpin <ref>...`, `ot notes rm <ref>...` and `ot notes to-task <ref>`, with table output and `--json` output described in `ot schema`, `--dry-run` on every write and `--read-only` refusing every write. References SHALL be ids or unambiguous title prefixes. Search SHALL be done on the user's machine over the notes the API returned, with the matching and ranking of "Searching notes on the device". Text SHALL be read and written as Markdown through the REST routes: `show` prints the projection followed by pending appends; `edit --body` replaces the text with the version check of "Plain-text replacement checks the version"; `append` never replaces text. `list` SHALL say which notes are pinned, templates or shelved, and `pin` and `unpin` SHALL change only the user's own pins. `rm` SHALL move notes to the Trash with the `--yes` rules of `ot rm`. The CLI is online-only: a write either reaches the server and then every device on its next sync, or fails with nothing written.

#### Scenario: CLI search
- **WHEN** the user runs `ot notes search plumber`
- **THEN** the notes whose title or text contain "plumber" are listed with their project, title matches first, from the notes the API returned

#### Scenario: Show as Markdown
- **WHEN** the user runs `ot notes show 3fa1` for a note with a checklist and one pending append
- **THEN** the checklist is printed as `- [ ]` lines followed by the appended text

#### Scenario: Append from a script
- **WHEN** a script runs `ot notes append "Meeting" "- decided: ship Friday" --json`
- **THEN** the envelope carries the note id and the append id, and after sync every device shows the line at the end of the note, with any edit made on a phone meanwhile kept

#### Scenario: Edit refused after a newer change
- **WHEN** the user runs `ot notes edit 3fa1 --body-file notes.md` and the note was edited in the app after the CLI read it
- **THEN** the command fails with `body_changed`, exit 1, and the note is unchanged

#### Scenario: Remove needs --yes off a terminal
- **WHEN** an agent runs `ot notes rm 3fa1 --json` without a terminal and without `--yes`
- **THEN** nothing is deleted and the exit code is 2

#### Scenario: Turn into a task
- **WHEN** the user runs `ot notes to-task "Call the plumber"`
- **THEN** the task id is printed, the task has the note's text, and the note is in the Trash

#### Scenario: Pin from the shell
- **WHEN** the user runs `ot notes pin Wi-Fi Trip` and then `ot notes list --pinned`
- **THEN** both notes are listed, and they are pinned in the app after sync

### Requirement: Notes for AI agents: reads
The agent tool registry SHALL offer the read tools `list_notes` (with source, project, label and pinned filters, a limit and a cursor, newest first), `search_notes` (a query with the same filters, matched and ranked like "Searching notes on the device") and `get_note` (title, Markdown text, pending appends, project, labels, `body_version`, updated time), and MCP SHALL offer the resources `opentodo://notes` (the newest standalone notes) and `opentodo://notes/{id}` (as `get_note`). The three SHALL mark a standalone note `pinned`, `template` or `shelved` when it is. They SHALL be available behind the owner's MCP switch to every token MCP accepts and to the in-app assistant, SHALL exclude deleted notes, write nothing, reflect only what devices have synced, and return every title, text, snippet and append inside `untrusted_text`.

#### Scenario: Assistant reads a note
- **WHEN** an MCP client with a read token calls `get_note` for a note
- **THEN** it receives the title and the Markdown text inside `untrusted_text`, and the `body_version`

#### Scenario: Search
- **WHEN** an MCP client calls `search_notes` with `query: "plumber"` on a plaintext account
- **THEN** the matching task, project and standalone notes are returned with snippets marked as untrusted, title matches first

#### Scenario: Resource
- **WHEN** an MCP client reads `opentodo://notes`
- **THEN** it receives the newest standalone notes as `list_notes` returns them

#### Scenario: MCP switched off
- **WHEN** the owner has turned MCP off and a client calls `list_notes`
- **THEN** the call is refused as for every MCP tool

#### Scenario: Pinned notes only
- **WHEN** an MCP client calls `list_notes` with `pinned: true` and the user has pinned two notes
- **THEN** it receives those two, each with `pinned: true`
