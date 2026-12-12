# Proposal

## Why

Households and small groups who share a project still talk somewhere else: "we're out of milk" goes to a messaging app, then someone copies it into OpenTodo, or forgets. Comments help, but only once a task exists. A general chat would solve it the wrong way: it is built to interrupt, it competes with the apps people already talk in, and it fights "calm by default". The owner chose the middle way in the roadmap review (2026-12-12): a conversation that belongs to a shared project, read when you want, where a message can become a task.

## What Changes

- **Project conversations**: every shared project has one conversation, opened from the project's header (a phone: its menu), visible to the project's members.
- **A message is a comment on the project** instead of on a task, so it has everything comments have: Markdown, replies, @mentions, reactions, edit and delete, offline writing and convergence through the op log.
- **Make a task from a message** with one action: the message's text becomes a task in the project, and the task links back to the message.
- **Calm by default**: a new message never notifies. An @mention notifies as a comment mention does. A device can turn on the "Conversations" notification category in its own settings. The conversation shows how many messages are new since the person last read it, in the project only (never in the sidebar or a badge), and not at all in quiet mode.
- A conversation is offered only in projects with at least one other member.

Out of scope: direct messages between two people, conversations outside a project, voice and video, typing indicators, read receipts, and conversations on a task page or desk request (those keep their comments). Not **BREAKING**. Advances ROADMAP.md medium range: "Families and small groups".

## Capabilities

### New Capabilities

- `project-conversations`: a conversation per shared project, built on comments.

### Modified Capabilities

None.

## Impact

- Data: an additive `project_id` field on the `comment` entity (a message has `project_id` and no `task_id`), declared once in `internal/sync/ops.go` `Schema`; an additive personal `conversation_read` record per project for "new since you last read". No field is renamed.
- Server: one route, `GET /api/v1/projects/{id}/conversation`, through `routes.handle` with the signed-in policy; writes go through `/api/v1/sync` like every comment. Push gains the category `conversations`, off by default.
- Web: the conversation panel reuses the comment thread and composer. Within the interface budget: one header action on a shared project (the project header already has room for two).
- No dependency.
