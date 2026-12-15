---
title: The design workbench
summary: "Storybook for the shared building blocks and screens: running it, adding a story, proposing a design, the accessibility, visual and motion gates, the baselines and the interface audit."
audience: developer
section: Contributing
specs: [design-system, accessibility]
screens: []
order: 8
---
# The design workbench

The [design system](../design-system.md) says which tokens and building blocks exist and the principles behind them; this page is the process around them.

## Running it

Storybook is a development tool only: it adds nothing to `internal/web/dist`, the Go binary or the container image, and a unit test fails if the production build contains Storybook code.

- `make storybook` (or `npm run storybook` in `web/`) opens it on http://localhost:6006. The toolbar switches the theme (light, dark, side by side) and the viewport (Phone 375 or Desktop 1280 px, the same widths the visual gate captures; a layout that changes at a breakpoint renders as it is captured). An overlay opened in side-by-side mode takes its frame's theme. A third switch picks the interface language: a story then renders with that language's catalog (loaded the way the app loads it) and `lang` set on the frame, which shows where a longer German or French label wraps. The accessibility gate and the visual baselines always run in English.
- `npm run build-storybook` writes the static build to `web/storybook-static/` (not committed).
- **Guide** shows this page, the [interface guide](../interface-guide.md), the [patterns](../design-patterns.md) and the [design decisions](../design-decisions.md), rendered from their files in `docs/` (`web/src/guide/`), and **Proposals** the designs waiting for a choice (below). The workbench built from `main` is also published on the repository's GitHub Pages site (`.github/workflows/storybook-pages.yml`).
- **Foundations** shows the colour tokens with their live contrast ratios, the palette, type, and in **Layout** spacing, page spacing, radius, reading widths, elevation, stacking layers, breakpoints, the focus ring and safe areas; every number on those pages is read from the stylesheet, never copied. **Foundations → Motion** plays each sequence with a Play control over seeded rows: the completion on a row and on a card, the repeating completion, a list reflow, the dialog, the phone sheet, the task panel and the toast (OpenSpec `motion-v2`).

### Adding a story

Put a `*.stories.tsx` file next to the component, in Component Story Format; `make check` fails when a component in `web/src/ui` has no stories file importing it. Interaction tests opt into a DOM with `// @vitest-environment happy-dom` and use the helpers in `web/src/ui/test-utils.tsx`. Stories render with fixture data and never reach the network; a screen story seeds the local database first (below). Every story renders at 14 October 2026, 12:00 local time: `.storybook/preview.tsx` freezes `Date` and `Date.now` before each one, so a story never changes with the day it runs. `Date.now` does not advance: measure elapsed time with `performance.now()`; ESLint fails a story that subtracts a reading from `Date.now()` or `new Date()` (an offset such as `Date.now() - 10 * MIN` is fine). Two tags, set on the story itself, change how the gates check it: `reload-per-theme` loads it fresh for each theme (a story that reads theme values once, at mount, says why in a comment), and `tight-tolerance` gives it a smaller visual threshold. Every `UI/` story names its `component` in the meta, so its Docs page lists the props (`make ui-lint` fails one that does not); a primitive with variants and has a `Playground` story (`args`, `argTypes`, tag `no-visual`) for the Controls panel; the stories beside it stay the baselines. A primitive with interactions shows its states in stories with a `play` function, and its unit test composes the same story with `storiesOf` (`web/src/ui/storyTest.ts`): `MenuItem.test.tsx` renders the UI/Menu story, and `overlayStories.test.tsx` runs each overlay story's play function, so the two cannot drift. The visual gate captures a story after its play function, so a state only the play reaches has its own baseline (UI/Menu, Opened from the trigger). The accessibility rules live in `web/.storybook/a11y-rules.json`, read by both the panel and the gate. To check one story locally, `ONLY=<story id>` runs the accessibility gate and the visual gate for just that story. Cover the states that matter (default, disabled, error, long text) and check them in both themes and at 375 px.

The phone UI (`web/src/phone/`, OpenSpec `phone-ui-trial`) is built in the workbench too, and held to the same rule as `web/src/ui`: a component or a screen there without a stories file beside it fails `make check`. Its stories draw inside `PhoneFrame` (`web/src/phone/stories/frame.tsx`), a phone-sized box at any Width, so the accessibility and visual checks see a phone: **Phone → Components** for each part, **Phone → Design** for a screen with fixed data, **Phone → Screens** for a screen on the seeded account, and **Phone → Panes** for two screens side by side.

Every entry of the screen inventory, rare ones included, names the story that shows it. Screen stories seed the local database through `withSeed` in `web/src/app/stories/fixtures.tsx`. A screen that reads one answer from the server by a token (a reset or invitation preview, a public list) gets it from `answerRequests`, which answers listed paths with a fixture and every other request with 404, so the whole screen renders as a visitor sees it.

## Proposing a design

A change that adds a screen or a pattern, or changes a screen's layout, is drawn in the workbench before it is built, so the maintainer chooses from what a person would see and the app keeps one way of doing each thing.

1. Read the [patterns](../design-patterns.md) and the [decisions](../design-decisions.md), and use a pattern that exists wherever one fits.
2. Draw the design in `web/src/proposals/<change>.stories.tsx`, titled `Proposals/<change>`, one story per alternative (A, B), with the primitives from `web/src/ui` and fixture data. Its meta carries `tags: ['no-visual']`: the accessibility gate checks it, the visual gate does not, and no baseline is written (`proposals.test.ts` fails otherwise). `Proposals/Example` is the template.
3. Name the stories in the OpenSpec change's `design.md`.
4. `make proposal-shots NAME=<change>` writes each story at 1280 and 390 px, light and dark, to `shots/proposals/<change>/`. Show them to the maintainer and wait for a choice.
5. Build the chosen design. The screen gets its regular story and baseline; the proposal file is deleted when the change is archived, and a decision that sets a rule gets a row in the [decisions](../design-decisions.md) and, where it recurs, an entry in the [patterns](../design-patterns.md).

A small fix (a label, an alignment, a colour on one control) skips the proposal: its before and after shots in the pull request are enough.

## Checks

| Check | Runs in | Fails on |
|---|---|---|
| Token contrast, token lint, workbench exclusion | `npm test`, `make check` | a pair under its minimum; a raw colour in `web/src/ui`; a focus ring cancelled by `outline-none` (Tailwind 4 reads the outline style from it, so `focus-visible:outline-2` beside it needs `focus-visible:outline-solid`); `cursor-default` or `cursor-auto` without `cursor-lint-allow` and a reason on that line or the one above (one base rule in `index.css` gives every enabled button, menu item, tab, option, summary, `label[for]`, link and task row the pointing hand; a utility such as `cursor-grab` still wins); Storybook code in the production build |
| Accessibility | `make ui-check`, CI job "UI check" | any serious or critical axe-core (WCAG 2.2 AA) violation in a story, light or dark; on a `Screens/*` story, an element that shows no focus ring when tabbed to (an element is skipped only when `scripts/ux-audit/focus-exempt.json` lists it with a written reason; the list is empty) |
| Story coverage | `make ui-lint` (`scripts/ux-audit/stories.mjs`) | a core screen of the inventory without its story; rare screens are listed, not failed |
| Visual regression | `make ui-check`, CI job "UI check" | a story × theme × width screenshot that differs from its baseline by more than 0.2% |
| Motion | `make ui-check` (`scripts/ui-check/motion.mjs`) | a Foundations → Motion story that, with reduced motion emulated, runs an animation changing `transform`, `translate`, `scale`, `height`, `block-size`, `width` or `inline-size`, or that runs any animation under `data-motion="none"`; it names the story and the property |

The accessibility gate and the visual regression measure a story once it has settled (`waitForStory` in `scripts/ui-check/serve.mjs`); one that does not settle in 10 s fails, naming what was still loading. A story that scripts its state after mounting marks itself `data-story-pending` until it is in place.

`make ui-check` needs Playwright and `@playwright/test` at the version in `.playwright-version` installed globally, as CI does (`v=$(cat .playwright-version); npm i -g playwright@$v @playwright/test@$v && playwright install chromium`). Set `PLAYWRIGHT_NODE_PATH` to use another install. Failures leave actual, expected and diff images in `web/test-results/ui-visual`, and CI uploads them as the `ui-check-report-<shard>` artifact of the visual regression shard that failed.

### Updating baselines

Font rendering differs between operating systems, so baselines are only generated inside the pinned Playwright image. They live on the `ui-baselines` branch, one commit that is replaced on every change, so main's history doesn't grow with each copy of every image. Before comparing, `make ui-check` and CI run `node scripts/ui-check/baselines.mjs fetch`, which puts the branch's set in `web/.ui-baselines/` (ignored by git) and lays any PNGs in `web/src/ui/__screenshots__/` over it. Offline, it keeps the set it fetched last.

A pull request carries only the baselines it adds or changes, in `web/src/ui/__screenshots__/`:

- With Docker: `make ui-baselines` regenerates inside the image and copies the new or changed baselines there; review and commit them.
- Without Docker: run the **UI baselines** workflow on your branch (Actions → UI baselines → Run workflow) and commit the PNGs of its `ui-baselines` artifact there. Fill in **stories** with the stories your branch changes, as a regular expression over their ids (for example `screens-signed-out`): every story takes close to the job's time limit. With **stories** filled in, every capture of those stories is regenerated, so a light capture just under the threshold can't keep an older look than its dark one. Or take a failing "UI check (visual regression)" job's `ui-check-report-<shard>` artifact: its `*-actual.png` files, renamed without `-actual`, are the new baselines.

After the pull request merges, the **UI baselines** workflow folds those PNGs into the branch and opens a pull request, "Move UI baselines to the ui-baselines branch", that removes them from main through the merge queue; a later fold updates the same pull request. Running it on `main` regenerates every baseline and replaces the branch, without the baselines of stories that are gone, renamed or tagged `no-visual`: `baselines.mjs commit` prunes them when a workbench build is present. To list them yourself, build the workbench on your branch (`cd web && npm run build-storybook`), run `fetch`, then `node scripts/ui-check/baselines.mjs prune --dry-run`; without `--dry-run` it removes them. Update baselines only for intended visual changes, in the same pull request as the change. A story tagged `desktop-only` (its subject exists only from 1024 px, such as the sidebar's edge toggle) is captured at 1280 px alone, and its 375 px baselines count as orphans.

## The interface audit

The workbench checks stories; the audit checks the built app. `make ux-audit` starts a throwaway server, seeds it the way the layout check does, and opens every entry of the screen inventory (`scripts/ux-audit/screens.json`: every route, settings section, signed-out screen, display route and the main overlays) at 360, 768 (both with touch) and 1280 px, light and dark, in English and German. Each browser it opens is a device that never synced, so it waits for the first sync to end (`ot:sync-idle`) before the first capture: the screens are measured as they open on a synced device. It writes `ux-audit-report/index.html`, a contact sheet with a screenshot of each capture and the findings ranked, and `report.json`. CI runs it nightly on `main`, and on demand on any branch (Actions → Interface audit → Run workflow), in its own workflow (`.github/workflows/ux-audit.yml`) and uploads the report; it never blocks a pull request or delays publishing an image.

| Id | Measures | Limit |
| --- | --- | --- |
| M1, M9 | axe-core, WCAG 2.2 AA; contrast reported apart | no serious or critical issue |
| M2 to M5 | the interface budget: chrome rows, a row's metadata, primary destinations, vertical scrollers | `web/src/app/budget.json` |
| M6 | an element or the page wider than the viewport, outside `data-scroll-x` | none |
| M7 | target size | 44 px on touch; 24 px, or 24 px of space around it, with a mouse |
| M8 | focus: Tab through the screen at 1280 px | a ring on every focusable element |
| M10 | text cut with an ellipsis | its full text in the accessible name, the tooltip (`data-tip`) or an `sr-only` neighbour |
| M11 | two controls overlapping; fixed chrome (the tab bar, the add button) and a stuck sticky bar (the task page's comment field) over content that scrolls under them are not compared, except the add button on a page's primary action | at most 4 px |
| M12 | layout shift from navigation to idle | 0.1 |
| M13 | the first task row on a second visit with the server stopped | reported |
| M14 | story coverage of the core screens | none missing |
| M15 | movement under reduced motion, watched from before the action until it settles: every overlay as it opens (1280 px with a mouse, 360 px on touch), completing a task in Today, and dragging a board card, a Plan task and a Week block | none |

German captures cover every screen; overlays are opened in English, because their openers find controls by name. A finding seen only in German is marked so (M16). Each finding is scored by severity (4 blocks a task, 3 slows it, 2 breaks a guideline, 1 is cosmetic) times how often the screen is used (3 daily, 2 weekly, 1 rare), and the report lists the highest first.

`ONLY` (inventory ids), `WIDTHS`, `THEMES`, `LANGS`, `CONCURRENCY` and `OUT_DIR` narrow a local run. With `UX_AUDIT_STRICT=1` the audit exits non-zero on budget, overflow, story-coverage and reduced-motion findings; in CI the repository variable `UX_AUDIT_STRICT` turns that on. The measurements have fixture tests in `scripts/ux-audit/measure.test.mjs` (one passing and one failing case each), and `scripts/ux-audit/ux-audit.test.mjs` keeps the inventory in step with the router and the layout check.

### The accessibility gate on real screens

The same tour is the accessibility gate (OpenSpec `accessibility`, change accessibility-aa). `A11Y_ONLY=1` takes no screenshots, skips the budget, motion and offline measures and fails on the accessibility rules only; `A11Y_STRICT=1` adds them to a full tour. Serious and critical axe findings cannot be exempted.

| Id | WCAG 2.2 | Measures | Fails on |
| --- | --- | --- | --- |
| M1, M9 | A and AA rules | axe-core on the screen or the open overlay | any serious or critical issue |
| M8 | 2.4.7 Focus visible | Tab through every entry at every width (an open overlay keeps its focus and is walked from there) | a stop without a ring (an outline or a shadow, on the element, its `::before`/`::after`, or the two nearest ancestors) |
| M17 | 2.4.11 Focus not obscured | during the walk, the corners and centre of the focused element, two frames after the move | none of them hits the element (a sticky header, the tab bar, a toast or a sheet covers it) |
| M18 | 1.4.10 Reflow | the screen at 320 × 256 CSS px (1280 × 1024 at 400%) | the page or any element scrolls sideways, outside a tab row and the two-dimensional regions in `scripts/ux-audit/reflow-exempt.json` (each with its reason) |
| M19 | 1.4.12 Text spacing | the W3C text-spacing styles applied | text cut vertically by an element with hidden overflow |
| M20 | 3.3.8 Accessible authentication | password, one-time code and recovery fields | no `autocomplete`, or a synthetic paste that the page cancels |
| M21 | 2.5.8 Target size (minimum) | WCAG's own rule: 24 × 24 px, or a 24 px circle that meets no other target of the same layer | an undersized target too close to another |
| NAV | | the entry opens | a screen or overlay that does not open |

Every pull request that changes `web/` or `scripts/ux-audit/` runs it at 360 and 1280 px, light and dark, in English, in two shards (CI job "Accessibility (screens)"). The nightly workflow runs the full matrix (360, 768 and 1280 px, English and German, browser text size 20 px) in four shards, and a failure there opens the ci-nightly issue. Locally: `make build && A11Y_ONLY=1 WIDTHS=360,1280 LANGS=en node scripts/ux-audit/tour.mjs` (add `REFLOW_SHOTS=1` for a screenshot of each entry at 320 px). The failure lines name the screen, width, theme, language, rule and element.

What the app does to pass, so new screens follow it: a modal dialog or bottom sheet makes the app behind it inert (`useOverlay({ blocking })`), and the phone drawer is an overlay that keeps Tab inside while open and is inert while closed; a toast moves out of the way of the focused element (`useToastClearance`, built into `ToastRegion`); a focused element under a sticky or fixed bar is scrolled clear of it (`lib/focusClearance.ts`); menu items draw the focus ring as well as the selected background.
