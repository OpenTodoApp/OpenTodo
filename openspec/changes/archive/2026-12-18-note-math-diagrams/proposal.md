# Proposal

## Why

People who study, teach or work in tech write formulas and small diagrams in their notes. Today a note can only hold them as plain code, so `a^2 + b^2 = c^2` or a flow of four steps stays text to decode. Self-hosted note apps people compare OpenTodo with draw both. pixari asked for notes that are "awesome"; this is the first of six note features chosen on 2026-12-18.

## What Changes

- A fenced code block whose language is `math` (also `latex` or `tex`) shows the formula drawn, in display style, under its source.
- A fenced code block whose language is `mermaid` shows the diagram drawn (flowcharts, sequences, Gantt charts and the other Mermaid kinds).
- In the editor the drawing sits below the block; the source stays editable above it, so writing and reading are the same block. In rendered Markdown (a note read, a comment, a public note page) the drawing replaces the source, and Copy still copies the source.
- Two slash commands, **Formula** and **Diagram**, insert such a block with a short example.
- A formula or diagram that cannot be drawn shows one line saying so, and the source stays.
- The drawing code is two lazy chunks loaded only when a note shows such a block; the first load does not grow.
- Inline formulas between `$` signs are out of scope: `$` is common in prices and would turn sentences into math.

## Capabilities

### Modified Capabilities

- `rich-text-editing`: new requirement "Formulas and diagrams in notes".

## Impact

- `web/src/app/CodeBlock.tsx`, `web/src/app/editorCode.tsx`, a new lazy `web/src/app/CodeDrawing.tsx` with `web/src/lib/drawCode.ts`, `web/src/app/editorCommands.ts`, styles, locales, stories, tests, `docs/` guide.
- Dependencies: `katex` (MIT, no network) and `mermaid` (MIT, no network, rendered with `securityLevel: 'strict'`), both lazy chunks.
- No op, route, setting or data change: the source is the Markdown already stored.
- Advances ROADMAP "Notes" (richer writing).
