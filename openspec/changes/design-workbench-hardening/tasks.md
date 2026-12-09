# Tasks

Each slice ships on its own and is green (`make check`) before the next starts. Slices 2 to 6 run in this order; slice 1 is independent.

## 1. Config fix

- [x] 1.1 Quote the `rules.design` item in `openspec/config.yaml` that the parser reads as a mapping (the item containing `at most 2 rows of chrome: ...`). Verify: `openspec list --json` prints no "Rules for 'design' must be an array of strings" warning.

## 2. Gate plumbing (no visual change)

- [x] 2.1 Tag the stories that need a fresh load per theme with `reload-per-theme`, keeping each reason in a comment. The five ids in `RELOAD` (`scripts/ui-check/serve.mjs`) are the starting list. Verify: `RELOAD` is removed; `node scripts/ui-check/a11y.mjs` with `ONLY=screens-task-list--inbox-split-selected` checks it in both themes.
- [x] 2.2 Make `serve.mjs` and `visual.spec.ts` derive the reload set from the index's tags. Verify: `npm run build-storybook` in `web/`, then `node -e` over `storybook-static/index.json` shows the five tagged ids and no others, and the visual gate passes with no baseline change (`make ui-check` in the pinned image, or CI's `ui-visual` job).
- [x] 2.3 Add `ONLY` to `visual.spec.ts`, reading the same environment variable as `a11y.mjs`. Verify: `ONLY=ui-button--variants` runs exactly that story's captures (two themes, two widths) and no others.
- [ ] 2.4 Measure the diff of the existing baselines for the small component stories, and set `tight-tolerance` on those whose diff is well under 0.002. Keep the value as one named constant in `visual.spec.ts`, next to the tag it serves. Verify: the visual gate passes with no baseline change, and each `tight-tolerance` story is listed in the pull request.
- [x] 2.5 Create `web/.storybook/a11y-rules.json` with the WCAG tags and the failing impacts (`serious`, `critical`). Make `scripts/ui-check/a11y.mjs` read it in place of the inline `TAGS`. Verify: `node scripts/ui-check/a11y.mjs` gives the same result as before on the current build.
- [x] 2.6 Add `"max"` to `scripts/ux-audit/focus-exempt.json` (equal to the current entry count). Make `a11y.mjs` print the count and fail above `max`. Verify: a test in `scripts/ui-check.test.mjs` fails when an entry is added without raising the count, and passes at the current count.

## 3. Width and overlay theme

- [x] 3.1 Confirm the viewport global format for `storybook@10.6.8` (the `viewport` parameter's `options` and the global's `value`, and whether the `viewportStoryGlobals` flag is needed). Record the answer in `design.md` D1. Verify: `npm run build-storybook` succeeds with the phone and desktop viewports in `preview.tsx`.
- [x] 3.2 Replace the `width` global and the frame's `maxWidth` with the viewport parameter (D1), keeping the Phone 375 and Desktop 1280 toolbar choices. Verify: in `make storybook`, Phone 375 on a story with a `sm:` or `lg:` breakpoint renders the 375 px layout; the visual gate's captures for those stories change only where the layout was wrong before, and each change is listed.
- [x] 3.3 Add `OverlayRootContext` in `web/src/ui/overlay/` with `document.body` as its default. Make `Dialog`, `Popover` and `Tooltip` portal into it. Verify: `npm test` (the existing overlay and tooltip tests pass unchanged) and `npx vite build` then `make bundle-budget` (the production bundle stays within budget; `npm run build`'s `tsc` step fails on files outside this change).
- [x] 3.4 Make each workbench frame its own portal root: the frame carries its `data-theme` and is provided as the overlay root, and its story renders once the frame exists (D2; no `display: contents` wrapper is needed, because the frame has no `transform`). Verify: in side-by-side mode, each frame holds its own dialog, popover and tooltip, so a dialog opened from the dark frame takes the dark tokens, which is the "Dialog in side-by-side mode" scenario in the spec (`overlayStories.test.tsx` and the story's play function).
- [x] 3.5 Add a side-by-side story for `Dialog`, `Popover` and `Tooltip` that opens each from both frames. A modal dialog covers the viewport, so two cannot be seen at once: the story is `no-visual` (no baseline) and `reload-per-theme`, and its play function asserts the placement (D2). Verify: `make ui-check`'s accessibility gate passes on it, and the composed-story test fails when an overlay is not inside its frame.
- [x] 3.6 Regenerate only the baselines the slice moves: `make ui-baselines` in the pinned image. Verify: `node scripts/ui-check/baselines.mjs prune --dry-run` lists no baseline of a story that no longer exists.

## 4. Docs, Controls, order and Introduction

- [x] 4.1 Add `tags: ['autodocs']` to `web/.storybook/preview.tsx`. Verify: `make storybook` shows a Docs page with a props table on the Button page.
- [x] 4.2 Give the shared primitives that have variants a `Playground` story with `args` and `argTypes`, tagged `no-visual`, and name their `component` in the story's meta so the Docs page lists the props: Button, ToneText (UI/Chips), StatusIndicator, Skeleton and Avatar. There is no Badge in `web/src/ui`, and Field and Icon have no variants. Verify: the Controls panel changes the Button's variant, size and disabled state; the Docs page of each lists its props; `npm run build-storybook` succeeds; the Playgrounds are `no-visual`, so the visual gate's set is unchanged.
- [x] 4.3 Set `parameters.options.storySort.order` to Introduction, Foundations, UI, Screens, Settings, Phone. Verify: the sidebar in `make storybook` lists those sections first, in that order.
- [x] 4.4 Change the Introduction story to name `docs/design-system.md` by path and remove the GitHub URL. Verify: `grep -r "github.com/OpenTodoApp" web/src/ui/Introduction.stories.tsx` finds nothing.
- [x] 4.5 Confirm autodocs pages are not in `visualStoryIds`. Verify: `visualStoryIds` on the built index returns the same ids as before the slice.

## 5. Interaction pilot (Menu and Dialog)

- [x] 5.1 Confirm, against `storybook/test` in the pinned version, that `userEvent` and `within` work in a play function, and that `waitForStory` waits for a play function to finish (D5). Verify: `make storybook` runs the play function on load; `node scripts/ui-check/a11y.mjs` with `ONLY` set to the Menu story's id checks it open.
- [x] 5.2 Give each `Menu` and `Dialog` state the stories show a play function that asserts it: Menu open (with a checked and a disabled item) and opened from its trigger by the keyboard (there is no submenu in `Menu`); Dialog open, with a footer, the danger alertdialog, the sheet, the bottom sheet and the side sheet; the popover; the side-by-side overlays. Verify: each story's play function asserts the state (`expect(...)`), and `npm run build-storybook` succeeds.
- [x] 5.3 Set up `composeStories` and `setProjectAnnotations` in a helper (`web/src/ui/storyTest.ts`, `storiesOf`; not the shared setup file, which would load the preview for every test), and make the `Menu` unit test render the UI/Menu story instead of re-declaring its fixture. The Dialog unit tests assert class names on server markup of a bare `Dialog`, which a decorated story cannot produce, so they keep their own fixtures; the Dialog states are asserted by the overlay stories' play functions, which `overlayStories.test.tsx` runs (D5). Verify: `npm test` passes, and renaming an item in the Menu story fails the Menu test.
- [x] 5.4 Confirm the visual gate captures the state after the play function (D5). Verify: a changed play-function state changes the captured baseline, and the baseline shows the played state.

## 6. Clock lint

- [x] 6.1 Add the ESLint `no-restricted-syntax` rule in the web app's ESLint config for `src/**/*.stories.tsx` and `src/app/stories/**`, rejecting a `Date.now()` subtraction of a reading (not an offset such as `Date.now() - 10 * MIN`), with the message naming `performance.now()` (D7). Verify: `npm run lint` fails on a file with `Date.now() - start` and names the file and line; it passes on the current tree.
- [x] 6.2 Add a test fixture that proves the rule fires, and keep it out of the build. Verify: `npm test` passes with the fixture present.

## 7. Documentation and close-out

- [x] 7.1 Update `docs/design-system.md` (the workbench section, adding a story, the gate options, the single-story commands) and `docs/contributing/tests-and-checks.md` where it names the gates. Verify: `make docs` then `make docs-check` pass.
- [x] 7.2 Add `changelog.d/Changed/design-workbench-hardening.md`. Verify: `make repo-check` accepts the fragment.
- [ ] 7.3 Run `make check` and `make ui-check` in the pinned image. Verify: both pass; the pull request names every baseline it adds or changes, with before and after shots at 1280 and 390 px in light and dark (AGENTS.md "A change a person sees").
- [x] 7.4 Run `openspec validate design-workbench-hardening --strict`. Verify: it passes.
- [x] 7.5 Tick the tasks as they land, and run `make docs` after ticking (AGENTS.md non-negotiable 1).
