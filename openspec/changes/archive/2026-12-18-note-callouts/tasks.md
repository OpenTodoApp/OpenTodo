# Tasks

## 1. Callouts

- [x] 1.1 `lib/callout.ts` (kinds, marker), `app/Callout.tsx`, rendered Markdown draws callouts; the writer keeps `[!KIND]`. Verify: `npx vitest run src/lib/callout.test.ts src/lib/richtextMarkdown.test.ts`.
- [x] 1.2 Editor decorations and the slash commands Callout, Tip, Warning. Verify: `npx vitest run src/lib/editorCallouts.test.ts src/app/editorDrawingCommands.test.ts`.

## 2. Print and download

- [x] 2.1 `app/notes/noteExport.ts`, Print… and Download as Markdown in the open note's menu, print styles. Verify: `npx vitest run src/app/notes/noteExport.test.ts`.

## 3. Look, docs, release

- [x] 3.1 Shots of callouts at 1280 and 390, light and dark, and of a printed note.
- [x] 3.2 Guide text in `docs/`; `make docs` and `make docs-check`.
- [x] 3.3 Changelog fragment `changelog.d/Added/note-callouts.md`; `make bundle-budget`; `make check`.
