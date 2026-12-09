# Proposal

## Why

The design workbench (Storybook, `web/.storybook/`) and its gates in `scripts/ui-check/` are the contributor's view of the shared UI. An audit found places where what the workbench shows is not what the gates measure, places where a story is hand-kept in a central list instead of declared where it lives, and places where the checks cannot be run for one story. Each one can hide a regression or cost a contributor time. Now is the moment, because the workbench already covers every shared primitive and the cost of drift grows with each new story.

This change advances no ROADMAP.md item. It hardens the design-language work already specified in the `design-system` capability.

## What Changes

- **Width matches the baseline.** The toolbar's Phone 375 and Desktop 1280 set the real viewport, so breakpoint-dependent layout in the workbench is the layout the visual gate captures.
- **Overlays follow their frame's theme in side-by-side mode.** Dialogs, popovers and tooltips portal to `document.body`; in side-by-side they SHALL render in the theme of the frame that opened them.
- **Stories declare what they need.** A story that must reload for each theme carries a `reload-per-theme` tag, replacing the central `RELOAD` list in `scripts/ui-check/serve.mjs`. A story that needs a tighter threshold carries a `tight-tolerance` tag. Tags are the mechanism the built index already exposes (`no-visual`, `desktop-only`); story parameters are not in the index.
- **One owner for accessibility rules.** The workbench's a11y addon and the CI gate read the same rule set and tags from one module, so the panel and the gate cannot disagree.
- **Interaction states live in the stories.** Primitives with interactions (menus, dialogs, pickers, the toast) show their states in a story with a play function, and the existing unit tests reuse those stories instead of re-declaring them.
- **Single-story checks.** `ONLY=<story-id>` works for the visual gate as it already does for the accessibility gate, so a contributor can check one story locally without the full run.
- **Focus exemptions are counted.** The accessibility gate reports the count of `scripts/ux-audit/focus-exempt.json` entries and fails when they exceed the `max` recorded in that file, which only goes down.
- **Clock rule enforced.** A lint rule rejects `Date.now()` differences inside story and stories-support files; the rule points at `performance.now()`.
- **Documentation and Controls.** `@storybook/addon-docs` is used: primitives in `web/src/ui` get autodocs with a props table, and variant stories take `args` so the Controls panel can drive them. The Introduction story names the in-repo guide by path instead of linking to a fixed GitHub URL.
- **Story order.** Story titles get an explicit `storySort` order matching the workbench's sections (Introduction, Foundations, UI, Screens, Settings, Phone).
- **Config fix.** `openspec/config.yaml` has a YAML scalar in `rules.design` that the parser reads as a mapping, so the design rules are ignored. Quote it so the rules apply to this and later changes.

## Out of Scope

- Any change to the shipped app's screens, tokens or components' visual design. Baselines change only where a story's rendering changes by the fixes above, and those are reviewed one by one.
- Replacing Storybook, Playwright or axe-core.
- Changing the production build or the Go binary. The workbench stays dev-only, guarded by `web/src/ui/workbench.test.ts`.
- Visual tolerance for the production screens beyond the per-story declaration.
- Adding a Storybook test runner (`addon-vitest`). Interaction reuse goes through the existing unit test helpers unless a later change decides otherwise.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `design-system`: the "Design workbench", "Accessibility gate on stories" and "Visual regression gate on stories" requirements change, and new requirements cover width fidelity, overlay theming, declared story options, single-story checks, interaction stories and the clock rule.

## Impact

- `web/.storybook/main.ts`, `web/.storybook/preview.tsx`: viewport parameter, `storySort`, addon-docs configuration, shared a11y rule source.
- `web/src/ui/**/*.stories.tsx`, `web/src/app/stories/*`: parameters for reload, tolerance and interaction states; autodocs tags; `args` on variant stories.
- `scripts/ui-check/serve.mjs`, `a11y.mjs`, `visual.spec.ts`, `ui-check.mjs`: read story parameters instead of the central list, `ONLY` for visuals, focus-exemption count.
- `scripts/ux-audit/focus-exempt.json`: gains `"max": 0`, the count the gate allows; its entries are unchanged (none).
- `web/src/ui/overlay/overlayRoot.ts` (new), `Dialog.tsx`, `Popover.tsx`, `Tooltip.tsx`: portal into the overlay root, which is the document body unless a workbench frame provides one. The app never provides one, so its behaviour is the same.
- Four accessibility fixes in app screens, found by the gate once it saw overlay content (before, dialogs and popovers sat outside the scanned root): `AwayDialog.tsx` (the From and To dates take their labels), `ConnectionsGraph.tsx` (a node's name starts with the text it shows), `FocusParts.tsx` (the Countdown presets are named by their visible text; one catalogue entry goes from the locale files), `ImportReport.tsx` (the scrolling list takes keyboard focus).
- `web/package.json`: no new dependency. `@storybook/addon-docs` is already installed. Dev-only: the production bundle and the Go image are unchanged.
- `openspec/config.yaml`: one quoted scalar.
- Baselines in `web/.ui-baselines` (on the `ui-baselines` branch): only the stories whose rendering changes at 375 px or 1280 px. Each is named in the pull request.
- Docs: `docs/design-system.md` (workbench section, adding a story, baselines), `docs/contributing/tests-and-checks.md` where it names the gates.
- Changelog: `changelog.d/Changed/design-workbench-hardening.md` and `changelog.d/Fixed/design-workbench-hardening.md`.
