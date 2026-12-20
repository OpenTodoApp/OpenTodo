# Design

## Context

The workbench builds from `web/src/**/*.stories.tsx` with `@storybook/addon-docs`, which renders MDX. The guides are Markdown pages in `docs/` with front matter, read by the docs site and by agents. The UI gates read the built `index.json` and check only entries of type `story`; `no-visual` keeps a story out of the visual gate and out of the baselines.

## Decisions

### D1. The Guide renders the Markdown in `docs/`

Each Guide page is an MDX file in `web/src/guide/` that imports its page with Vite's `?raw` and renders it with addon-docs' `Markdown` block, without the front matter. The text has one source, the docs site keeps it, and an agent reads it without starting the workbench. Writing the guide in MDX was rejected: it would leave `docs/` without it, or keep two copies. Links between pages point to the docs files and are left as they are; the Guide's own pages are listed in the sidebar.

### D2. Patterns are rules with a live example, not new primitives

`docs/design-patterns.md` holds one short entry per recurring choice: the rule, why, and the primitive it uses. The Patterns page shows the Markdown and, under it, examples drawn with the real primitives in `web/src/guide/Patterns.stories.tsx` (tag `no-visual`: they compose primitives that have baselines of their own). A pattern enters the page when a change or a decision creates it, not ahead of need.

### D3. Decisions are a dated table

`docs/design-decisions.md` is one table, newest first: date, decision, where it came from. A thread reads it before proposing, so a settled question is not asked again; a decision is changed only by a new row that says what it replaces.

### D4. Proposals live beside the code, without baselines

A proposal is `web/src/proposals/<change>.stories.tsx`, titled `Proposals/<change>/…`, one story per alternative. Its meta carries `tags: ['no-visual']`, so the visual gate skips it and no baseline is written; the accessibility gate still checks it, so a proposal cannot pass with a control that has no name. A unit test (`web/src/proposals/proposals.test.ts`) fails on a proposal without the tag or outside the title prefix. Once the change is approved and built, the chosen story's screen gets its regular story and baseline, and the proposal file is deleted when the change is archived. `Proposals/Example` stays as the template.

Shots for the maintainer come from `make proposal-shots NAME=<change>` (`scripts/ui-check/proposal-shots.mjs`): it builds the workbench, serves it with the gates' own server and writes `shots/proposals/<change>/<story>-<width>-<theme>.png` for 1280 and 390 px, light and dark. It runs in a cloud container, where the app itself is heavier to start.

### D5. GitHub Pages from `main`

`.github/workflows/storybook-pages.yml` builds the workbench on every push to `main` that touches `web/` or the guide pages, and deploys it with `actions/deploy-pages`. The repository is public, and so is the workbench: it holds fixture data only. Pages must be set to "GitHub Actions" in the repository settings once; until then the deploy job fails and nothing else does.

## Interface budget

No screen of the app changes, so the budget is untouched. Proposals are checked against it by the `ui` skill before they are shown.

## Data model

None.

## Size

Nothing reaches `internal/web/dist`; `web/src/ui/workbench.test.ts` still guards it. No new dependency.
