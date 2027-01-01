## ADDED Requirements

### Requirement: Lines sent before in a whole vault
In a whole vault, a task line without `🆔` whose `[opentodo:: <link>]` names a live task of the account with no line yet SHALL take that task's id instead of making a new task, and SHALL be written again from the app. Its task SHALL keep its project and values, except that a tick made in the note SHALL complete an open task. Other lines with a link SHALL be new tasks, and a line naming the Inbox SHALL say `[project:: Inbox]`.

#### Scenario: A line sent before is turned on
- **WHEN** `Work/Acme/Meeting.md` holds `- [ ] Call Bob tomorrow [opentodo:: https://todo.example.com/?task=t-bob]`, sent to the Inbox task "Call Bob" due 3 November, and the whole vault's first sync runs
- **THEN** the line reads `- [ ] Call Bob [opentodo:: https://todo.example.com/?task=t-bob] [project:: Inbox] 📅 2026-11-03 🆔 t-bob`, no task is created for it and `OpenTodo.md` is not written

#### Scenario: Ticked in the note
- **WHEN** a sent line is `- [x]` and its task is open in the app at that first sync
- **THEN** the task is completed and the line is written from the app with its done date

#### Scenario: Completed in the app
- **WHEN** a sent line is `- [ ]` and its task was completed in the app
- **THEN** the task stays completed and the line is written `- [x]`

#### Scenario: Two lines link one task
- **WHEN** a second line of the vault links the same task, or a line links a task that is not in the account
- **THEN** that line becomes a new task, as any new line

#### Scenario: Moved to the Inbox in the app
- **WHEN** a task with a line in `Work/Plan.md` is moved to the Inbox in the app
- **THEN** its line gets `[project:: Inbox]`
