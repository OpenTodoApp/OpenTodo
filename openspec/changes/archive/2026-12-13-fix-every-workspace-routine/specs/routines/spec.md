## ADDED Requirements

### Requirement: A routine of every workspace reads its labels by name
A routine of every workspace SHALL work in every workspace its owner belongs to, and never in one they do not. Each workspace has its own labels, so such a routine SHALL read a label its trigger or condition names as the live labels with that name, ignoring case and surrounding spaces, in every workspace the owner belongs to. A Label added or Label removed trigger, a note's Label added trigger and the condition's labels (any, all, none) SHALL hold for any of them, on tasks and notes. A routine of one workspace and a shared project's routine SHALL keep the one label they name. Nothing SHALL be stored or rewritten: names are read when the routine fires, so offline edits converge as before.

#### Scenario: A label in every workspace
- **WHEN** a routine of every workspace sets priority 1 when Personal's label "Errand" is added, the user moves the project Garden to Work, whose tasks now carry Work's "errand", and adds "errand" to another Work task
- **THEN** the routine runs for that task, and a routine of Personal with the same trigger does not

#### Scenario: Never a workspace the owner left
- **WHEN** the owner still has a label "Errand" of a workspace they no longer belong to, and it is added to a task
- **THEN** a routine of every workspace naming Personal's "Errand" does not run
