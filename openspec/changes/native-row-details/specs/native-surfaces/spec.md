## ADDED Requirements

### Requirement: Native rows follow Show on rows and the row layout
In a native list or the native Today, a task row SHALL show, after the phone row's facts, the task's start, estimate, energy, assignee (in a shared project; "You" for the person) and origin, in the words the web row uses, each left out when the list's Show on rows hides it. In the One line layout the row SHALL show one line of at most four facts. In the Detailed layout the row SHALL show every fact, four to a line, and the first two lines of the task's notes as plain text under the title, read from the notes on the device: nothing for notes the device cannot decrypt, and nothing when Show on rows hides Notes. The web app SHALL send these only to a shell that lists the `row-details` capability; an older shell keeps the phone row's facts.

#### Scenario: The rest of Show on rows
- **WHEN** a task in the native Inbox has a start, an estimate of 90 minutes, deep energy and an origin, and is assigned to the person in a shared project
- **THEN** its row shows after its date "Started …", "1h 30m", "Deep", "You" and the origin's words, in that order, and a screen reader reads them with the row

#### Scenario: Hidden on rows
- **WHEN** the person hides Estimate and Energy under Show on rows for the Inbox
- **THEN** the native rows of the Inbox no longer show the estimate or the energy, and the other facts stay

#### Scenario: Detailed rows show the notes
- **WHEN** a project's rows are Detailed and a task's notes start with a heading and a list
- **THEN** the native row shows the notes as plain text on at most two lines under the title, and every fact under them, four to a line

#### Scenario: One line
- **WHEN** the person switches the list to One line
- **THEN** the native rows show no notes and one line of at most four facts

#### Scenario: Notes the device cannot decrypt
- **WHEN** a task's notes are encrypted with a key this device does not hold
- **THEN** the Detailed row shows no notes, never ciphertext

#### Scenario: An older app
- **WHEN** an app that does not list `row-details` opens a native list
- **THEN** its rows are the phone row's facts only, as before
