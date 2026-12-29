# Importing contacts again updates who is already here

## Why

People are imported from an address book once. When a number, a surname or an address changes there, People keeps the old one: importing the same contacts again only marks who is already here, and somebody whose number or name changed is not even recognised, so they come in twice. A reader asked for it and the maintainer chose it on 2026-12-29.

## What Changes

- Importing contacts, from a vCard file or an address book, shows for everyone already in People what is different: a new or changed number, email, address or link, a new name, a birthday, a job. The user chooses which of these to take over; nothing is chosen at the start.
- The same person is recognised by name with a number or email in common, by name alone when nobody else has it, and by a number or email in common when the names fit.
- What the user added in People stays: a contact never removes anything, and a note already written is not touched.
- `ot people contacts` says what changed, and `--update` takes it over.

## Impact

- Specs: `people`. No new field, route or permission: an update is the edit a person's form makes, in one step of undo.
- Out of scope: updating by itself on a schedule, photos, and the JSON of OpenTodo People or Monica, which moves a book once.
- ROADMAP.md: People.
