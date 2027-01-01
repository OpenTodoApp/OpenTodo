## Why

The roadmap listed changes as "planned", but OpenTodo grows from requests and feedback and has no feature plan months ahead. The list read as a promise, and every pull request that ticked a task had to regenerate it. The public board of requests already shows what is being worked on (owner decision 2027-01-01).

## What changes

- `ROADMAP.md` becomes a short page that says there is no long-term feature roadmap and links the board, the open changes, the changelog and `PLAN.md`. Its address stays.
- The docs page `docs/roadmap.md` becomes "What comes next", written by hand, at the same address; its generator and tests are removed.
- Contributor docs, `AGENTS.md`, the OpenSpec rules and the `suggest-feature` skill no longer name `ROADMAP.md`.

## Scope

Text and the docs build only: no app behaviour, data or sync change. Out of scope: the board itself, the OpenSpec changes, and the link in the feature request form (`.github/`, its own pull request).

## Capabilities

- Modified: `documentation`.
