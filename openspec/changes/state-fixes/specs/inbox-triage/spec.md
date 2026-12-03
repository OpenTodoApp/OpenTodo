## MODIFIED Requirements

### Requirement: Entering and leaving the triage mode
The client SHALL offer a triage mode for the Inbox, entered with `g` then `p` from anywhere, with `P` on the Inbox, with the Inbox header's primary action "Process" (showing its key `P`), and with the Vim command `triage`. While the Inbox has open Inbox tasks its header meta SHALL say how many are left to sort ("4 to sort"). The mode SHALL show one open Inbox task at a time: its title, its notes read-only, and its due date, labels and reminders if any. Escape SHALL return to the Inbox with the current task selected. When the Inbox has no Inbox task the mode SHALL show the Inbox zero state: the Inbox zero illustration (OpenSpec `design-system`, "Illustrations") above the text "Inbox zero: every task has a place." and the way back. The header's count SHALL be the Inbox's one number, the one the sidebar, the tab bar and the daily check show: its Inbox tasks as OpenSpec `project-organization` defines them, subtasks included; the Process control SHALL carry no count of its own, and the mode's progress counts its queue.

#### Scenario: Enter with the chord
- **WHEN** focus is not in a text field and the user presses `g` then `p`
- **THEN** the triage mode opens on the first open Inbox task, showing its title and notes

#### Scenario: Enter with P on the Inbox
- **WHEN** the Inbox holds four tasks, focus is not in a text field, and the user presses `P`
- **THEN** the triage mode opens on the first of them; the header had shown "4 to sort" and a primary "Process" button with the key `P`

#### Scenario: Leave with Escape
- **WHEN** the user is on the fourth task and presses Escape
- **THEN** the Inbox list opens with that task selected

#### Scenario: Empty Inbox
- **WHEN** the mode is opened with no open task in the Inbox
- **THEN** it shows the Inbox zero illustration and text with a control that returns to the Inbox, and no decision key does anything

#### Scenario: One number for the Inbox
- **WHEN** the Inbox holds three tasks, one of them with two subtasks
- **THEN** the sidebar shows 5, the header says "5 to sort", the daily check says "5 to process in the Inbox", and the phone's Process button says "Process" with no number
