## Why

The roadmap listed changes as "planned", but OpenTodo grows from requests and feedback and has no feature plan months ahead. The list read as a promise, and every pull request that ticked a task had to regenerate it. The public board of requests already shows what is being worked on (owner decision 2027-01-01).

## What changes

- `ROADMAP.md` becomes a short page that says there is no long-term feature roadmap and links the board, the open changes, the changelog and `PLAN.md`. Its address stays.
- The docs page `docs/roadmap.md` becomes "What comes next", written by hand, at the same address; its generator and tests are removed.
- New ideas start in GitHub Discussions (Ideas), for the four apps together, where people vote; one the maintainer picks becomes an issue on the board. Requests already open as issues stay where they are. The README, `PLAN.md`, `CONTRIBUTING.md`, the feedback guide and the `suggest-feature` skill say so.
- Contributor docs, `AGENTS.md`, the OpenSpec rules and the `suggest-feature` skill no longer name `ROADMAP.md`.

## Scope

Text and the docs build only: no app behaviour, data or sync change. Out of scope: the board itself, the OpenSpec changes, and the issue and discussion forms (`.github/`, their own pull request).

## Capabilities

- Modified: `documentation`.
