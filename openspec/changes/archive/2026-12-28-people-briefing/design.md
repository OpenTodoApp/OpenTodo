# Design

## D1. One briefing, in the event

`EventPeople` already lists who is in an event with their open tasks. It gains the rest, so a calendar's popover and Today show one thing. Everything comes from rows the device has: it works offline and under end-to-end encryption. Each part is left out when empty; somebody with only a name looks as before.

- Of the dates, only the next one within 30 days, with the gift ideas under it, as those are of no use on other days.
- At most four lines to remember, three tasks and two notes; the name opens the page with all of it.

## D2. Today

Drawn three ways (`Proposals/people-briefing`): **A** a pill above the tasks that opens the briefing, **B** only in the event's details, **C** the next meeting open at the top of Today. A was chosen, as the people of Today are pills already (`people-in-touch`): it reminds without moving the tasks down. The coordinator of the project picked it on the maintainer's behalf; it can be changed.

At most three timed meetings that have not ended. An all-day event is a day, not a meeting ("Marta away"). With Today's agenda on, the same meetings would stand there twice, so the agenda's rows get the faces instead. An event hidden from Today stays hidden. No request is added: Today already refreshes the cache once a device knows a calendar.

## D3. After it

The user, never the app, says they were in touch: the calendar cannot know whether the lunch took place. So the button comes when the meeting has begun. Take notes names the note after the meeting and links each person, so the next briefing holds it.

## D4. Outside the app

`ot people meetings [--on day]` puts the same together on the machine, from the routes `ot people show` uses. An AI app has every part from two tools that exist; the description of `list_calendar_events` says where.
