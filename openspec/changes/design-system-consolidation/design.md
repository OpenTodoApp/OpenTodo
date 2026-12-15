# Design

## Context

See proposal.md for why. The kit lives in `web/src/ui` and is imported by screens only through `web/src/ui/index.ts` (`barrel.test.ts`). The token and style lint is `web/src/ui/tokens/lint.test.ts` with helpers in `styleLint.ts`; colours already read their values from the stylesheet in the workbench (`ui/foundations/tokens.tsx`, `useTokenValues`). Motion's ceiling is checked only in CSS (`ui/tokens/motion.test.ts`). The workbench order is `parameters.options.storySort` in `web/.storybook/preview.tsx`. This change sits on top of `design-guide` (draft #3030), which added the Guide and Proposals.

## Goals / Non-Goals

**Goals:** every value the workbench shows is true; one way to build each control, guarded by lint; one prop vocabulary; `web/src/ui` holds only the design system.

**Non-Goals:** new screens or layouts; generating the dark token blocks; renaming `testId` or placement props; any data or sync behaviour.

## Decisions

**D1. Foundations read the stylesheet at render time.** A `useCssVars(names)` helper (next to `useTokenValues`) reads computed custom properties from the story root; Type, Layout (spacing, radius, elevation), Motion, and the new Layers, Breakpoints, Focus, Safe areas and Page spacing stories list token *names* only and show the resolved value. Alternative considered: parse `index.css` at build time with `css.ts`. Rejected: computed values also reflect a theme's overrides (radius is themeable) and need no build step.

**D2. Props tables by naming the component.** Every `ui/**` story meta sets `component:`; the existing story-coverage check (`make check`: a component without a story fails) gains "and its meta names a component" for files under `web/src/ui` except foundations, Guide and Introduction. Each of Button, Input, Select, Switch, Checkbox, SegmentedControl, RadioGroup, Notice, Badge, StatusIndicator gets one `Playground` story driven by `args`, tagged `no-visual` (the matrix stories keep the baselines).

**D3. Navigation is checked by a test.** `web/src/ui/workbench.test.ts` reads every `*.stories.tsx` and `*.mdx` meta title, and fails on a first segment outside the `storySort` order list or on a title in CamelCase (`ActionMenu`: a component name, not a title). The order stays inline in `preview.tsx`, because Storybook reads `storySort` from the file's text and refuses an imported constant; the test reads it back from that file, so the two cannot disagree. Acronyms (`AI`) and proper nouns (`Inbox`) pass, since the rule only looks for a lower-case letter followed by a capital. Story ids change for renamed titles; `make ui-baselines` writes the new ids' images and the baselines workflow prunes the old ones after merge, rather than a rename script, because the Foundations pages change pixels anyway.

**D4. Docs split by audience.** `docs/design-system.md` keeps Principles, Tokens, Typeface, Building blocks. "The workbench", "Proposing a design", "Checks", "Updating baselines" and "The interface audit" move to `docs/contributing/design-workbench.md`; links and the Guide's `PAGES` map follow. The principles are the design system's five; the interface guide's ten rules stay (they are the enforceable layout rules) and link to them; AGENTS.md "The bar" keeps its one paragraph and links too. The helper-text decision is a row in `design-decisions.md` and a sentence in the Patterns "Words on screen" entry (user's choice: allow narrowly).

**D5. SegmentedControl absorbs the copies.** It gains `layout: 'inline' | 'stacked'` (icon over word, for `DisplayChoice`) and an optional `size`. Its selected look is kept: the surface fill on the sunken track (its `shadow-1` draws nothing today, so dropping it in D9 changes no pixel). `AppearanceSection`'s accent-filled segment, `ThemeRow`'s tab row and `BarParts`' copy are replaced. The look change on those four is a small fix: before/after shots in the PR, no proposal.

**D6. Field, notice, error and empty state swaps are mechanical, then locked.** `<input className="ui-input …">` → `Input` (same for select/textarea), keeping extra classes through `className`. `Notice` gains `className` and `flush` (no radius, for a banner across the top). Hand-made red lines → `ErrorText`; plain empty texts → `EmptyState`. A lint rule forbids `ui-input` outside `web/src/ui`; a second one flags a `div` whose class list contains both a warning/danger soft fill and a border token (the hand-made notice signature).

**D7. Link button.** `Button variant="link"`: accent text, no padding box, underline on hover, the token focus ring, inherits the font size. `EmptyState` and `LearnMore` use it. A lint rule flags a `button` with `underline` or `text-accent` in its class list outside `web/src/ui`.

**D8. Menus.** `ui/Menu.tsx` is renamed `MenuItem.tsx` (exports unchanged). The overlay `Menu`'s `kind` becomes required. Menus composed from `Menu kind="menu"` and `MenuItem` stay as they are: on inspection none rebuilds a menu (each uses the shared trigger, panel, items and keys), so `Menu` is the composable form and `ActionMenu` the data-driven one with confirmations and pickers; the object menus of the interface guide already come from `objectMenu`. Moving the 63 composed menus would be churn without a change a person sees. With the kind required, only two tests had relied on the default. `TaskDialog` renders `Dialog` with a new `placement="page"` (the task page's width and height, no title bar: the content has its own Close) and drops its own portal, backdrop, exit and focus code.

**D9. Tokens.** `--shadow-1` and every `shadow-1` class go; elevation is two steps, renamed in the story only (the classes `shadow-2`/`shadow-3` stay, so no churn). Measures are Tailwind container tokens (`--container-narrow: 42rem` = the form page, `--container-reading: 48rem`, `--container-wide: 60rem`, `--container-text: 72ch`), so the utilities are `max-w-narrow|reading|wide|text`; each arbitrary width maps to the nearest measure or a step of the named scale (`max-w-5xl`, `max-w-6xl`, `max-w-48`…); the visible change is ≤2 rem. Percent, `calc()` and `min()` widths are layout and stay. Radii of 1–4 px become `--radius-mark: 2px` (bars, cells, diamonds) and `--radius-box: 4px` (16 px tick boxes). The rule covers arbitrary `max-w-[<length>]`, `rounded-[…]` and `leading-[…]`; `text-[…]` and `z-[…]` already had rules. Notes headings use `--text-h1/h2/h3` and `--text-prose`. `DEFAULT_RADIUS`, `LIGHT_BAR` and `HUE_NAMES`/`HUES` get one definition each, and a test compares the remaining copies to the resolved CSS. `notYetMigrated.ts`, `REDESIGN_ALLOW_LIST`, `NOT_YET_MIGRATED` and their tests are deleted.

**D10. Script motion.** `lib/motion.ts` exports `motionMs('ui'|'emphasis'|'moment')`, reading the CSS token once (zero under no-motion). The flash in `reuseList.ts` becomes a 400 ms moment; `RowSwipe` and `ResurfaceView` use the helper. `motion.test.ts` greps `.animate(` and `setTimeout` paired with animation for numeric literals in `web/src/{app,ui,phone,page}`.

**D11. Prop renames in one pass, typed.** Renames are done with TypeScript's help (rename the prop type, fix every error): StatusIndicator tones, `Badge.tone`→`look`, `MenuItem danger` stays, `ActionItem.tone:'danger'`→`danger: true`, `ConfirmDialog.tone`→`danger`, `ConfirmDialog.onCancel`→`onClose`, `AccentPicker.onDone`→`onClose`, `SegmentedControl` and `Tabs` options `{id}`→`{value}`, `TruncatedText.elRef` and `Tabs.rowRef`→`ref`, `forwardRef` wrappers → `ref` prop (React 19). `Badge` drops `title` for the `Tooltip`. Persisted data never holds these names (checked: tones are UI-only), so no migration.

**D12. Moving editors out of `ui/`.** `ThemeList`, `themeKit(Lazy)`, `ColourField`, `TokenRow`, `ContrastBadge`, `AccentPicker(Lazy)` → `web/src/app/themes/`; `RoutineWords` → `web/src/app/routines/`; `scrollTop` → `web/src/lib/`. Their stories move with them under `Settings/App/Theme kit/*` (not under `Theme editor`, which is itself a story and cannot also be a group) and `Screens/Routine words`. The barrel drops them and gains `ACCENT_SWATCHES`, which the moved pickers read. `ReadAs` stays exported: twenty screens use it to give a chip its spoken name, so it is a primitive, not an internal. The lint that keeps app imports out of `ui/` is unchanged and now passes with fewer exceptions.

### Interface budget

No chrome row, task property, sidebar destination or scroll region is added; controls are swapped in place. No proposal stories: no new screen, pattern or layout (`design-patterns.md` entries used: "The control for a setting", "Words on screen").

### Data model, size and memory

No data model change, no op field touched. No dependency. Bundle: neutral to smaller (four segmented controls and a dialog removed).

## Risks / Trade-offs

- [Large mechanical diff hides a behaviour change] → one commit per group (tokens, lint, fields, notices, menus, props, moves, workbench, docs); `npm test`, `make check` and the visual gate after each.
- [Renamed story ids lose their baselines] → baselines are moved by id map, not re-shot; any remaining diff is inspected before acceptance.
- [Visible change on converging controls] → limited to the selected segment, warning boxes, error lines and text links; before/after shots at 1280 and 390 px, light and dark, in the PR.
- [Lint heuristics for hand-made notices and links give false positives] → each rule accepts a one-line opt-out with a reason, as the existing `style-lint-allow` does.
- [Stacked on the draft #3030] → this branch merges main and #3030's branch; if #3030 changes, rebase.
