## Context

A note comment is a `comment` entity with `note_id` instead of `task_id` (note-passage-comments D1). The thread's first comment keeps the passage in `anchor` (JSON text `{quote, before, after}`) and `resolved_at`; replies name it as `parent_id`. Anyone who can see the note writes `resolved_at` (D3). Only standalone notes of a shared project carry them. Comment events already fire for them, untested: nothing filters them, `data.task` is null and a project filter never matches.

## Decisions

### D1. One read tool, by note or across notes
`list_note_comments` takes an optional `note_id`, `status` (`open` default, `resolved`, `all`), `limit` (threads, at most 200) and `cursor`. Without `note_id` it reads every standalone note the caller can read, so an agent polling "what is waiting" needs one call. Threads come newest activity first; each carries `last_by_you` (its last comment was written by the caller's account) so an agent sees which threads wait for an answer. Notes are those of `list_notes` (`liveNotes`): a project kept away from assistants, a workspace a token does not reach and a trashed note give nothing, and a `note_id` naming one is a not-found error, the same answer as an unknown id. Comments are read through the registry's `list`, so a relayed read marks ciphertext like every other read.

Rejected: comments inside `get_note`. It would make every note read pay for comments and grow a result agents use for editing.

### D2. Replies through their own tool, no new threads
`reply_to_note_thread` takes `note_id`, `parent_id` (a live comment of that note) and `body`, and writes the same fields as the web client's `commentOnNote`, without `anchor`. Starting a thread would need the server to find the passage's context in the note's Markdown, and the ask is to answer people. The authorship, scope and rate rules of sync apply unchanged.

Rejected: `note_id` on `add_comment`. Its `task_id` is required in the 1.x MCP surface (`docs/stability.md`), and making it optional is a change the surface check refuses; a separate tool also keeps each tool's required arguments plain.

### D3. Resolve as its own write tool
`resolve_note_threads` takes `ids` (first comments of threads, at most 50) and `resolved` (default true; false opens them again) and writes `resolved_at` (now, or null). An id that is not the first comment of a live thread on a readable note is not found; nothing is written then. It is idempotent: a resolved thread stays resolved with its first time. Not destructive.

### D4. Agent accounts
The agent-account ceiling (agent-accounts D4) is "tasks and comments". `reply_to_note_thread` and `resolve_note_threads` write only comments, so they join `add_comment` in it. The in-app assistant does not offer the three tools: people answer threads in the note itself, and its disclosure does not name comment threads. Editing notes (`update_note`) stays out: that widens what an agent account may change and is a separate choice.

### D5. Webhook payload of a note comment
For a comment with `note_id`, `data.note` replaces `data.task`: the note fields of a note event without the text (`id`, `title`, `project_id`, `labels`, `workspace_id`, `created_at`, `deleted_at`). Note events are opt-in in the Webhooks screen; a webhook that chose only comment events does not get the note's text with every comment. `updated_at` is left out: it needs the body clock and is not about the comment. `data.comment` already carries every comment field, now documented: `note_id`, `anchor` and `resolved_at`. A project filter matches when the note is in that project. Comment events are not held for quiet like note events: a comment is written once.

### D6. Encrypted accounts
Comment `body` and `anchor` and the note title are content fields. Without the device relay the read shows the encryption placeholder; with it the values are decrypted on the device. `anchor` is parsed into `quote`, `before` and `after` only when the server can read it; otherwise the result gives `untrusted_text.anchor`, the stored text (the placeholder, or the decrypted JSON with the relay). Writes take ciphertext only, as every write tool does.

### D7. Reach of a note comment
Sync placed every comment by its task, so a note comment fell in the account's default workspace whatever its note: a token limited to another workspace could not see its notes' threads, and one limited to the default workspace saw every note's. The partition now also holds the account's notes (project and workspace only), and a comment with `note_id` is placed where its note is; an unknown note places it in no workspace.

### D8. Size of a read
A thread lists at most 50 comments: its first one and the 49 newest, with `omitted_comments` counting the rest. Threads with more are rare; the cap keeps one page bounded.

## Data model

No change: `note_id`, `anchor` and `resolved_at` exist on `comment`. No migration.

## Size and memory

No dependency. A read without `note_id` loads the caller's comments once per call, like `get_task`'s reads.

## Risks

- An agent replying to its own replies in a loop: the comment rate limit (60 per minute) and the write limits per token bound it, and the `agent:` device prefix lets a webhook receiver skip its own writes.
- Prompt injection through comment text: every body and passage is inside `untrusted_text`, like task comments.
