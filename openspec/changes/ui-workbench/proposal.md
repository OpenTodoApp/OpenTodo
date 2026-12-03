# Proposal

## Why

The interface programme of October (`ux-overhaul`, archived with its audit as `openspec/changes/archive/2026-10-16-ux-overhaul/audit.md`) is done: in `web/src/app` the October drift counts (`text-xs`, raw radii and shadows, `btn-*`, `.input`, `window.confirm`, native `title`) are all zero, the primitives have a barrel, and 181 story files cover every core desktop screen. What now limits the quality of the interface is the loop around it, not the code:

- **Nobody, human or agent, can easily see the app.** `make run` and `make dev` start empty. Realistic data exists in five seeds (`scripts/ux-audit/seed.mjs`, the inline seed of `scripts/screenshots.mjs`, `internal/demo/seed.go`, `cmd/perfseed`, `scripts/perf/notes-seed.mjs`) plus eight one-off setups in the e2e scripts, and only the audit tour can run the best one.
- **The tooling is copied, not shared.** 13 "temp dir, spawn, wait for `/healthz`" copies, 8 `freePort` copies, 27 Playwright loaders, three screenshot scripts (`screens.mjs`, `docs-screenshots.mjs`, `screenshots.mjs`) with near-identical helpers, 8 different viewport lists, and Playwright 1.56.1 pinned in at least four places.
- **The rules are spread over six documents that disagree** (44 px or 48 px touch targets; the budget written in `openspec/config.yaml`, `docs/interface-guide.md` and `web/src/app/budget.json`; design rules repeated in `CONTRIBUTING.md`, `packages.md`, `design-system.md`, `interface-guide.md`), and the quality bar was only in `CLAUDE.md`.
- **The phone UI (`web/src/phone`) is outside the gates and the guide.** The ESLint design rules and the token lint skip it; it hand-draws its checkbox, header and progress ring (19 raw `<button>` against 3 `<Button>`); `interface-guide.md` "On a phone" describes the previous responsive shell; the live `phone-ui` spec has 8 requirements while four `phone-ui-*` changes sit open with one or two tasks left.
- **Agents have no UI loop.** No skill tells an agent how to run the app, look at a screen or judge it; there is no independent reviewer.

## What Changes

Done in this change's first pull request:
- `make preview`: the built server on `127.0.0.1:8090`, seeded with the audit account, running until stopped; `make shots` photographs any screen and overlay of it at any width and theme (`scripts/preview.mjs`, `scripts/shot.mjs`, one shared Playwright loader, now part of `scripts/lib/harness.mjs`).
- The `ui` skill and the `ui-reviewer` agent in `.claude/`; the quality bar moved into `AGENTS.md` so every agent reads it; `AGENTS.md` and `docs/contributing/tests-and-checks.md` point at the loop.
- Root cleanup: `UX-AUDIT.md` and `UX-EXPLORATION.md` moved into the `ux-overhaul` archive; the committed `layout-report-a/b/c` removed and ignored.

Planned in `tasks.md` (groups 2 to 6): one harness module and one seed for every browser script, one shot script for pull requests, docs, store and website, one Playwright pin, one UI rulebook covering desktop and phone, the phone UI under the same lint and primitives, and the open `phone-ui-*` changes archived.

Out of scope: any visible change to the app itself; the website repository's own screenshots beyond reading from the merged shot script; replacing Storybook or Playwright.

Advances ROADMAP.md: the Design refresh (keeping the design system enforced as the app grows).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `design-system`: a preview with realistic data and a screen photographer, shared by people, agents and the screen checks; the phone screens under the token lint.

## Impact

- New: `scripts/preview.mjs`, `scripts/shot.mjs`, `scripts/lib/harness.mjs`, `.playwright-version`, `.claude/skills/ui/SKILL.md`, `.claude/agents/ui-reviewer.md`; Make targets `preview` and `shots`.
- No change to the server, the web app, the op log or the container image. No new dependency, no environment variable.
