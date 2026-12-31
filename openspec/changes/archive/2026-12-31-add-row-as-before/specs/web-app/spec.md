## RENAMED Requirements

- FROM: `### Requirement: Suggestions under the add bar`
- TO: `### Requirement: Suggestions under the add row`

## MODIFIED Requirements

### Requirement: Suggestions under the add row

While a person types in a list's quick add on a computer, it SHALL offer at most three suggestions at the end of the line under the field, after a short pause in typing, each one a pill that a click or Tab applies and that is never applied on its own: a project and a label, when the line names none and the open tasks of this device whose titles share words with it point at one (a label only when two words or two tasks point at it); a day, when the line names none and most of the similar open tasks with a date fall on the same weekday (today's word when it is today); and, when the line has the words for it in the language of the app, "with {person}" to link the person and "waiting for {person}" to wait on them, both as chips that write nothing until the task is added. The words for "with" and "waiting for" SHALL be known in every language the quick add parser reads, and the app's language picks them; in another language the row offers neither. Waiting on someone outside People SHALL need a capitalised name. A suggestion SHALL leave the text as typed. Suggestions SHALL be announced politely and SHALL be computed on the device: no request leaves it. While the row has focus or text, the line under it SHALL keep its room, so the list under it does not move as chips and suggestions come and go; new chips SHALL NOT move the suggestions sideways, and the suggestions SHALL fade in only when they first appear, without motion when reduced motion is on.

#### Scenario: A project from similar tasks

- **WHEN** the person types "Book the workshop" and two open tasks of Work share those words
- **THEN** a "Work" pill shows at the end of the line under the field, and Tab sets the project

#### Scenario: Waiting for someone in Italian

- **WHEN** the app is in Italian and the person types "Preventivo, aspetto Marco"
- **THEN** a pill offers "In attesa di Marco Bianchi", and once taken the task is added waiting on Marco

#### Scenario: Nothing to suggest

- **WHEN** the line shares no words with any open task and names no day word or person
- **THEN** no pill shows

#### Scenario: The list stays still while typing

- **WHEN** the person types "Call the plumber tomorrow #Work" in Today's add row
- **THEN** the date and project chips appear under the field and the first row of the list does not move

## REMOVED Requirements

### Requirement: The add bar

**Reason**: The maintainer chose the list's add row as it was in 1.34.0 over the raised add bar.
**Migration**: The list's quick add is the plain row at the top of the list, sticky under the page header, as in 1.34.0 (design-system "Quick add field surface").

### Requirement: The add bar's choices in one place

**Reason**: With the plain row, its lists and cards open where they did in 1.34.0: a typed list under the field, a button's list under its button.
**Migration**: None; the 1.34.0 placement returns.

### Requirement: Where a new task went

**Reason**: The glow belonged to the add bar; the row keeps the 1.34.0 note.
**Migration**: A task that lands out of sight shows "Added to the bottom of …" with Show, or "Added to {place}" with Open, as before.
