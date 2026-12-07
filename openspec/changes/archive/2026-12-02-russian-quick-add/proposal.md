# Proposal

## Why

OpenTodo has a Russian interface, but quick add has no Russian vocabulary. A
line such as `Купить молоко завтра` keeps `завтра` in the title and gives the
task no due date. A person using Russian must mix English date words into
Russian task titles.

## What Changes

- Bundle Russian date and time words, weekdays, months, recurrence, reminders,
  deadlines, day parts and time sectors in the existing quick-add grammar.
- Read Russian reminder offsets with the existing grammar, such as
  `напомнить 30 минут заранее`.
- Make Russian available in the per-device quick-add language setting and use
  it automatically when Russian is the interface or browser language.
- Export the same vocabulary to the Go parser so the app, parse route and
  `ot add --natural --lang ru` agree, and export its date subset to importers.
- Pin the Russian phrases with shared TypeScript and Go vectors.
- **Not BREAKING.** There is no data, API or op-schema change.

## Out of scope

- Changes to the existing Russian interface catalog.
- Russian output from the English-only `ot` CLI.
- New grammar concepts unrelated to Russian quick add.
- Custom user-defined date aliases from issue #2252.

## Roadmap

This is a follow-up to ROADMAP-1.0 milestone 0.21 "Horizons and home", item
`more-languages`. It does not add a new roadmap row.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `natural-language-capture`: the multi-language vocabulary adds Russian.

## Impact

- **Data model, sync and E2EE:** none. Quick add still stores resolved dates and
  canonical English recurrence rules through the existing operations.
- **API and CLI:** no surface change. Existing language parameters begin to
  accept `ru` because they read the bundled vocabulary list.
- **Offline:** the vocabulary is bundled in both clients and parsers, with no
  network call.
- **Dependencies:** none.
- **Size:** one vocabulary object is added to the existing quick-add chunks and
  generated Go JSON. The first-load and binary deltas will be measured before
  the change is ready.
