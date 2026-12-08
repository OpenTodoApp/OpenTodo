# Spec Delta

## MODIFIED Requirements

### Requirement: Billing switch
Settings › General › Features SHALL offer a **Billing** switch stored as the synced preference `user_prefs.billing` (`"on"`; empty or any other value reads as off and is kept), off by default. While it is off the interface SHALL show no billing control, except the project menu item of a project that is already billable; values SHALL stay, sync and keep working in filters, the REST API and the agent tools. The switch SHALL be written offline first and converge by last-writer-wins.

#### Scenario: Turned on
- **WHEN** the user turns Billing on
- **THEN** the task page shows a Billing group and the user's other devices show it after their next sync

#### Scenario: Off keeps values
- **WHEN** a task has a billing text and the user turns Billing off
- **THEN** the Billing group is hidden and the text is unchanged in the export and the REST API

### Requirement: Billing snippets
While Billing is on, Settings › General › Features SHALL show **Billing snippets** under the Billing row: a multi-line field holding the person's reusable lines, one per line, stored as the synced preference `user_prefs.billing_snippets`, written when focus leaves with blank lines and duplicates dropped, at most 100 lines of 200 characters. Snippets are user-written content: an encrypted account SHALL encrypt them. They SHALL be personal and SHALL sync to the person's own devices only.

#### Scenario: Snippets saved
- **WHEN** the user writes "Install updates" and "Misc. tests" on two lines and leaves the field
- **THEN** both are the user's snippets on every device of the account, offline included
