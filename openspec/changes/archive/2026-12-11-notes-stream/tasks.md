# Tasks

## 1. Mode

- [x] 1.1 `?view=stream` in `router.ts` and the stored mode; `modeOf` in `NotesPage.tsx` (Stream by default below the desktop header width). Verified by `notesStream.test.tsx` ("a phone opens Notes in the Stream") and `notesGraph.test.tsx`.
- [x] 1.2 Three-way switch and `v` cycling. Verified by `npm test` in `web/` and the story `notesGraph.stories.tsx`.

## 2. Composer

- [x] 2.1 `lib/noteCapture.ts` reads `#project` and `@label`. Verified by `noteCapture.test.ts`.
- [x] 2.2 `StreamComposer`: grows with text, chips with Dismiss, Save, Cmd/Ctrl+Enter saves with Undo, Esc keeps the draft. Verified by `notesStream.test.tsx`.

## 3. Entries

- [x] 3.1 `StreamView`, `StreamEntry`, `StreamDay`: day groups, 8 lines and Show more, meta line, Pin and menu, opening like a row. Verified by `notesStream.test.tsx` and shots at 1280 and 390 in light and dark.

## 4. First line

- [x] 4.1 `firstLineOf` in `NoteRow`, the Notes sidebar and the palette. Verified by `noteCapture.test.ts`.

## 5. Finish

- [x] 5.1 Strings in every catalog (`make i18n-check`); `make docs`; changelog `changelog.d/Added/notes-stream.md`; ROADMAP row.
- [x] 5.2 `make check`.
