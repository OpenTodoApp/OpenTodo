# Tasks

## 1. Drawing

- [x] 1.1 `lib/drawCode.ts`: `drawKind(lang)`, lazy `drawMath` (KaTeX) and `drawDiagram` (Mermaid, strict, app theme). Verify: `npx vitest run src/lib/drawCode.test.ts`.
- [x] 1.2 `app/CodeDrawing.tsx`: the drawing with its failure line. `CodeBlock` shows it in place of the source for math and mermaid blocks. Verify: `npx vitest run src/app/codeDrawing.test.tsx`.
- [x] 1.3 Editor node view shows the drawing under the source, redrawn after a pause. Verify: `npx vitest run src/app/editorCode.test.tsx`.
- [x] 1.4 Slash commands Formula and Diagram. Verify: `npx vitest run src/app/editorDrawingCommands.test.ts`.

## 2. Look, docs, release

- [x] 2.1 Before/after shots of a note with a formula and a diagram at 1280 and 390, light and dark (no new story: the drawing lives inside the existing code block stories' component).
- [x] 2.2 Guide text in `docs/` for formulas and diagrams; `make docs` and `make docs-check`.
- [x] 2.3 Changelog fragment `changelog.d/Added/note-math-diagrams.md`; `make bundle-budget`; `make check`.
