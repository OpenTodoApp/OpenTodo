# Proposal

## Why

People keeps who is in which circle and how long it has been, as lists. The standalone OpenTodo People also shows everyone at a glance around you, who lives where, who is who to whom, and facts of the owner's own. The maintainer asked for these in OpenTodo, as beautiful as they are there.

## What Changes

- **Orbit**: everyone with a rhythm around you in one picture, the ring by how often, the distance by how long it has been, with the same people as a list beside it.
- **Places**: a person has the town they live in and, if wanted, their time zone. People can be shown by place, with the time it is there.
- **Ties**: what one saved person is to another, such as sister or colleague, on both their pages. Orbit joins two who are tied.
- **Details**: lines of the user's own on a person, such as "Shoe size: 42". The names used before are offered again.
- **API, terminal and AI apps** read and write the same fields and ties.

Everything is personal, works offline and is encrypted under end-to-end encryption. No environment variable, no outbound request, no dependency. Not **BREAKING**.

## Out of scope

- A map. It would tell whoever draws it where the user's friends live.
- Kinds for a detail (number, date, choice) and a screen to manage their names.
- Scores, counts and streaks.

ROADMAP: a `people-orbit` row beside `people-in-touch`.

## Capabilities

### Modified Capabilities

- `people`: Orbit, places, ties, details, their API and tools.
