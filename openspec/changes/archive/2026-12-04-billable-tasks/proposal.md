# Billable tasks and billing text

## Why

Teams that use OpenTodo for client work bill some tasks to their customers (GitHub issue 2492). An IT support team asked for a way to record, on each billable task, the text that goes on the invoice: a few lines such as "Install updates", "Assign fixed IP address", "Misc. tests". Most lines repeat from task to task, so they want reusable snippets they can combine, and suggestions while they type, so the text is complete and consistent and needs no rewriting before invoicing. Today the only places to put it are the notes (mixed with everything else) or a single-line custom text field, and there is no way to mark a task, or a whole client project, as billable.

## What Changes

- **Settings › Account › Profile › How you work** gains a **Billing** switch (synced `user_prefs.billing`, off by default). Off hides every billing control; it never hides or removes a value.
- While Billing is on, the same card shows **Billing snippets**: the person's reusable lines, one per line (synced `user_prefs.billing_snippets`, user-written content).
- A task gains a **Billable** flag (`task.billable`) and a multi-line **Billing text** (`task.billing_text`, content). While Billing is on, the task page and the docked panel show a Billing group with a **Billable** switch; while the task is billable it shows the Billing text field.
- A project gains a **Billable** flag (`project.billable`): every task of a billable project is billable, without writing anything on the tasks. The project menu offers **Billable tasks** as a check item to whoever may change the project, while Billing is on (or the project is already billable).
- The Billing text field inserts snippets: **Add snippets** picks several at once and appends one line each; typing on a line suggests matching snippets and lines already used in other billing texts on the device, inserted with Enter or Tab.
- The filter language gains `billable`: open tasks that are billable, by their own flag or their project's. `billable & completed = this month` is the invoicing list.
- The REST task and project shapes carry the new fields (generic op-backed fields); the agent tools read and write `billable` and `billing_text` on tasks.

Not **BREAKING**: additive op fields on `task`, `project` and `user_prefs`; no new route, no new environment variable.

Out of scope: amounts, rates and currencies; invoices or an invoice export; a team-wide shared snippet library (snippets are personal; suggestions from other tasks' billing texts give a team shared wording); linking tracked time to billing text; billing in the CLI, CalDAV, the Markdown vault, quick add and CSV import; a row badge for billable tasks.

ROADMAP: not on the roadmap; requested in GitHub issue 2492.

## Capabilities

### New Capabilities

- `billable-tasks`: the Billing switch and snippets, the task and project flags, the Billing text field with snippet insertion and suggestions, and the fields in REST and the agent tools.

### Modified Capabilities

- `filter-queries`: ADDED "Billable term".
