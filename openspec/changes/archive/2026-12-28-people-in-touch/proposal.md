# Proposal

## Why

People says what is open with someone, and nothing about the days that matter to them or how long it has been. The standalone OpenTodo People keeps birthdays, gift ideas and circles with a rhythm, and the maintainer asked for them in OpenTodo. The useful moment is the morning, so what is due stands in Today.

The maintainer decided on 28 December 2026 that the diary and photos do not come (#3811 is closed). A rhythm therefore needs one stored date per person, and no page of its own.

## What Changes

- **Dates and gift ideas** on a person: a birthday, other days of the year with a name, and a text for gift ideas. Contacts bring their birthday.
- **Circles**: groups such as Family or Close friends, each with a colour and, if wanted, how often to hear from the people in it. People can be shown by circle.
- **In touch**: the day you last heard from someone, set with one tap.
- **Today** shows whose day it is and up to three people it is time to hear from.
- **API, terminal and AI apps**: `/api/v1/circles` and the new fields of a person; `ot people circles`, `circle`, `uncircle`, `heard` and `due`; the people tools read and write the same.

Everything is personal, works offline and is encrypted under end-to-end encryption. No environment variable, no outbound request, no dependency. Not **BREAKING**.

## Out of scope

- A diary, photos, counts and streaks.
- Notifications. A rhythm of one person's own, beside their circles'.
- Counting a past meeting in the calendar as having heard from someone.

ROADMAP: a `people-in-touch` row beside `people`.

## Capabilities

### Modified Capabilities

- `people`: dates, gift ideas, circles with a rhythm, being in touch, Today, their API and tools.
