# notes-resurface Specification

## Purpose
Resurface: a few older standalone notes come back each day, one at a time, to keep, make a task of or shelve; the personal record of when each comes back, the screen, the Notes per day setting and the weekly review's Notes step.

## Requirements

### Requirement: Resurface queue
Resurface SHALL bring back the person's standalone notes over time. A note SHALL be due when the person's resurface record for it names today or an earlier day, or, with no record, when it last changed before today. Shelved notes, templates, daily notes and deleted notes SHALL stay out. Notes without a record that changed yesterday SHALL come first, then the rest by due day, oldest first. Each day SHALL offer at most the person's "Notes per day" (5 by default), less the notes already decided that day. The record SHALL be personal: it SHALL sync to the person's own devices only, also for a note in a shared project, and SHALL work offline.

#### Scenario: Yesterday's notes first
- **WHEN** the person wrote "Kitchen ideas" yesterday and has an older note due today, with 5 notes per day
- **THEN** Resurface offers "Kitchen ideas" first, then the older note

#### Scenario: The day's few
- **WHEN** nine notes are due, 5 per day, and the person has decided on two today
- **THEN** Resurface offers three more and then says "Done for today"

#### Scenario: Shelved notes stay out
- **WHEN** a due note is shelved
- **THEN** Resurface does not offer it

### Requirement: Resurface decisions
For the note shown, Resurface SHALL offer Keep, Make task, Shelve and Delete. Keep SHALL bring the note back after 3 days the first time, then after 7, 30 and 90 days, and 90 days from then on. Make task SHALL make a task from the note as the note's Make task does, keep the note and bring it back as Keep does. Shelve SHALL shelve the note. Delete, also on the Delete and Backspace keys, SHALL move the note to the Trash as the note's own Delete does. Each decision SHALL be one Undo entry that also puts the note back in today's queue, and the next note SHALL follow.

#### Scenario: Keep
- **WHEN** the person keeps a note for the first time
- **THEN** the next note shows, the notice reads "Back in 3 days" with Undo, and the note is due again in three days

#### Scenario: Undo a shelve
- **WHEN** the person shelves a note in Resurface and presses Undo
- **THEN** the note is on the page again and Resurface offers it again today

#### Scenario: Delete
- **WHEN** the person presses Delete on a note in Resurface
- **THEN** the next note shows, the notice reads "Moved to Trash" with Undo, and the note is in the Trash

### Requirement: Resurface screen
Resurface SHALL show one note at a time at reading width: its age, project and labels above the rendered note, and a counter "{n} of {total}" in the header. Activating the note SHALL open it for editing. The decisions SHALL be buttons with keys: → Keep, t Make task, e Shelve, Enter opens the note. On a phone the buttons SHALL sit in a bar at the bottom, at least 48 px tall, and a swipe right SHALL keep and a swipe left shelve. With nothing left it SHALL say "Done for today" with Back to notes. Resurface SHALL open from a Resurface row in the Notes space of the sidebar, which shows a dot while notes are waiting today, from the palette, and with g b.

#### Scenario: Open from the sidebar
- **WHEN** three notes are waiting and the person selects Resurface in the Notes space
- **THEN** the first note shows with "1 of 3" and the row's dot goes once all three are decided

#### Scenario: Swipe on a phone
- **WHEN** the person swipes a note to the right past the commit distance
- **THEN** the note is kept and the next one shows

### Requirement: Notes per day setting
Settings → General → Notes SHALL offer "Notes per day": Off, 3, 5, 10 or 20, 5 by default, synced across the person's devices. Off SHALL hide the sidebar row's dot, the weekly review's Notes step SHALL read as done, and Resurface SHALL say that it is off with a link to the setting.

#### Scenario: Turned off
- **WHEN** the person sets Notes per day to Off
- **THEN** the sidebar's Resurface row shows no dot and the weekly review's Notes step reads as done
