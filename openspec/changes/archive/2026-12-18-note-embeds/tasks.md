# Tasks

## 1. Embeds

- [x] 1.1 The embed line in rendered Markdown and in the editor's Markdown, and the link mark's `embed` attribute kept by the document. Verify: `npx vitest run src/lib/noteEmbeds.test.ts`.
- [x] 1.2 `lib/noteSection.ts` and `app/NoteEmbed.tsx` (whole note, section, muted, bounded). Verify: `npx vitest run src/lib/noteSection.test.ts src/app/noteEmbed.test.tsx`.
- [x] 1.3 `![[` and **Embed note…** in the editor; the node view with the section menu.

## 2. Look, docs, release

- [x] 2.1 Shots of an embed at 1280 and 390, light and dark.
- [x] 2.2 Guide text in `docs/`; `make docs` and `make docs-check`.
- [x] 2.3 Changelog fragment `changelog.d/Added/note-embeds.md`; `make bundle-budget`; `make check`.
