## ADDED Requirements

### Requirement: Note comment threads tool

The MCP server SHALL offer every token the read tool `list_note_comments`, which returns the comment threads on passages of standalone notes: those of the note named by `note_id`, or of every standalone note the user can read when it is absent. It SHALL accept `status` (`open`, the default, `resolved` or `all`), `limit` (threads, at most 200) and `cursor`. Each thread SHALL carry the id of its first comment, its note's id, `resolved` and `resolved_at`, the time of its last comment, `last_by_you` (whether the user's account wrote its last comment) and its live comments in thread order, each with id, parent id, author id, whether the author is the user and its times; the note's title, the passage (`quote`, `before`, `after`) and every comment's body and author name SHALL be inside `untrusted_text`. Threads SHALL come newest activity first. Notes of projects kept away from assistants, of workspaces a token does not reach, and in the Trash SHALL give no thread, and a `note_id` naming one SHALL be the same not-found tool error as an unknown id. On an end-to-end encrypted account the text SHALL read as the encryption placeholder, or as plaintext when the device relay decrypts it, and a passage the server cannot read SHALL be given as `anchor` text instead of `quote`, `before` and `after`. The tool SHALL write nothing; comments made offline on a device appear once it has synced.

#### Scenario: Read a note's open threads
- **WHEN** Ada commented "this is too formal" on the passage "We kindly request" of the shared note "Pitch" and an assistant calls `list_note_comments` with that note's id
- **THEN** the result has one open thread whose `untrusted_text` has the quote "We kindly request" and whose comment body is "this is too formal", with `last_by_you` false for the assistant's user Bob

#### Scenario: Threads waiting anywhere
- **WHEN** an assistant calls `list_note_comments` without `note_id`
- **THEN** it gets the open threads of every standalone note the user can read, newest activity first, and none of a note in a project kept away from assistants

#### Scenario: Resolved threads
- **WHEN** a thread was resolved and the assistant calls with `status` `open`
- **THEN** that thread is left out, and with `status` `resolved` or `all` it is listed with `resolved` true

#### Scenario: A note it cannot read
- **WHEN** `note_id` names a note of another account, a trashed note or a note of a kept-away project
- **THEN** the call is a not-found tool error and nothing is returned

#### Scenario: Invalid arguments
- **WHEN** `status` is "closed", `limit` is 0 or `cursor` was not returned by the tool
- **THEN** the call is refused naming the argument

### Requirement: Answering note threads

The write tool `reply_to_note_thread` SHALL take `note_id`, a standalone note the user can read, `parent_id`, a live comment of that note, and `body`; the reply SHALL be written as a comment of the note with that parent, the caller's account as author, no passage and no mentions, and SHALL notify nobody. The write tool `resolve_note_threads` SHALL take `ids`, first comments of threads on standalone notes the user can read (at most 50), and `resolved` (default true), and SHALL set each thread's `resolved_at` to the time of the call, or to null when `resolved` is false; a thread already in the asked state SHALL be left unchanged. An id that is not the first comment of a live thread on such a note SHALL fail the whole call with a not-found tool error and nothing written. Both tools SHALL be offered only as the other write tools are (the owner's switch, the user's switch and an `agent` token), SHALL take ciphertext only on an encrypted account, SHALL be available to agent accounts and to tokens limited to workspaces, and SHALL NOT be available for notes of projects kept away from assistants. They SHALL be written as operations that work for offline devices and converge by last-writer-wins per field; viewers of a shared project may reply and resolve, as in the app.

#### Scenario: Reply and resolve
- **WHEN** an assistant calls `reply_to_note_thread` with the note's id, the first comment's id as `parent_id` and "Done: I made it plainer", then `resolve_note_threads` with that thread's id
- **THEN** Ada sees the reply under her comment and the thread under "Resolved (1)", on every device

#### Scenario: A reply without a thread
- **WHEN** `reply_to_note_thread` has no `parent_id`, or a `parent_id` of another note or of a task
- **THEN** the call is refused naming `parent_id` and nothing is written

#### Scenario: The in-app assistant
- **WHEN** the in-app assistant lists its tools
- **THEN** `list_note_comments`, `reply_to_note_thread` and `resolve_note_threads` are not among them

#### Scenario: Writes switched off
- **WHEN** the user's "Let AI apps and agents change my tasks" switch is off
- **THEN** `reply_to_note_thread` and `resolve_note_threads` are not listed, and calling them is refused
