# Design

## D1. A task, not a notification of its own

The task is named after the day ("Marta Ferri's birthday"), due on its next time, repeats `every year`, and has one relative reminder. So it reaches every device and channel a reminder reaches, works offline and under end-to-end encryption, where the server could not read a birthday, and can be snoozed, moved, assigned a list and done. A notice made by the server would do none of these, and a switch for everybody would announce 200 birthdays: a reminder is chosen for a person, as one wants it for a few.

A `person_link` with the role `day` says which task it is, its `name` the label of the day, empty for the birthday. Clients ignore a role they do not know, so an older app shows the task as any other. It is in none of the three groups on the page.

## D2. Screen

The alarm clock on the right of each date opens a menu with the choices, and shows the one made. No setting, no screen.

The task goes where the newest of the others is, so that whoever keeps birthdays in a list moves the first one there; the first goes to the Inbox. A reminder whose moment has already passed this year is stored as dismissed: it waits for next year instead of ringing at once. A birthday on 29 February is the 28th in other years.

## D3. Following the person

Saving a changed date moves the task, and a changed name goes into a title nobody edited. Taking the date away, archiving or deleting the person, or noting that they died, moves the task to the Trash in the same step of Undo. When two people are merged, the links go along. Only the app does this: a date changed through the API leaves the task until the reminder is set again.

## D4. Outside the app

`GET`, `PUT` and `DELETE /api/v1/people/{id}/reminders`, `ot people remind`, and `remind` on `update_person`, which sets a reminder and never takes one off, as an assistant trashes only its own tasks. The server reads the dates, so an encrypted account answers 409 and sets them in the app.
