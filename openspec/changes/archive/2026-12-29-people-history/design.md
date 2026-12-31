# Design

## D1. One row a day in touch

`person_touch` is a personal entity like `person_tie`: `person_id`, `on` (a day), `how` (`met`, `call`, `message` or empty), `what` (one line of up to 280 characters), `created_at` and `deleted_at`. `how` and `what` are content and are encrypted; the day is not, as `heard_on` is not.

`heard_on` stays the last day in touch, because rhythms, circles, Orbit and older apps read it. Every write of a line sets it to the newest day. A `heard_on` without a row, as an older app, an import or the API leaves it, is shown as a line without words and gets a row when a newer day takes its place, so nothing has to be migrated. The web app and Go hold the same cases (`persons.vectors.json`).

**In touch today** without words is one row a day with an id made from the person and the day, so two devices that say it offline make one line.

## D2. Under the tasks

Three places were drawn: beside the tasks with the details, under the tasks in the wide column, and in one column with the notes. This change builds the second: a line of text needs the width, and what is open with somebody still comes first. The place was picked by an agent of the project, not by the maintainer, who can still choose another. On a phone it is a part of its own between Open and Details. The first five lines show, the others on demand.

A line is written in a small form: how, what about, the day. Only the day is needed. The last day in touch is no longer a field of the person's form, as it would be a second place to change the same thing.

## D3. After a meeting

The device works it out from what it has: an event with a time, over today or yesterday, with somebody kept who has not died and is not archived, up to three at once. Today asks once for each event, not for each person. A yes writes one line for everybody in it, in person, with the event's title; choosing its name opens the form first, to change the words or leave somebody out. A no writes the same rows deleted. The id of such a row is made from the person and the event, so an answer on one device is the answer on all, and nothing is asked twice. Nothing is written without an answer.

## D4. Outside the app

`GET` and `POST /api/v1/people/{id}/history`, `PATCH` and `DELETE .../history/{line}`, for a session or a full token as every route on people. Saying the same twice makes one line. An encrypted account's server takes the day alone and refuses `how` and `what`, which it would hold readable.

`get_person` gives the 20 newest days as untrusted text, and `note_in_touch` adds one, under the rules of the other people tools. There is no tool that changes or deletes a line: `undo_write` takes back what the app itself wrote.
