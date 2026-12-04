# Spec Delta

## ADDED Requirements

### Requirement: No taglines or helper lines
A screen SHALL NOT print a tagline under its title, a footnote that explains how a value is worked out, an explanation paragraph above a control or a helper line on a card when the screen reads without it; a fact that matters is in the control it is about, in a confirmation's consequence or in Help. In particular:
- Trash's header has no lead line about the retention period; each deleted item keeps its "n days left".
- Updates' header has no lead line.
- All projects has no footnote under the table about how health is worked out.
- Statistics' tiles carry no helper line on Done ("including each day of a recurring task") or on an empty Tracked ("your own time entries"), and "Where does my time go?" has no "No time tracked" line when it falls back to completions: each bar's value then names its unit ("1 task"), and the accessible summary names completed tasks.
- The Share dialog keeps one consequence line under each link section ("A link adds whoever opens it. It works once and expires after the time you choose." and "Anyone with the link sees this project's open tasks without an account: no notes, labels or names."), and has no paragraph after the people list; Help stays at the dialog's foot.
- Updates' filters carry no visible "Project", "Person" or "Kind" label: each control names itself ("All shared projects", "Everyone", "All changes") and keeps its accessible name.
- A task with no comments reads "No comments yet." with no explanation.

Removing these lines changes no data, sync or offline behaviour.

#### Scenario: Trash
- **WHEN** the user opens the Trash with one deleted task and the default retention
- **THEN** the header reads "Trash" with Empty Trash and Help and no lead line, and the task's row still says how many days are left

#### Scenario: Statistics with nothing tracked
- **WHEN** the user opens Statistics for a week with one completed task and no tracked time
- **THEN** Done reads 1 with its change and no note, Tracked reads 0m with no note, and "Where does my time go?" shows the project's bar reading "1 task" and no line above it

#### Scenario: Share dialog
- **WHEN** an owner opens Share on a project
- **THEN** the dialog shows the email field, the people, "Invite with a link" and "Share with a public link", each with its one consequence line and its controls, and the Help link, and no other explanatory paragraph
