# Design

## D1: Fenced blocks, not new nodes

A formula or diagram is a fenced code block with the language `math`, `latex`, `tex` or `mermaid`. The document schema, the op log, the Markdown projection, exports, the vault, the CLI and MCP see the same text as today, and the same note reads well in Obsidian, GitHub and any Markdown viewer. No data model impact.

## D2: Source above, drawing below in the editor

The editor keeps the code block's node view (editorCode) and adds an uneditable drawing under the `pre`. Typing updates the drawing after a 300 ms pause. The drawing is outside the content DOM like the Copy bar, so ProseMirror never writes into it.

In rendered Markdown (CodeBlock) the drawing replaces the source; Copy copies the source.

## D3: Lazy and safe

`katex` and `mermaid` are dynamic imports in `lib/drawCode.ts`, loaded on the first block that needs them. KaTeX renders with `throwOnError: false`, `trust: false`; Mermaid with `startOnLoad: false`, `securityLevel: 'strict'` (its own DOMPurify pass), `htmlLabels: false` and the app's light or dark theme. Neither makes network requests; KaTeX fonts are bundled and served by the app (CSP `font-src 'self'`). Expected effect: no change to first load; lazy chunks of about 90 KB (KaTeX, gzip) and the Mermaid chunks for the kinds used; no server image or memory change.

## D4: Failure

A source that does not parse shows "Could not draw this formula" or "Could not draw this diagram" under the block, in the muted text style, and keeps the source visible in rendered Markdown too.

## Interface budget

No new chrome, row, scroller or shortcut. Two slash commands join the existing menu.
