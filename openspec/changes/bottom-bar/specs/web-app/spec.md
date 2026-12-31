## ADDED Requirements

### Requirement: The add bar at the bottom

From 768 px, on a page that lists tasks and offers quick add, the quick add SHALL be a bar floating at the bottom of the list's column, centred, at most 44 rem wide, in sight while the list scrolls, on a surface of its own with a soft fade of the page behind it, and the list SHALL end with room enough that its last row can scroll above the bar. The bar SHALL keep everything quick add does today: parsing, chips, dictation, paste to tasks, its draft and its shortcuts (`q` focuses it). While tasks are selected, the selection bar SHALL take the bar's place. Toasts SHALL show above the bar, never over it. Below 768 px the add sheet of the phone SHALL be unchanged. The bar is device interface state: it writes no op and behaves the same offline.

#### Scenario: Adding at the end of a long list

- **WHEN** a person scrolls Today on a computer to its last row
- **THEN** the bar stays at the bottom of the column and the last row ends above it

#### Scenario: Selecting tasks

- **WHEN** the person selects two tasks
- **THEN** the selection bar shows where the add bar was, and the add bar comes back when the selection ends

#### Scenario: The phone is unchanged

- **WHEN** the same page is open below 768 px
- **THEN** the add sheet behaves as before

### Requirement: The add bar's choices in one place

Every choice the add bar opens SHALL appear just above the bar, at its left edge: the lists the typed `#`, `@`, `&` and `p` open, the lists of the project, label and priority buttons, and the date and reminder cards. They SHALL never open below the bar, flip to the other side while they resize, or make the page scroll, and the bar SHALL not move while one is open. In a list, nothing SHALL be highlighted until the person uses the arrow keys or the pointer; Tab SHALL take the first entry and Enter the highlighted one, and Escape SHALL close the list and keep the text.

#### Scenario: Typing a project

- **WHEN** the person types `#Wo` in the bar
- **THEN** the matching projects show just above the bar at its left edge, and Tab takes the first

#### Scenario: The date card near the bottom of the window

- **WHEN** the person opens the date card from the bar
- **THEN** it opens above the bar, at the same place as the lists, and stays there while it changes size

### Requirement: Where a new task went

After the add bar creates a task, the page SHALL show where it went. When the new task's row is on the page, the page SHALL bring it into sight if needed and the row SHALL glow briefly. When it is not, a note over the bar SHALL say where it went, "Added to {place}" with the day when it has one, and a Show control that opens that place; the note SHALL leave after a few seconds and SHALL be announced to screen readers. It SHALL take the place of the toast that says the same. With reduced motion the glow and the note SHALL appear and leave without motion.

#### Scenario: Added to the list in view

- **WHEN** the person adds "Call the bank" on Today without a date
- **THEN** its row appears in Today and glows briefly

#### Scenario: Added somewhere else

- **WHEN** the person adds "Send the invoice #Work friday" on Today
- **THEN** a note over the bar reads "Added to Work · Friday" with Show, which opens Work

### Requirement: Suggestions over the add bar

While a person types in the add bar, it SHALL offer at most three suggestions over the bar, after a short pause in typing, each one a pill that a click or Tab applies and that is never applied on its own: a project and a label, when the line names none and the open tasks of this device whose titles share words with it point at one (a label only when two words or two tasks point at it); a person, when the line names someone the person keeps or the open tasks that share its words are about one; a day, when the line names none and its words usually come with one; and, when the line has the words for it in the language of the app, "with {person}" to link the person and "waiting for {person}" to wait on them, both as chips that write nothing until the task is added. The words SHALL come from the app's language files, in every language the app has. A suggestion SHALL leave the text as typed. Suggestions SHALL be announced politely and SHALL be computed on the device: no request leaves it.

#### Scenario: A project from similar tasks

- **WHEN** the person types "Book the workshop" and two open tasks of Work share those words
- **THEN** a "Work" pill shows over the bar, and Tab sets the project

#### Scenario: Waiting for someone in Italian

- **WHEN** the app is in Italian and the person types "Preventivo, aspetto Marco"
- **THEN** a pill offers "In attesa di Marco Bianchi", and once taken the task is added waiting on Marco

#### Scenario: Nothing to suggest

- **WHEN** the line shares no words with any open task and names no day word or person
- **THEN** no pill shows
