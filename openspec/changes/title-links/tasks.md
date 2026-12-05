## 0. Decision

- [ ] 0.1 The maintainer chooses option A, B or C (proposal), or closes this proposal

## 1. Title reader (option A)

- [ ] 1.1 `web/src/lib/titleLinks.ts`: split a title into text and links with the note link grammar; only http(s), mailto and allowed app links open; deny list and hidden characters (vitest `src/lib/titleLinks.test.ts`, shared app-link vectors)
- [ ] 1.2 Rows, cards, search results, Today's habit cards, the Habits screen and local notifications read a link as its text (vitest `src/app/taskRow.test.tsx`, `src/app/habits*.test.tsx`)
- [ ] 1.3 The task and habit pages show the text as a link; editing shows the source (vitest `src/app/task-detail/*.test.tsx`)
- [ ] 1.4 The row's link item takes the title's first openable link before link attachments (vitest `src/app/taskRow.test.tsx`)

## 2. Check

- [ ] 2.1 `npm test` and `npm run build` in web/, `make openspec-validate`, `make docs`
