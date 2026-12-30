# Proposal

## Why

Split from the interface workbench (Factory OT-1312, decision OT-1543 → OT-1552). Today `make preview` and the screen checks use one sample account (`scripts/ux-audit/seed.mjs`: Ada and Bob), while the public demo, the docs pictures and the website use another (`internal/demo`), and four scripts take screenshots (`scripts/shot.mjs`, `scripts/screens.mjs`, `scripts/docs-screenshots.mjs`, `scripts/screenshots.mjs`). A picture in a pull request, in the docs and on the website shows different projects and tasks, and a contributor has to learn four commands.

## What Changes

- **One sample account.** One file defines the account; the preview seed and the Go demo both read it, so the preview, the public demo and every set of pictures show the same projects and tasks.
- **One screenshot command.** One script with sets (pull request, docs, site, stores) replaces the other screenshot scripts.
- **Rules said once.** CONTRIBUTING, `docs/contributing/packages.md` and `openspec/config.yaml` link to the interface guide and `web/src/app/budget.json` instead of restating the budget's numbers.

Which of the two accounts becomes the one changes what the public demo and every docs picture show, so it is chosen by the maintainer from pictures of both before tasks 1.1 to 1.3 are built.

Not **BREAKING**: no op field, route, setting, environment variable or dependency.

Out of scope: the 10,000-task performance account (`internal/perfseed`) and the Storybook fixtures, which stay as they are. The "when line" idea of the workbench is dropped, not recorded: ROADMAP.md stays unchanged.

Roadmap: none.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `design-system`: a new requirement "One sample account for every picture".

## Impact

Contributor tooling only: `scripts/`, `internal/demo` (its data, not its routes), `Makefile`, contributor docs. Nothing changes for people who run or use OpenTodo, except what the public demo shows once 1.1 lands.
