# Tasks

## 1. Lines

- [ ] 1.1 `lib/blockRef.ts`: lines of a note, a line by mark, a new mark written into the Markdown; `sectionOf` reads `^id`. Verify: `npx vitest run src/lib/blockRef.test.ts`.
- [ ] 1.2 The mark hidden in rendered Markdown and in the editor (`lib/editorBlockIds.ts`), with the line's anchor.
- [ ] 1.3 **Lines** in the `[[` and `![[` pickers; choosing one writes the mark and inserts the link or embed.
- [ ] 1.4 The link reads "Title › first words" and opens the note on the line; the embed shows one line.

## 2. Look, docs, release

- [ ] 2.1 Shots at 1280 and 390, light and dark.
- [ ] 2.2 Guide text in `docs/`; `make docs` and `make docs-check`.
- [ ] 2.3 Changelog fragment `changelog.d/Added/note-block-refs.md`; `make bundle-budget`; `make check`.
