# Proposal

## Why

The standalone OpenTodo People stops, and whoever kept people there has to bring them here. A vCard file carries names and phone numbers and leaves the rest behind: circles, ties, dates, gift ideas, what is open with whom.

## What Changes

- **Import contacts** also reads the file that OpenTodo People writes under **Your data → Everything** (JSON). It brings people with their circles, ties, dates, gift ideas, places, own details, the day last in touch, and what is open with them as tasks. One Undo takes it all back, and importing the same file again adds only who is missing.
- **Ties know more words**: spouse, former partner, grandparent and grandchild, aunt or uncle and niece or nephew, cousin, housemate, mentor and mentee, as People had them, in the app, the API, the terminal and AI apps.

The file is read on the device. No environment variable, no outbound request, no dependency. Not **BREAKING**.

## Out of scope

- The diary and photos: OpenTodo keeps neither (the maintainer's decision, 2026-12-28). They stay in the file.
- The archive with photos (`.zip`), and importing from the terminal: this is done once, by the few who used People.
- Reading from a running People server.

ROADMAP: a `people-import` row beside `people-in-notes`.

## Capabilities

### Modified Capabilities

- `people`: import from OpenTodo People; more kinds of tie.
