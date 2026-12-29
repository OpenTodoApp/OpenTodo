# Design

## D1. Two fields

`archived` is a boolean: when it happened is in the history, and nothing shows it. `died_on` is a text: empty while they live, else `YYYY-MM-DD`, `YYYY`, or `yes` when the day is not known. It is content, so an encrypted account's server cannot read it. An older app ignores both.

## D2. Away

`isAway` (`web/src/lib/touch.ts`) and `Away` (`internal/persons/touch.go`) say that a person is archived or has died. The rhythm of somebody away is 0, so they are in neither Today, Orbit nor who is due, and `comingDates` gives none of their days. Whoever has died stays in the list, their circles and places: they are still somebody's mother. Whoever is archived is only under **Archived**, in a search and wherever they are already named: a tie, a task, a note, a meeting.

Merging keeps the day somebody died and archives the one kept only when both were.

## D3. Screen

No new screen. The folded **Archived** at the end of the list is the pattern of archived sections. On the person's page the line under the name says when they died, or **Archived** with **Unarchive**, and the In touch section, which has nothing to ask, is gone. With somebody who has died and nothing open, the page is what is kept about them, without empty groups to fill; the form then asks for neither gift ideas nor the last time in touch. **Died** is a line under Dates in the form, offered only when editing.
