# Tasks

## 1. Total kept days

- [x] 1.1 Show the habit's total kept days as a **Total** tile on its page, counting done, tiny and partial days and not skipped or open records (vitest `src/app/habits/habitBoard.test.tsx`)
- [x] 1.2 Name the note list **Check-ins with a note** with its count label (vitest `src/app/habits/habitNotes.test.tsx`)

## 2. Docs and catalogs

- [x] 2.1 Update `docs/habits.md`, `docs/habit-days.md`, the message catalogs and the changelog fragment; verify with `node scripts/i18n-check.mjs` and `npm run docs:check` in `web/`

## 3. Check

- [ ] 3.1 Run `npm test` and `npm run build` in `web/`, `node scripts/i18n-check.mjs`, and `make openspec-validate`
