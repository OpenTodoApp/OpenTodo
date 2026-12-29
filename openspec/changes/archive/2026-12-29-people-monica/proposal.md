# Everything from Monica

## Why

Someone who comes from Monica could bring a vCard: names, phone numbers and birthdays. What they had put into it over the years, the notes, ties, gift ideas, reminders and who owes what, stayed behind. The maintainer asked for a full import on 2026-12-29.

## What Changes

- **Import contacts** also reads the JSON export of Monica 4 and of the newer Monica, through the same line as OpenTodo People's file: people with their ways, notes, dates, ties, tags or groups, gift ideas, pets, how often to hear from them, reminders, tasks, and money owed as **Lent** and **Borrowed**.
- Four more kinds of tie that read right from both sides: stepparent and stepchild, godparent and godchild.
- The file may be 250 MB, as Monica puts every photo in it.

## Impact

- Specs: `people`. No new field, route or dependency; the file is read on the device.
- Out of scope: the journal, activities, calls, conversations and life events (the maintainer keeps the diary out; they only say when you last met), photos and documents, and Monica's SQL export.
- ROADMAP.md: a `people-monica` row.
