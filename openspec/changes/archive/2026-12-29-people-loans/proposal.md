# Lent and borrowed

## Why

A book lent to a friend and twenty euros owed to another are forgotten because nothing keeps them. Monica has loans; here only a "waiting on" task could hold one, and none could say what the user owes. The maintainer asked for it on 2026-12-29.

## What Changes

- A person has two more groups, **Lent** and **Borrowed**. ⋯, **Lent or borrowed…** asks what it is, which way it went and when it should be back.
- Each is a task, so it has a date and a reminder, shows in Today on its day and before a meeting with them, and completing it says it is back.
- The same two groups in the API, `ot people link` and for AI apps.

## Impact

- Specs: `people`. Two more values of `person_link.role`; a client from before ignores and keeps them.
- Out of scope: sums over several loans, interest, currencies. An amount is part of the words.
- ROADMAP.md: People.
