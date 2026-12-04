# Design: billable tasks and billing text

## Context

The request (GitHub issue 2492) comes from a support team that bills tasks to customers. The existing pieces it touches: op fields in `internal/sync/ops.go`, the How you work card (the Energy levels and Time sectors switches are the same kind of personal switch), the task page's groups (`FieldsGroup`), the project menu's check items (`nextActionItem`), and the filter language with its Go twin.

## Decisions

### D1 Fields

All additive:

| Entity | Field | Kind | Content | Meaning |
| --- | --- | --- | --- | --- |
| `user_prefs` | `billing` | string | no | `"on"` shows billing controls; empty or anything else is off and kept |
| `user_prefs` | `billing_snippets` | string | yes | the person's snippets, one per line |
| `task` | `billable` | bool | no | the task is billable |
| `task` | `billing_text` | string | yes | the text for the invoice, multi-line |
| `project` | `billable` | bool | no | every task of the project is billable |

Each field converges by last-writer-wins like its neighbours and is written offline first. `billing_text` and `billing_snippets` are user-written, so an encrypted account encrypts them (`e2ee.ContentFields`, generated). Clients keep a billing text to 5,000 characters and the snippets to 100 lines of 200 characters; the server checks the kind only, as for notes.

Rejected: a custom field type "long text" plus a snippet list per field definition. It would put the feature behind the Fields dialog of every project and give no project-wide "billable" switch, which is what the request asks for.

### D2 Billable is derived

A task is billable when `task.billable` is true or its project's `billable` is true. Turning a project's flag on writes one op, never one per task, so it converges trivially and new tasks in the project are billable at once. The project's flag does not reach sub-projects: a client project's sub-projects each set their own (one more click; no inheritance rule to explain). In a billable project the task's switch shows on and is disabled, with the project named in its description, so the source of the state is visible.

Rejected: copying the flag onto every task when the project's flag changes. It writes many ops, races with tasks added on another device, and leaves "turn it off again" ambiguous.

### D3 One personal switch

`user_prefs.billing` is personal, like Energy levels: each team member turns it on for themself. Off hides the Billing group, the project menu item (unless the project is already billable) and the snippets row; values stay, sync and keep working in filters, REST and the agent tools.

Rejected: a workspace feature switch (`workspace-feature-switches`). Those switch off features that exist by default; billing is opt-in for few people, and a personal switch keeps the people who don't bill free of it even in a team that does.

### D4 The Billing group

In the task page and the docked panel, after Fields: a section headed "Billing" with the Billable switch and, while billable, the Billing text field: a textarea that grows with its text, written when focus leaves (one op, undoable), Escape restoring the stored text. Read-only for viewers. Under the field, **Add snippets** opens a popover with the snippets as a multi-select list with search; **Add** appends the chosen ones, one per line, in the order of the snippet list, skipping a line the text already holds.

### D5 Suggestions while typing

While the caret is on a line with at least two characters, a listbox under the field offers up to five lines that contain the typed text (ignoring case and accents), from the person's snippets first, then lines of other tasks' billing texts on the device, most-used first, without duplicates and without the line itself. ArrowDown and ArrowUp move, Enter or Tab replaces the current line with the suggestion, Escape closes the list. The field is `role="combobox"` with `aria-autocomplete="list"`. It reads only local data, so it works offline.

### D6 Snippets in Settings

Under the Billing switch, while it is on: a "Billing snippets" row with a textarea, one snippet per line, written when focus leaves; blank lines and duplicates are dropped on write. No dialog.

### D7 Project menu

The project menu's settings group gains a check item **Billable tasks** (`kind: 'check'`), for whoever may change the project (`canEditProject`), shown while Billing is on or while the project is billable (so it can be turned off). The command palette gets it through the same menu data.

### D8 Filter term

`billable` is a simple keyword in the web and Go parsers and a reserved word: open tasks whose own flag or project's flag is set (D2). Negation is the existing `!billable`. The Go evaluator reads the project from its context's projects, so saved views validate and routines find the same tasks.

### D9 REST and agents

REST task and project writes already accept every op-backed field of the schema; the new fields are booleans and strings with the generic kind checks. The agent tools add `billable` (boolean) and `billing_text` (string, marked untrusted on read) to the task write properties and the task read shape.

## Data model impact

Five additive op fields, no migration (the generic row columns hold them), no renamed field.

## Size impact

No dependency. The Billing group and the snippet popover are a lazily loaded chunk of the task page, so the first-load budget is unchanged; runtime memory is unchanged.

## Interface budget

No chrome is added above any list. The task page gains one group below Fields, only for people with Billing on; it adds no task property to rows (out of scope). No sidebar destination, no scroll region, no shortcut.

## Risks

- A long list of history suggestions on a large account: lines are collected once per open of the field from the tasks the device holds and capped at 500 distinct lines.
- People expecting snippets to be shared by the team: the history suggestions cover the shared wording; a shared library can be a later change.
