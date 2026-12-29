# Proposal

## Why

A user asked (2026-12-29, via the maintainer) for a reminder that says "ask how the move went" instead of only how long it has been since they heard from someone. People already keeps this: tasks under **To talk about** on a person's page. Today's **In touch** names who it is time to hear from, but not what to talk about, so the user has to open the person to find it.

## What Changes

- **Today says what to talk about.** A person Today says it is time to hear from shows the first open task under **To talk about** in place of how long it has been, with a speech icon and "+N" when there are more. The time stays in the pill's tooltip. With nothing to talk about, the pill is as before.
- Ticking the task, on the person's page or anywhere else, brings up the next one; the pill's check still says you were in touch today.

Chosen by the maintainer from three drawings (A · Topic instead of the time; B · two lines; C · a topic with its own circle).

Not **BREAKING**: no op field, entity, setting, route or dependency.

Out of scope: bringing someone into Today because of a topic before their rhythm is over, the terminal's and AI apps' Today summary, the native screens (Today's In touch is web on every platform).

## Capabilities

### Modified Capabilities

- `people`: "People in Today" gains what to talk about.

## Impact

- Web: `web/src/app/people/TodayPeople.tsx`, its test in `people.test.tsx`.
- Docs: `docs/people.md`. Changelog fragment `changelog.d/Added/today-talk-topic.md`.
