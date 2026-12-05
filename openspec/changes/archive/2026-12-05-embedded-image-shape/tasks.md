# Tasks

## 1. Web app

- [x] 1.1 `EmbeddedImage` in `web/src/app/Markdown.tsx` drops the fixed `max-h-96` for `h-auto max-w-full`. Verify: `npx vitest run src/app/embeddedImage.test.tsx` ("keeps its shape" fails without the change), `npm run typecheck`, `npm run lint`.
- [x] 1.2 Look at it: a 1170 × 2532 px screenshot pasted into a task's notes on the seeded preview, at 1280 and 390 px in light and dark. Verify: before 177 × 384 px in a 604 px column at both widths; after 532 × 1151 px at 1280 (the text width) and 316 × 684 px at 390, aspect ratio 0.462 throughout.

## 2. Docs and release

- [x] 2.1 `docs/formatting.md` (Images). Verify: `make docs`, `make docs-check`.
- [x] 2.2 Changelog fragment `changelog.d/Fixed/embedded-image-shape.md`.
