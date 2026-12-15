---
name: ui
description: The loop for any change a person sees in the web app (web/src/app, web/src/phone, web/src/ui, index.css, locales): read the rules, run the app with realistic data, look at the screens at desktop and phone widths in light and dark, get an independent review, and run the UI gates. Use it when designing, building, fixing or reviewing a screen, and when asked to run, open, screenshot or judge the app's interface.
---

# The UI loop

The bar: as good as Linear or Apple Notes. Simple purpose, simple design. Cut taglines, helper text and secondary labels; if a screen needs them to make sense, fix the layout.

## 1. Know the rules before you draw

- `docs/interface-guide.md`: the ten rules, page template, columns, phone, task page, settings, rows, copy.
- `docs/design-system.md`: tokens and primitives. Import primitives from `web/src/ui` (the barrel), never hand-make one.
- `docs/design-patterns.md`: which pattern for a recurring choice (rows or tiles, the control for a setting, Close or Done, sidebar top or footer). `docs/design-decisions.md`: what the maintainer already decided; never reopen a row there without saying which one.
- `web/src/app/budget.json`: the interface budget (scroll regions, chrome rows, task properties, sidebar destinations). A change that needs more gets a menu, chip or preference, not another row.
- The behaviour contract is the OpenSpec spec of the screen (`openspec/specs/<capability>/spec.md`); a behaviour change starts as an OpenSpec change.

## 1b. Propose before you build

A new screen or pattern, or a new layout for a screen, is drawn before it is built (`docs/contributing/design-workbench.md#proposing-a-design`):

1. Draw each alternative as a story in `web/src/proposals/<change>.stories.tsx` (title `Proposals/<change>`, meta `tags: ['no-visual']`), with primitives from `web/src/ui` and fixture data. Copy `example.stories.tsx`.
2. `make proposal-shots NAME=<change>` writes them at 1280 and 390 px, light and dark, to `shots/proposals/<change>/`. Look at each, fix what breaks a rule, then show them to the maintainer with a decision card, one option per story, and wait for the choice.
3. Name the stories in the change's `design.md`. After the choice, add a row to `docs/design-decisions.md` and, if it recurs, an entry to `docs/design-patterns.md`. Delete the proposal file when the change is archived.

A small fix (a label, an alignment) skips this step: before and after shots in the pull request are enough.

## 2. See it

The app has to be seen, not imagined. Build once, then keep a preview running:

```sh
make preview            # builds, seeds, serves http://127.0.0.1:8090 until stopped (run in the background)
make shots SCREENS=today,inbox:task-detail,/settings/you   # PNGs in shots/
make shots LIST=1       # every screen name and its overlays
```

- Defaults: 1280 and 390 px, light and dark. `WIDTHS=360,768,1280`, `THEMES=dark`, `FULL=1` for the whole page.
- After a code change, rebuild (`make build`) and restart the preview: it serves the embedded build, not your source.
- Shoot **before** you change anything (`OUT=shots/before`), and after (`OUT=shots/after`). Look at every image with Read. Check each against the rules, as a picky designer would: alignment with the column, one title size, nothing between header and list, no truncation, no empty rows, no second scroller, contrast in dark, tap targets on the phone.
- For one component, Storybook is faster: `make storybook` (port 6006), stories next to the component.

## 3. Get an independent review

Spawn the `ui-reviewer` agent with the after-shots (and before-shots), the screens' names and one sentence on the intent. Do not send your reasoning or the diff: it judges what a person sees. Fix what it finds, shoot again.

## 4. Gates

- `make ui-lint` (story coverage, icons, copy, RTL, i18n) and `cd web && npm test -- src/ui/tokens` (token lint).
- A new or changed component needs its story; a core screen needs its story at 375 and 1280.
- Before the pull request: `make check`. Heavier, when the change moves layout: `ENGINES=chromium make layout-check`, `make ux-audit ONLY=<ids>`.
- In the pull request: the before/after shots of each changed screen at 1280 and 390, light and dark.

## Not available in a cloud session

Docker (`make ui-baselines` regenerates visual baselines: CI does it), WebKit, real phones and the native shells. Say so instead of guessing what Safari or iOS shows.
