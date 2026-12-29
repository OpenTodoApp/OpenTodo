## 1. Design

- [x] 1.1 Workbench proposal `Proposals/repeat-rule-pickers`, A/B/C at 1280 and 390 px light and dark (`make proposal-shots NAME=repeat-rule-pickers`)
- [x] 1.2 Maintainer's choice: B · Sentence (Factory OT-1478)

## 2. Build

- [x] 2.1 Choices ↔ rule (`npx vitest run src/lib/repeatPick.test.ts`)
- [x] 2.2 The sentence in Custom…, Type a rule instead, words line hidden while it shows (`npx vitest run src/app/task-detail/whenControl.test.tsx`)
- [x] 2.3 Messages in every catalogue (`make i18n-check`)

## 3. Docs and checks

- [x] 3.1 `docs/recurring-and-reminders.md`, `docs/repeat-rules.md`, decision row, `changelog.d/Added/repeat-rule-pickers.md`; `make docs`
- [x] 3.2 Before/after shots at 1280 and 390 px light and dark; `npm test`, `make openspec-validate`
