# Tasks

## 1. Guide

- [x] 1.1 Write `docs/design-patterns.md` and `docs/design-decisions.md`, and a "Proposing a design" section in `docs/design-system.md`. Verify: `make docs-check`.
- [x] 1.2 Add `web/src/guide/` with one MDX page per guide (Design system, Interface guide, Patterns, Decisions, Proposing a design) rendering the Markdown without its front matter; include `*.mdx` in the workbench's stories and list Guide and Proposals after the Introduction. Verify: `npm run build-storybook` in `web/`, and `storybook-static/index.json` lists the five Guide pages.
- [x] 1.3 Add `web/src/guide/Patterns.stories.tsx` (tag `no-visual`) with the live examples, shown on the Patterns page. Verify: the accessibility gate passes on `ONLY=guide-pattern-examples`.

## 2. Proposals

- [x] 2.1 Add `web/src/proposals/` with the template proposal `Proposals/Example` (the Features page as rows or tiles) and `proposals.test.ts`, which fails on a proposal without `no-visual` or outside the `Proposals/` title. Verify: `npx vitest run src/proposals`.
- [x] 2.2 Add `scripts/ui-check/proposal-shots.mjs` and `make proposal-shots NAME=<change>`. Verify: `make proposal-shots NAME=example` writes 8 PNGs under `shots/proposals/example/`.

## 3. Published workbench

- [x] 3.1 Add `.github/workflows/storybook-pages.yml`: build on push to `main` (paths `web/**`, `docs/design-*.md`, `docs/interface-guide.md`) and on demand, deploy with `actions/deploy-pages`. Verify: the workflow parses (`actionlint` in `make check`, or the Actions tab); the deploy runs once Pages is set to GitHub Actions.

## 4. Rules

- [x] 4.1 Point `AGENTS.md`, the `ui` skill, the `ui-reviewer` agent and `openspec/config.yaml` (design rule) at the Guide and the proposal step. Verify: `make check`.
- [x] 4.2 Changelog fragment `changelog.d/Added/design-guide.md`. Verify: `make repo-check`.
