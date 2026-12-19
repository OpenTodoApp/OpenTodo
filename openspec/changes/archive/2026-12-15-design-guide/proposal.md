# Proposal

## Why

The workbench (Storybook) already holds the tokens, every shared primitive and the core screens, with accessibility and visual gates. It is not yet the place where a screen is planned. The rules that say how to compose a screen live in two Markdown files the workbench does not show, the "when to use which" choices are scattered between them, the design decisions taken with the maintainer live nowhere in the repository, and a new screen goes straight from an idea to code. Each new screen then risks a second way of doing something the app already does, and a thread can reopen a decision that was already taken.

This change advances no ROADMAP.md item. It extends the `design-system` capability so the workbench is also where a design is written down and proposed before it is built.

## What Changes

- **A Guide in the workbench.** A Guide section, listed second, renders the design system, the interface guide, a new Patterns page and a new Decisions page from their Markdown files in `docs/`, so the text has one source and stays readable without the workbench.
- **Patterns.** `docs/design-patterns.md` says which pattern to use for a recurring choice (setting rows or tiles, Switch, Checkbox or RadioGroup, Close or Done, where a sidebar item goes, one place per setting, copy), each with a live example in the workbench.
- **Decisions.** `docs/design-decisions.md` records each design decision taken with the maintainer, newest first, with the change or pull request it came from.
- **Proposals before code.** A change that adds a screen or a pattern, or changes a screen's layout, first draws its alternatives as stories under `web/src/proposals/` (Proposals in the workbench), with real primitives and fixture data. They are checked for accessibility, never get visual baselines, and are removed when the change is archived. `make proposal-shots NAME=<change>` photographs them at 1280 and 390 px, light and dark, for the maintainer to choose from.
- **The workbench online.** A workflow publishes the workbench built from `main` to GitHub Pages, so the Guide and the proposals can be read without a checkout.
- **Rules for contributors and agents.** `AGENTS.md`, the `ui` skill, the `ui-reviewer` agent and `openspec/config.yaml` point at the Guide and the proposal step.

## Out of Scope

- Any change to the shipped app, its screens, tokens or bundle. The workbench stays a development tool.
- Figma or any other design tool outside the repository.
- Rewriting the existing design-system and interface-guide pages beyond a pointer to the new ones.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `design-system`: new requirements for the Guide in the workbench, design proposals and the published workbench.
