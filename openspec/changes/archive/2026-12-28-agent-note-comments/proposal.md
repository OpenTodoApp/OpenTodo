## Why

People comment on passages of shared notes (`note-comments`), and assistants can read and edit notes, but an assistant cannot see those comments or answer them (#3833). Working on a draft with an agent the way one works with a colleague, select a passage, comment "this is too formal", get a reply in the thread, needs the agent to read the threads with their passages, reply, resolve, and hear about a new comment.

## What Changes

- A read tool `list_note_comments`: the comment threads of one standalone note, or of every note the caller can read, each with the passage it is about (quote and the words around it), whether it is resolved, and its comments in order inside `untrusted_text`. Open threads by default.
- A write tool `reply_to_note_thread` (`note_id`, `parent_id`, `body`): a reply in a note's thread. An assistant answers threads; it does not start new ones on a passage.
- A write tool `resolve_note_threads`: resolve threads, or open them again.
- Comment webhooks for note comments become a documented, tested contract: `data.note` (the note's readable fields) in place of `data.task`, a project filter that follows the note's project, and `note_id`, `anchor` and `resolved_at` in `data.comment`. Resolving a thread is a `comment.updated` of its first comment. No new event.

Every existing limit holds: projects kept away from assistants, the owner's and the user's write switches, agent tokens only for writes, end-to-end encrypted accounts (ciphertext in, placeholder or the device relay out), workspace-limited tokens, the comment rate limit, and comment text always as untrusted data.

Out of scope: letting agent accounts edit notes (their ceiling stays tasks and comments; widening it is a separate choice), starting a thread on a passage, REST routes and `ot` commands for note comments, the in-app assistant (its manifest does not list the new tools), and a webhook filter for "comments not written by me" (a receiver ignores its own writes by the `agent:` device prefix, as today). Advances the agent tools work (`agent-tools-complete`) and the `agent-accounts` collaboration story.

## Capabilities

### Modified Capabilities

- `mcp-server`: the `list_note_comments` read tool and the `reply_to_note_thread` and `resolve_note_threads` write tools.
- `webhooks`: comment events for comments on notes.

## Impact

`internal/agenttools` (three new tools; the agent-account ceiling and the workspace-token list gain them), `internal/assistant` (the in-app assistant does not offer them), `internal/webhook` (note comments' payload and project filter), docs (`docs/mcp.md`, `docs/webhooks.md`), tool goldens and the v1 surface fixture. No new route, op field, migration, dependency or environment variable; nothing **BREAKING** (`data.task` of a note comment's event was `null` and undocumented).
