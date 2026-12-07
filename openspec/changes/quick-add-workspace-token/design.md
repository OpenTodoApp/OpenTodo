# Design: quick-add workspace token

## Context

- The quick-add grammar is single-token and language independent for attributes: `#project`, `@label`, `&person`, `~energy`, `+estimate`, `p1`–`p4`, `spent/estimate`, links. PR #2222 (external, open) proposes `/Section` and `/Project/Section`. `#Parent/Child` is already a project path.
- The parser is pure and offline. The web parser (`web/src/lib/nlp`) and the Go port (`internal/quickadd`) are pinned to each other by `web/src/lib/nlp/quickadd.vectors.json`. The caller passes the projects; labels are returned as names and resolved by the caller.
- Workspaces (spec `workspaces`): a project carries `workspace_id`, a task with a project belongs to its project's workspace, a task without a project carries its own `workspace_id` (null = default). **Every workspace has its own Inbox.** Labels and views carry `workspace_id` too. Workspace names are 1–60 characters and **not unique**: everyone's default is "Personal" until renamed, and someone can own "Family" and be a member of another person's "Family". An account owns at most 20 workspaces.
- The web quick add passes the projects of the current workspace (`projectsIn`); in All workspaces it passes every counted workspace's projects and files a project-less task into the default workspace's Inbox. The server parse route passes **every** project of the account, so `#Website` typed in Personal resolves to Work's Website on the server but not in the app. That mismatch exists today; this change makes it explicit (D6).

## Options

### A. A new sigil, `%Workspace` (recommended)

One token, one meaning. Composes with `#project`, `@label`, `&person` and a future `/section` without changing any of them.

Which character? Everything a user can type without a modifier on a phone is taken or risky:

| Sigil | Verdict |
| --- | --- |
| `!` | Rejected. Apple Reminders and TickTick use `!`/`!!`/`!!!` for priority, so people coming from them type it expecting a priority; exclamations (`Ship it!`, `!!`) are common text; it is the obvious future sigil for a priority vocabulary. |
| `%` | **Chosen.** At the start of a word it is rare in prose (a percent sign follows a number: `50%`). Same symbol page as `#` on iOS and Android keyboards, Shift+5 on US, UK, German, French and Nordic layouts. No other task app gives it a meaning we would contradict. |
| `^` | Possible. Dead key on German and French layouts (needs a second press), reads as "up" or a footnote. |
| `$` | Rejected: money (`$50`), and shell variables in pasted text. |
| `*` | Rejected: Markdown emphasis and bullet lists in pasted lines. |
| `>`, `=` | Rejected: `>` reads as a move or quote; `=` as maths. Neither is on the first symbol page everywhere. |
| `/` | Taken by #2222 (sections) and paths (`/usr/local`). |

### B. `#Workspace/Project`

Rejected:
- `#Home/Docs` already means the sub-project "Docs" of "Home". `#Work/Website` would be ambiguous whenever a project is named like a workspace, which is common ("Work" as a project in Personal).
- It cannot name a workspace's Inbox: `#Work` alone is a project lookup, and `#Work/` with a trailing slash is invisible and easy to get wrong.
- #2222 already extends `/` to sections (`/Project/Section`); a third meaning for the same separator stacks three hierarchies into one token, which the suggestions, chips and misses would all have to explain.
- Path segments match exactly (no prefix), so `#wo/web` would not work; quick capture on a phone wants prefixes.

### C. No new token: `#project` reaches other workspaces

When no project in the current workspace matches, look in the others. It needs no new syntax, and the server parse route already behaves this way. Rejected as the answer to #2120: it cannot reach another workspace's Inbox (the issue's main case), and with more projects in the pool a prefix that used to resolve becomes ambiguous (`#adm` with "Admin" in two workspaces), so lines that work today could stop working. It stays an open question for later (Q4), separate from this change.

### D. A workspace picker on the phone sheet only

A control instead of syntax. Rejected as the whole answer: it leaves the list's quick add, the command bar and the parse route without it, and the issue asks for the syntax. It could complement A (Q2).

## Decisions (for option A)

### D1. Grammar

A whitespace-separated token: `%`, then one or more letters, digits, `.`, `_`, `-` or `'`, starting with a letter or digit; a trailing comma or semicolon is dropped. `%` alone and `%` inside a word (`50%`, `R%D`) are text; inside double quotes and inside a link the token is never read. `%20` is a token by this grammar but only matches a workspace whose name starts with "20", so pasted URL-encoded text stays text in practice. The token is read only when the context lists two or more workspaces; with one or none it is text and gets no chip, so an account without workspaces, and every caller that does not pass them, sees no change.

### D2. Resolution

Workspace names are folded like project names (`foldName`: case, diacritics, spaces, `-`, `_` ignored). Exact folded match first; if several workspaces have exactly that name, the first in the switcher's order wins (default workspace first, then by name, then by id), mirroring "the shallowest project, then the smallest id" for `#`. Otherwise a unique prefix. No match, or an ambiguous prefix, leaves the token in the title with a grey chip ("No workspace “wrk”", "2 workspaces match “f”"), like a `#` miss.

Same-named workspaces are rare but real (two "Family"s). Typing cannot tell them apart; the suggestion list shows both with their mark and owner, and picking either inserts a token that still resolves to the first. We accept this for v1 (Q1).

The first `%` token that names a workspace counts; later ones stay in the title.

### D3. Where the task goes

| Line | Field adds to | Result |
| --- | --- | --- |
| `Idea %Work` | Personal's Inbox, Today, or All workspaces | Work's Inbox |
| `Idea %Work` | project "Website" of Work | Website (the token agrees with the field; the chip still shows) |
| `Idea %Work` | project "Garden" of Personal | Work's Inbox |
| `Idea %Work #Website` | anything | Website of Work |
| `Idea %Work #Garden` (Garden only in Personal) | anything | Work's Inbox; `#Garden` stays in the title with "No project “Garden” in Work" |
| `Idea %Personal` | Work's Inbox | Personal's Inbox (no `workspace_id` written: null is the default) |

The issue's three options for a conflict: (1) workspace wins, project token stays in the title; (2) a grey chip explains it; (3) Inbox, project ignored. We take (1) and (2) together: the token stays as text so nothing is lost and the chip says why. (3) silently drops a word the person typed. "The project wins and the workspace token is ignored" contradicts the one token whose only job is the workspace.

Section rows (`+` in a section) and a field with a fixed section keep the section only when the task stays in its project.

### D4. The other tokens follow the target

The parser resolves `#` after the whole line is read, against the target workspace's projects when a `%` token matched (order independent, like the deferred `&name` and #2222's deferred bare sections). The caller resolves `@label` names among the target workspace's labels, and a label that does not exist there is created in the target workspace in the same batch. `&name` already resolves among the members of the target project. Feature switches: a token for a feature the target workspace has off (`30m/2h` with time tracking off there) is read as today; the field is hidden in that workspace, exactly as when a task is moved there.

### D5. Data and parity

- Parse context (web `ParseContext`, Go `Context`): `workspaces?: {id, name, default}[]`; each `ProjectRef`/`Project` gains `workspace?: string`, the workspace the caller already computed for it (the `Partition` rules, so a shared project of a non-member sits in their default workspace). The caller passes **every** workspace's projects when it passes workspaces, and the parser narrows `#` to the current set itself: a new `currentWorkspaces?: string[]` (one id, or the counted ids in All workspaces) says which projects `#` sees without a `%` token. Without `workspaces`, `#` sees every project passed, as today.
- Result: `workspace: string | null` and a `workspace` chip; `unmatched` entries gain `of: 'workspace'`, and a `#` miss scoped by a workspace carries it so the chip can name it.
- Vectors: a block of cases with `ctx.workspaces`, each project with `workspace`, `workspace` compared when a case states it: the table in D3, prefix and ambiguous prefix, duplicate names, one workspace (text), `50%`, `%20`, quotes, a link, trailing comma, first match only, both orders with `#`, dismissal.
- Ops: none new. The task's creating batch writes `workspace_id` (null for the default) when the task has no project, and a new label's `workspace_id`, through `mutate()`, offline. Convergence is the task's and label's own last-writer-wins.
- Parse route: the server already loads every project; it adds the account's workspaces, each project's workspace, and `currentWorkspaces` = every workspace, so `#` without `%` keeps resolving as the route does today (it has no notion of a current workspace; Q4, Q5). Additive answer fields only.

### D6. Suggestions, chips and the command bar

- Typing `%` lists the workspaces with their icon or colour and name, the current one last, narrowed as typed on any word; no Create entry (a workspace needs a connection to be created). Picking inserts `%` plus the folded name.
- The chip: the workspace's mark and name, dismissible; dismissing keeps `%name` as text and `#` re-resolves in the current workspace.
- After a `%` token, `#` suggestions list the target workspace's projects.
- The command bar's Add mode: a Workspace row when the line sets one, with `%` as its hint when empty — only on accounts with two or more workspaces.
- No new button: the interface budget counts the phone tool row and a list's field buttons; both are already full. The token works there by typing (Q2).

### D7. Not read while editing a title

A title edit sets fields on an existing task. Moving a task between workspaces has its own rules (subtasks, sections, assignee checks in a closed directory) under "Moving projects and tasks between workspaces", and an accidental `%` in a title edit would move the task out of sight. The token stays text in title edits; Move is the way. #2222 makes the same call for subtask lines.

### D8. i18n

No vocabulary: the sigil and the names are language independent, so `vocab.json` and the language files are untouched. New catalog strings: the chip's accessible name ("Workspace: {name}"), "No workspace “{token}”", "{count} workspaces match “{token}”", "No project “{token}” in {workspace}", and the Workspace row label. `make i18n-check` covers them.

## Interface budget

No chrome row, sidebar destination, task property or scroll region is added. The chip lives in the existing preview row, the suggestions in the existing list, the command bar row only appears when set. No new shortcut.

## Risks

- A `%` token in pasted text that happens to prefix a workspace name (`%fam` in a recipe) files the task elsewhere. Mitigation: only on accounts with two or more workspaces, word-start only, the chip is visible before Enter, and Undo applies.
- Duplicate workspace names (D2, Q1).
- Divergence between the app and the parse route over `#` without `%` (Context) is kept, not widened.

## Open questions

- Q1. Duplicate names: accept "first in switcher order" (recommended), or show an ambiguous chip so the person must rename one?
- Q2. Phone and list buttons: none (recommended for v1), or one "Other workspace" entry at the end of the project tool's list that writes `%name`?
- Q3. Voice: a spoken "workspace <name>" normalised to `%name` in each language's vocabulary, now or later?
- Q4. Should `#project` without `%` ever reach other workspaces (option C), to match the parse route, or should the route narrow to the default workspace to match the app?
- Q5. Should the parse route take an optional `workspace_id` hint as its "current" workspace (the extension could pass the one the person chose)?
