# Design

## Context

The workbench is Storybook 10 with `@storybook/react-vite` (`web/.storybook/main.ts`, `preview.tsx`). `preview.tsx` wraps each story in a frame: a `div` with `data-theme`, `max-width` set from a custom `width` global, and in side-by-side mode two frames. The gates in `scripts/ui-check/` read the built static site (`web/storybook-static`): `serve.mjs` holds the hard-coded `RELOAD` set and the story-loading helpers, `a11y.mjs` runs axe with the WCAG tags written inline and honours `ONLY`, `visual.spec.ts` captures each story at 375 and 1280 px through Playwright, and `playwright.config.ts` sets a global `maxDiffPixelRatio` of 0.002.

Three facts constrain the design:

- Storybook's `index.json` carries a story's **tags** but not its parameters. The gates already read `no-visual` and `desktop-only` from tags, so per-story options use tags too.
- Overlays (`Dialog`, `Popover`, `Tooltip`) portal to `document.body` (`src/ui/overlay/Dialog.tsx`, `Popover.tsx`, `src/ui/Tooltip.tsx`). A portal is outside its frame, so it takes the theme of the document, not of the frame that opened it.
- The `width` toolbar sets `max-width` on a div, not the viewport. A media query reads the iframe's width, so a 375 px frame inside a 1280 px iframe lays out at 1280 px. The visual gate sets the real viewport, so the two disagree.

See proposal.md for why this matters.

## Goals / Non-Goals

**Goals:**
- Every width, theme and rule the workbench shows is the one the gates measure.
- Each per-story check option lives on its story, and each rule has one source.
- A contributor can run either gate for one story.
- Primitives with interactions show their states in stories that tests reuse.

**Non-Goals:**
- Changing any production component's behaviour. The only production-code edit is a context with a default that keeps today's behaviour (see D2).
- A Storybook test runner (`addon-vitest`) or Storybook's browser mode.
- Changing the baseline set beyond the stories whose rendering the fixes change.

## Decisions

### D1. Width is Storybook's viewport, not a `max-width`

Replace the custom `width` global and the `maxWidth` on the frame with Storybook's viewport addon. `parameters.viewport.options` carries two entries, `phone` (375 × 800) and `desktop` (1280 × 800), and `initialGlobals.viewport` picks `desktop`. The toolbar then resizes the iframe itself, and the visual gate's `setViewportSize` already does the same, so both measure one layout.

The viewport global's shape depends on the addon version (`viewportStoryGlobals` feature flag for the newer `globals` format, per Storybook's migration notes). Confirmed against the installed `storybook@10.6.8`: the global is `viewport: { value, isRotated }`, and `value` is a key of `parameters.viewport.options`. In the standalone `iframe.html` the Storybook viewport does not resize the page; the window size does, which is what the visual gate sets. In the workbench, the toolbar resizes the preview iframe, and a `min-width: 640px` query responds (checked in a browser at 375 px).

*Alternatives considered:* keep `max-width` and add container queries. Rejected: the stories use media queries (`sm:`, `lg:`), and a container query would make the stories differ from the production app, which uses media queries.

### D2. Overlays take their frame's theme through a portal target

`web/src/ui/overlay/overlayRoot.ts` holds an `OverlayRootContext` whose default is `null`, and `useOverlayRoot()`, which returns the provided element or `document.body` (null on the server). `Dialog`, `Popover` and `Tooltip` portal into `useOverlayRoot()` instead of `document.body`. The workbench's `ThemeFrame` (in `.storybook/preview.tsx`) is the provider: each frame is its own portal root, so it carries its `data-theme` and the overlays opened inside it inherit its tokens. The app never provides the context, so its behaviour is unchanged.

The frame is the portal root itself, with no extra wrapper: it has no `transform`, `filter` or `overflow`, so `position: fixed` overlays are positioned against the viewport as before. The frame renders its story only once it exists as an element (the ref sets state before the first paint), so an overlay that starts open never mounts in the body first and then moves into the frame.

A modal dialog covers the viewport, so two cannot be seen at once: the side-by-side story carries no baseline (`no-visual`) and its play function asserts the placement instead, that each frame holds its own dialog, popover and tooltip. The theme's tokens are custom properties, so an element inside a frame takes that frame's.

*Alternatives considered:* set `data-theme` on `document.body` in side-by-side mode. Rejected: one body cannot hold two themes. Setting the theme only on the root (today's non-side-by-side path) is kept as is.

*Risk:* a future component that portals without the context would render in the document's theme. Mitigation: the `Dialog`, `Popover` and `Tooltip` stories in side-by-side mode are a gate scenario (spec, "Dialog in side-by-side mode").

### D3. Per-story options are tags, read from the index

- `reload-per-theme`: the story loads fresh for each theme. Replaces `RELOAD` in `serve.mjs`. `a11y.mjs` and `visual.spec.ts` both derive the set from `index.json`.
- `tight-tolerance`: the story's visual assertion uses a smaller `maxDiffPixelRatio`. The value is set from the measured diff of the existing baselines, not chosen in advance (see Open Questions).

The reason for a `reload-per-theme` story stays in a comment next to the story, as the current `RELOAD` comments do.

*Alternatives considered:* `parameters` read by a build step. Rejected: they are not in `index.json`, so the gates would need a second extraction step. Tags need none.

### D4. One source for the accessibility rules

Move the WCAG tags and the failing impacts into `web/.storybook/a11y-rules.json`. `preview.tsx` sets `parameters.a11y.options.runOnly` from it (the addon passes these to axe's `run`), and `scripts/ui-check/a11y.mjs` reads the same file. The addon's own pass stays off in the gate (`a11y.manual`), as today.

The focus exemption file gains a `max` field, the count the gate allows. The gate prints the current count and fails above `max`. A change that removes an entry lowers `max` in the same commit.

### D5. Interaction states: stories with play functions, reused by tests

Pilot on `Menu` and `Dialog`. Each gets stories for its states with a `play` function (`storybook/test` `userEvent` and `within`, which the play function's `canvas` parameter also covers). The unit tests import those stories through `composeStories`. A small helper, `web/src/ui/storyTest.ts` (`storiesOf`), calls `setProjectAnnotations` with `web/.storybook/preview` and registers its setup for the test file, as the Storybook portable-stories docs describe. It is a helper and not part of the shared vitest setup file, because the preview loads the stylesheet and the catalogs, which a test that composes no story does not need.

The Dialog unit tests assert class names on server-rendered markup of a bare `Dialog`, which a decorated story cannot produce, so they keep their own one-line fixtures; the Menu test, which has a real shared fixture, renders the UI/Menu story, and the Dialog states are covered by the play functions of the overlay stories. A state only a play function reaches has its own baseline (UI/Menu, Opened from the trigger), which is how the visual gate is shown to capture the state after the play function.

The visual gate must capture the state after the play function has finished. Slice 5 confirms that `waitForStory` waits for it, and adds a wait if it does not.

*Alternatives considered:* `addon-vitest`. Rejected: it adds a runner and a browser mode, which are a new dependency and a second test system. The composition approach needs only what is installed.

*Risk:* `happy-dom` differs from Chromium for focus and pointer events. Mitigation: the play functions assert state (open, closed, focused element), not pixels, and the pixels stay with the visual gate.

### D6. Docs, Controls and order

- `tags: ['autodocs']` in `preview.tsx`: every story page gets a props table. `@storybook/addon-docs` is already installed, so no dependency is added.
- A primitive with variants names its `component` in the story's meta, so its Docs page lists the props, and has a `Playground` story with `args` and `argTypes`, tagged `no-visual`, so the Controls panel can drive it: `Button`, `ToneText` (UI/Chips), `StatusIndicator`, `Skeleton` and `Avatar`. Matrix stories that show every variant at once stay as they are and stay the baselines. There is no Badge in `web/src/ui`; `Field` and `Icon` have no variants, only content and a size.
- `parameters.options.storySort.order` lists the top-level sections first: Introduction, Foundations, UI, Screens, Settings, Phone. Other titles follow Storybook's default order.
- The Introduction story names `docs/design-system.md` by path.

### D7. The clock rule is a lint rule

Add an ESLint `no-restricted-syntax` rule in the web app's ESLint config for `src/**/*.stories.tsx` and `src/app/stories/**`, rejecting a subtraction whose left operand is a `Date.now()` call or `new Date()` and whose right operand is a variable or member (a reading), not a literal, arithmetic or `UPPER_CASE` constant (an offset from the frozen now, such as `Date.now() - 10 * MIN`). The message names `performance.now()`. The same config already runs in `make check` through `npm run lint`, so no new step is added.

## Risks / Trade-offs

- **Baselines move.** D1 changes what every story renders at 375 px inside the frame, and D2 changes side-by-side overlays. → Regenerate baselines only for the stories the change moves, through `make ui-baselines` in the pinned image, and list them in the pull request. The pull request is reviewed screen by screen, not accepted as a whole.
- **The viewport addon's global format is not stable across versions.** → Pin is `storybook@10.6.8` (already pinned). A task confirms the format before the change lands.
- **The frame as portal root.** A `transform`, `filter` or `overflow` on the frame would make it the containing block of its `position: fixed` overlays. The frame has none. → The side-by-side overlay story asserts the placement, and the visual gate captures the overlay stories as before.
- **Pilot scope.** Only `Menu` and `Dialog` get play functions. Other primitives keep their current stories. → Stated as a deliberate limit; extend in later changes.
- **A rule-file change touches both gates at once.** → The gate's own spec scenario ("Panel and gate agree") covers it.

## Migration Plan

Each slice ships on its own and is green before the next starts. Order:

1. **Config fix**: quote the `rules.design` scalar in `openspec/config.yaml`, so the design rules apply from this change onward.
2. **Gate plumbing** (no visual change): tags for `reload-per-theme` and `tight-tolerance`, `RELOAD` removed, `ONLY` for `visual.spec.ts`, `a11y-rules.json`, the focus `max` field. Visual output is unchanged, so no baseline moves.
3. **Width and overlay theme** (D1, D2): baselines regenerate for the stories the change moves. Reviewed screen by screen.
4. **Docs, Controls, order, Introduction** (D6): autodocs pages are not stories, so they should add no baselines. Slice 4 confirms this against `visualStoryIds`.
5. **Interaction pilot** (D5): `Menu` and `Dialog` play functions and unit tests via `composeStories`.
6. **Clock lint** (D7).

Rollback: each slice is a separate commit. Slices 3 and 4 revert with their baselines, which live on the `ui-baselines` branch and are reverted by the same baseline command.

Docs: `docs/design-system.md` (the workbench section, adding a story, the gate options) and `docs/contributing/tests-and-checks.md` where it names the gates. Then `make docs` and `make docs-check`. One changelog fragment: `changelog.d/Changed/design-workbench-hardening.md`.

## Open Questions

- **The value of `tight-tolerance`.** It is set from the measured diff of the existing baselines in slice 2, so it is a finding, not a decision here. It can be settled then without changing the spec.
- **Whether a second pilot (Picker, Toast) follows.** Deferred: it does not change the spec, only the list of stories in slice 5.
