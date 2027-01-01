## RENAMED Requirements

- FROM: `### Requirement: The add bar at the bottom`
- TO: `### Requirement: The add bar`

- FROM: `### Requirement: Suggestions over the add bar`
- TO: `### Requirement: Suggestions under the add bar`

## MODIFIED Requirements

### Requirement: The add bar

From 768 px, on a page that lists tasks and offers quick add, the quick add SHALL be a bar at the top of the list, under the page header, sticky under it while the list scrolls, as the list's add field was before the bar, on a raised surface of its own, which takes the colour of the project the line names (its edge, a faint wash and the focus edge) unless that colour reads as grey or high contrast is on. The bar SHALL stay in place while the page header grows smaller on scroll. The chips the line understood SHALL show inside the bar, on a row over the field, and the bar SHALL NOT repeat the title as a line of its own, since the field shows it. The bar SHALL keep everything quick add does today: parsing, chips, dictation, paste to tasks, its draft and its shortcuts (`q` focuses it). Below 768 px the add sheet of the phone SHALL be unchanged. The bar is device interface state: it writes no op and behaves the same offline.

#### Scenario: Adding at the end of a long list

- **WHEN** a person scrolls Today on a computer to its last row
- **THEN** the bar stays under the page header, and the rows scroll under it without showing through

#### Scenario: The chips over the field

- **WHEN** a person types "Call the plumber tomorrow 15:00 #Work" in the bar
- **THEN** the date and project chips show inside the bar over the field, and no line repeats "Call the plumber"

#### Scenario: Selecting tasks

- **WHEN** the person selects two tasks
- **THEN** the selection bar shows at the bottom of the window and the add bar stays at the top of the list

#### Scenario: The phone is unchanged

- **WHEN** the same page is open below 768 px
- **THEN** the add sheet behaves as before

#### Scenario: The bar takes the project's colour

- **WHEN** a person types a line that names a project with a green colour in the add bar
- **THEN** the bar's edge and wash turn green while the chip is there, and turn back when it goes; a grey project leaves the bar as it was

### Requirement: The add bar's choices in one place

Every choice the add bar opens SHALL appear just under the bar, at its left edge: the lists the typed `#`, `@`, `&` and `p` open, the lists of the project, label and priority buttons, and the date and reminder cards. They SHALL never cover the field, open above the bar, flip to the other side while they resize, leave the window or make the page scroll, and the bar SHALL not move while one is open; a card taller than the room under the bar SHALL scroll inside itself. The lists SHALL keep their keys: the arrows move, Tab and Enter take the highlighted entry, and Escape closes the list and keeps the text.

#### Scenario: Typing a project

- **WHEN** the person types `#Wo` in the bar
- **THEN** the matching projects show just under the bar at its left edge, and Tab takes the first

#### Scenario: The date card near the bottom of the window

- **WHEN** the person opens the date card from the bar in a short window
- **THEN** it opens under the bar, at the same place as the lists, scrolls inside itself where the window ends, and stays there while it changes size

### Requirement: Where a new task went

After the add bar creates a task, the page SHALL show where it went. When the new task's row is on the page, the page SHALL bring it into sight if needed and the row SHALL glow briefly, instead of the "Added to the bottom of …" toast. When it is not, the toast that says where it went ("Added to {place}" with Open) SHALL show. With reduced motion the glow SHALL appear and leave without motion.

#### Scenario: Added to the list in view

- **WHEN** the person adds "Call the bank" on Today without a date
- **THEN** its row appears in Today and glows briefly

#### Scenario: Added somewhere else

- **WHEN** the person adds "Send the invoice #Work friday" on Today
- **THEN** the toast that says where it went shows, with Open

### Requirement: Suggestions under the add bar

While a person types in the add bar, it SHALL offer at most three suggestions just under the bar, after a short pause in typing, each one a pill that a click or Tab applies and that is never applied on its own: a project and a label, when the line names none and the open tasks of this device whose titles share words with it point at one (a label only when two words or two tasks point at it); a day, when the line names none and most of the similar open tasks with a date fall on the same weekday (today's word when it is today); and, when the line has the words for it in the language of the app, "with {person}" to link the person and "waiting for {person}" to wait on them, both as chips that write nothing until the task is added. The words for "with" and "waiting for" SHALL be known in every language the quick add parser reads, and the app's language picks them; in another language the bar offers neither. Waiting on someone outside People SHALL need a capitalised name. A suggestion SHALL leave the text as typed. Suggestions SHALL be announced politely and SHALL be computed on the device: no request leaves it.

#### Scenario: A project from similar tasks

- **WHEN** the person types "Book the workshop" and two open tasks of Work share those words
- **THEN** a "Work" pill shows under the bar, and Tab sets the project

#### Scenario: Waiting for someone in Italian

- **WHEN** the app is in Italian and the person types "Preventivo, aspetto Marco"
- **THEN** a pill offers "In attesa di Marco Bianchi", and once taken the task is added waiting on Marco

#### Scenario: Nothing to suggest

- **WHEN** the line shares no words with any open task and names no day word or person
- **THEN** no pill shows
