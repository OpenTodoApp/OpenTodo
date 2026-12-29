# Design

## Context

Measured on 2026-12-03 (three read-only audits of `scripts/`, the docs and `web/src`):

| Area | Today |
| --- | --- |
| Seeds with realistic data | 5, plus 8 one-off setups in `scripts/e2e-*.mjs` |
| Server start-and-wait copies | 13 (JS and shell), `freePort` 8, Playwright loaders 27 |
| Screenshot scripts | 3 with copied `HIDE`, `context`, `settle`, `openTask`; 2 demo-sandbox logins |
| Viewport lists | 8 (tour 360/768/1280, layout 360/390/768, ui-check 375/1280, shots 1280×800 + 390×844, docs 1200×760 + 390×780, site 1440×900, perf 1280×800 + 412×915) |
| Playwright 1.56.1 pins | Makefile, five workflows, their `npm i -g` lines |
| Phone UI under the design lint | no: ESLint design rules and `lint.test.ts` skip `web/src/phone` |
| Docs stating UI rules | 6; touch target 44 px (`design-system.md`, `CONTRIBUTING.md`, spec) vs 48 px (`interface-guide.md` "On a phone") |
| Agent UI loop | none |

The best seed is `scripts/ux-audit/seed.mjs`: two people, nested projects, sections, labels, tasks in every state, comments, attachments, views, a dashboard, a routine, a habit, a note and the scripted assistant, written through the REST API. `scripts/ux-audit/layout-screens.mjs` already names every screen and overlay with a ready condition.

## Goals / Non-Goals

Goals: one command to see the app as a user would; one way to photograph it; one harness, one seed, one viewport table and one Playwright pin behind every browser script; one rulebook for desktop and phone; an agent loop that looks before and after and is reviewed by someone who did not write the change.

Non-goals: changing any screen; replacing Storybook, the layout check or the audit tour; visual baselines outside CI (they need the pinned Docker image).

## Decisions

### D1. The preview reuses the audit seed and the layout check's screen list

`make preview` seeds through `scripts/ux-audit/seed.mjs` and `make shots` opens screens through `layout-screens.mjs`, so what a person or agent looks at is exactly what the layout check and the audit measure, and a new screen added for the check can be photographed with no extra work. The preview keeps the scripted assistant running, so the assistant screens show answers. Port 8090 avoids `make run`'s 8080 and the checks' 18080/18081.

### D2. The preview serves the build, not the source

It runs `bin/opentodo`, so after an edit the agent rebuilds and restarts. Hot reload (`make dev`) would be faster but has no seed and a different origin for the API; a later task can point `make dev` at a seeded data directory (`PREVIEW_DATA`) once the harness exists.

### D3. One harness module (planned)

`scripts/lib/harness.mjs` exports `loadPlaywright`, `freePort`, `startServer({ demo, env, dataDir })` (temp dir, spawn, wait, cleanup), `newContext({ width, theme, lang, touch })`, `HIDE_CSS`, `settle` and one `VIEWPORTS` table (phone 390×844, small phone 360×740, tablet 768×1024, desktop 1280×800, wide 1440×900). Every script in the inventory moves to it; the Makefile and `e2e.sh` shell loops go. `scripts/ux-audit/playwright.mjs` from this change becomes part of it.

### D4. One seed (planned)

`internal/demo/seed.go` is the demo the public sandbox needs, in Go. The audit seed is the richer one. One JSON fixture describes the account; the Go demo and the JS seed both read it, and the inline seed of `screenshots.mjs` and the e2e one-off setups are deleted where the fixture covers them (a flow that needs a special state keeps a small setup on top of the fixture).

### D5. One shot script (planned)

`screens.mjs`, `docs-screenshots.mjs` and `screenshots.mjs` become sets of `scripts/shot.mjs` (`--set pr|docs|site|store`), each a list of screen names, widths and output names, over the preview. `make screens` and `make docs-screenshots` stay as aliases.

### D6. One rulebook (planned)

`docs/interface-guide.md` is the rulebook for both form factors; its "On a phone" section is rewritten around `web/src/phone`. `CONTRIBUTING.md` "Code style" and `packages.md` "Design" link to it instead of restating. The budget is stated only in `budget.json`; `openspec/config.yaml` and the guide name the file. Touch targets: 44 px, as the spec and the audit measure.

### D7. The phone UI under the gates (planned)

Extend the ESLint design rules and the token lint to `web/src/phone`, with a not-yet list that only shrinks; replace the phone's own checkbox, header and progress ring with `ListRow`/`Checkbox`, `PageHeader` and `ProgressRing`.

### D8. An independent reviewer

The `ui-reviewer` agent gets screenshots and the intent, not the diff or the author's reasoning, so it judges what a person sees. It has no write tools.

## Data model, size

None. No dependency, no change to the image or memory.

## Interface budget

No screen changes.

## Risks / Trade-offs

- The preview is only as realistic as the seed: it has one locale and no very large account. `make perf`'s generated account stays the tool for scale.
- The harness refactor touches every browser script at once; it lands script by script, each verified by its own Make target, so a failure is local.
