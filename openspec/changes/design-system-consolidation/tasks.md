# Tasks

## 1. Tokens

- [x] 1.1 Remove `--shadow-1` and every `shadow-1` class (36 uses); the lint fails on `shadow-1`. Verify: `npm test -- src/ui/tokens` and no visual baseline diff.
- [x] 1.2 Add `--measure-narrow|reading|wide` and `max-w-narrow|reading|wide`; replace the 14 arbitrary `max-w-[…rem]` in TSX and the two in `index.css`. Verify: grep finds no `max-w-[` in `web/src`.
- [x] 1.3 Notes editor headings and paragraphs use `--text-h1/h2/h3/prose` (`index.css` ≈986–1064). Verify: notes editor story baseline reviewed.
- [x] 1.4 One definition each for `DEFAULT_RADIUS`, `LIGHT_BAR` and the hue names; a test compares radius and bar constants to the resolved CSS. Verify: `npm test -- src/ui/tokens src/lib/theme`.
- [x] 1.5 Delete `notYetMigrated.ts`, `REDESIGN_ALLOW_LIST`, `NOT_YET_MIGRATED` and their self-tests; replace `text-[9px]` in `Avatar` and `leading-[10px]` in `DayColumn` with tokens; fix `--glow-b`. Verify: `npm test -- src/ui/tokens/lint.test.ts`.

## 2. Motion in script

- [x] 2.1 Add `motionMs()` in `web/src/lib/motion.ts`; `reuseList.ts` flash becomes the 400 ms moment; `RowSwipe` and `ResurfaceView` use the helper. Verify: unit test of `motionMs` under no-motion returns 0.
- [x] 2.2 `motion.test.ts` fails on a numeric `duration` in `.animate(` in `web/src/{app,ui,phone,page}`. Verify: the test passes on the tree and fails on a planted literal (self-test).

## 3. Lint reach

- [x] 3.1 Widen the colour, style and z-index globs to `phone/**` and `page/**`; fix `PhoneTaskPage` `z-[6]`, `PhoneRow` `z-[2]`, `NotePageScreen` inline `borderColor`. Verify: `npm test -- src/ui/tokens/lint.test.ts`.
- [x] 3.2 Rules for arbitrary `max-w-[`, `rounded-[`, `leading-[`, `text-[` and `z-[`; replace the 16 `rounded-[…]` (charts and others) and remaining arbitrary sizes with tokens or a marked opt-out with a reason. Verify: lint passes; self-test fails on each planted value.

## 4. One component per control

- [x] 4.1 `SegmentedControl` gains `layout="stacked"` and `size`; replace the copies in `AppearanceSection`, `ThemeRow`, `views/DisplayChoice`, `palette/BarParts`. Verify: their tests, arrow keys move selection in each (`SegmentedControl.test.tsx` style test per site or story play).
- [x] 4.2 `Input`/`Select`/`Textarea` replace the raw `ui-input` fields in app (113); lint forbids `ui-input` outside `web/src/ui`. Verify: lint + `npm test`.
- [x] 4.3 `Notice` gains `className` and `flush`; hand-made warning boxes (≈10) use it; hand-made red error lines (19) use `ErrorText`; plain-text empty views (FeedView, WorkspaceActivity, SavedViewView) use `EmptyState`. Verify: `npm test`, affected story baselines reviewed.
- [x] 4.4 `Button variant="link"`; hand-styled text links (25), `EmptyState` and `LearnMore` use it; lint flags a raw `button` styled as a link outside `web/src/ui`. Verify: `Button.test.tsx` covers the variant; lint passes.
- [x] 4.5 Rename `ui/Menu.tsx` → `ui/MenuItem.tsx`; overlay `Menu` `kind` is required (composed menus stay on `Menu`, design D8). Verify: `npm test -- src/ui src/app/menus`, `tsc` clean.
- [x] 4.6 `Dialog placement="page"`; `TaskDialog` renders `Dialog` and drops its own portal, backdrop, exit and focus code. Verify: `taskPageDialog` story and dialog tests (Escape closes, focus returns).

## 5. One prop vocabulary

- [x] 5.1 `StatusIndicator` `ok`→`success`, `warn`→`warning`; `Badge` `tone`→`look` and no `title`. Verify: `tsc`, `StatusIndicator.test.tsx`.
- [x] 5.2 `ActionItem` and `ConfirmDialog` use boolean `danger`; `ConfirmDialog.onCancel` and `AccentPicker.onDone` → `onClose`. Verify: `tsc`, `ActionMenu.test.tsx`, confirm dialog tests.
- [x] 5.3 `SegmentedControl` and `Tabs` options are `{ value, label }`. Verify: `tsc`, `SegmentedControl.test.tsx`.
- [x] 5.4 `forwardRef` wrappers, `TruncatedText.elRef` and `Tabs.rowRef` become the `ref` prop. Verify: `tsc`, `npm test -- src/ui`.

## 6. Design-system boundary

- [x] 6.1 Move `ThemeList`, `themeKit(Lazy)`, `ColourField`, `TokenRow`, `ContrastBadge`, `AccentPicker(Lazy)` to `app/themes/`, `RoutineWords` to `app/routines/`, `scrollTop` to `lib/`, with their stories and tests (`ReadAs` stays exported, design D12). Verify: `barrel.test.ts`, `npm run knip`, `npm test`.

## 7. Workbench

- [x] 7.1 `useCssVars`; Type, Layout (rename from "Layout and motion"), Surfaces and Motion foundations read token values; delete the legacy-classes story; Motion demos use `Button`. Verify: Type story shows h1 22/28 and body 13/20; visual baselines reviewed.
- [x] 7.2 New foundation stories: stacking layers, breakpoints, focus ring, safe areas, page spacing. Verify: a11y gate passes, baselines added.
- [x] 7.3 Every `ui/**` component story names `component:`; `Playground` stories with `args` for the ten main primitives; `UI/Surfaces` becomes Card and Tabs stories; `ConfirmDialog` and `Notice` stories show each tone; the coverage check requires `component:`. Verify: `make ui-lint`, props table visible in `npm run build-storybook` output.
- [ ] 7.4 `workbench.test.ts` reads the inline `storySort` order from `preview.tsx` (design D3); retitle stray sections under `Screens/` and sentence-case every title; `make ui-baselines` writes the renamed stories' baselines. Verify: `npm test -- src/ui/workbench.test.ts`, visual gate shows no missing baseline.

## 8. Docs and rules

- [x] 8.1 Decision row for helper text (settings lead lines and row descriptions allowed, from the copy table, ≤90 chars); Patterns "Words on screen" and the interface guide say the same; AGENTS.md "The bar" links to it. Verify: `make docs-check`.
- [x] 8.2 Principles once in `design-system.md`; interface guide and AGENTS.md link to them. Process sections move to `docs/contributing/design-workbench.md`; Guide `PAGES` map and links updated. Verify: `npm test -- src/guide`, `make docs && make docs-check`.
- [x] 8.3 Pattern examples: the Close example uses `Dialog` (sheet) with no helper line; the tile pattern names a kit-level building block or says it is app-level. Verify: Guide → Patterns renders, a11y gate passes.
- [x] 8.4 Changelog fragment `changelog.d/Changed/design-system-consolidation.md`. Verify: `make check` changelog step.

## 9. Verification

- [ ] 9.1 `npm test`, `npm run build`, `make bundle-budget` and `make check` pass; before/after shots of the converged controls at 1280 and 390 px, light and dark, saved for the PR.

## Workflow follow-up

- Open the PR stacked on #3030 (design-guide); accept moved/changed baselines from the CI artifact after inspecting each diff.
- After merge, archive the change on `chore/archive-design-system-consolidation`.
