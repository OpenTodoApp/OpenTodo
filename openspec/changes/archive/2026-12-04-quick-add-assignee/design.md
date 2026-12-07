## Context

The quick-add parser (`web/src/lib/nlp`, mirrored by `internal/quickadd` and pinned by `quickadd.vectors.json`) is a pure function of the line and a context: date, languages, projects and a few switches. It knows nothing of members, nor of the project the field adds to; the screen fills that in after parsing. A task's `assignee_id` already exists (`task-assignment`), is written by `createTask` in the creating batch, and the server refuses an assignee who is not a member of the task's project.

## Goals / Non-Goals

**Goals:** one token that assigns in the line; the same task from every quick add and the CLI; names never matched across projects or workspaces; no new op field, route or dependency.

**Non-Goals:** grouping or filtering by person; assigning in title edits, routines or the parse route; a keyword for yourself.

## Decisions

### D1. `&` is the token

`#`, `@`, `p1`, `+`, `~` and `30m/2h` are taken; `/` is proposed for sections (#2222) and `!`/`%` for workspaces (#2120). A word such as `for` collides with the date grammar (`pour`, `para` already mean "due"). `&` is free, reads as "and/with", and in ordinary text stands alone (`Fish & chips`) or inside a word (`R&D`), neither of which is a token: the name part must be letters, digits or `. _ - '`. `@` stays labels; mentions in comments are a different field.

Alternatives: `@@name` (two keys, and `@` means labels), `>name` (reads as "move to"), `for name` (language collisions). Rejected.

### D2. The parse context carries the field's project and the members it may assign

`ParseContext.projectId` (Go `Context.ProjectID`) is the project a line without a `#project` lands in, and `members` (`Members`) lists `{projectId, id, name, email}` for each shared project the field offers. The web builds the list from the cached memberships, filtered to the field's own `projects` (the current workspace's), so a name from another workspace or a project the field does not offer can never match, and nothing about members leaves the device. Both fields are optional: a caller that passes neither gets today's behaviour, which keeps every existing caller and vector unchanged. #2222 adds a `projectId` with the same meaning for sections; the two merge into one field.

### D3. Resolution after the line is read

`&name` tokens are collected while scanning and resolved at the end against the target project (the line's `#project`, else `projectId`), so `&sam #flat` and `#flat &sam` agree. Among that project's members, a member answers to the folded whole name, its first word and the email's local part: one exact match wins, else one prefix match; several or none leave the token in the title. The first token that names someone is the assignee; any other `&` token stays text. No target, or a target with no member listed (a personal project), means no resolution at all.

### D4. Misses are explained only where someone could be assigned

In a shared target a name that fits nobody, or several people, gets a grey chip like an unknown `#project` ("No member “x” · stays in the title", "2 members match “sa”"), and activating it reopens the suggestions. It names nobody. Elsewhere `&word` is silent text, so the Inbox and personal lists never show a chip for a stray `&`.

### D5. Suggestions and the command bar

Typing `&` opens the field's suggestion list with the target project's members (name, then email), narrowed as you type, only while that project has members; there is no Create entry. Picking inserts the shortest token that names exactly that person: the first name, else the whole name without spaces, else the email's local part. The command bar's field rows list **Assignee** when the line sets one, like Deadline or Repeats; it is not a base row, because most lists are personal and the row would do nothing there.

### D6. The CLI

`ot add --natural` parses once; when the line holds `&` and lands in a project (its `#project`, else `--project`), it reads that project's members (`GET /api/v1/projects/{id}/members`) and parses again with them. An unshared project lists only its owner there, which the CLI treats as "nobody to assign", as the app does. The result sets `assignee_id` on `POST /api/v1/tasks`.

## Data model impact

None. `assignee_id` is an existing task field written in the creating batch; no op field is added, renamed or removed. The parse context is transient.

## Offline and convergence

Parsing reads the cached memberships, so it works offline. The task and its assignee are one batch; the server re-checks membership when the op arrives and refuses it (`not_a_member`) as for any assignment, after which the device's copy converges to the server's. A member removed meanwhile is unassigned by the server's own ops, as today.

## Interface budget

No new screen, row of chrome or shortcut. The chip joins the preview row, the suggestion list is the existing one, and the Assignee field row appears only when the line sets it. Task row properties are unchanged.

## Size

No dependency. A few hundred bytes in the quick-add chunk.

## Risks / Trade-offs

- **`&` typed in prose** (`Q&A`, `Fish & chips`): never a token. `&word` in a shared project may show a miss chip; × keeps it as text.
- **Two members with the same first name**: the first name is ambiguous, the whole name or email name still works, and the suggestion inserts it.
- **Translations**: two new strings in every shipped catalog.
