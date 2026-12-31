## 1. The bar (pull request 1)

- [ ] 1.1 TaskListView and the quick add: the bar at the bottom from 768 px, the list's end room, selection bar and toasts; verify with the quick add and list tests in web/ and `make shots SCREENS=today,project,inbox` at 1280 and 390
- [ ] 1.2 anchored.ts and TokenSuggest: every bar choice above the bar at its left edge, no flip, no page scroll, nothing highlighted until arrows or pointer; verify with unit tests and the a11y tour
- [ ] 1.3 Where a new task went: the row's glow and reveal above the bar, toasts above the bar; verify with a unit test and reduced motion
- [ ] 1.4 The bar's look in index.css (pill shape, focus edge, project tint), Storybook stories for the bar and its open choices, light and dark; verify with `make ui-lint` and the visual baselines

## 2. Suggestions (pull request 2)

- [ ] 2.1 lib: suggestions from the open tasks (project, label, person), on the device; verify with unit tests
- [ ] 2.2 "with" and "waiting for" in the parser's 15 languages, the day from similar tasks; verify with unit tests in English, Italian and German
- [ ] 2.3 The pills over the bar, Tab, live region; verify with component tests and the a11y tour

## 3. Close

- [ ] 3.1 Design decision row, changelog fragment, docs for adding a task; verify with `make docs-check` and `make check`
