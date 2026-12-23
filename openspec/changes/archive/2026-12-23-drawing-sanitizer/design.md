# Design: drawing sanitizer

## D1. Sanitize where the markup is made
`drawCode` returns the cleaned markup, so every caller (note, task notes, comments, public page, editor) gets it without a change of its own.

## D2. Allow-list per kind
Diagrams: SVG and SVG filters plus `style` (Mermaid scopes its styles to the diagram id) and `role`. Formulas: HTML, MathML and SVG plus `semantics`/`annotation`, so screen readers keep KaTeX's MathML. Both: `a`, `foreignObject`, `image`, `use`, frames, forms and `href`/`src` attributes are removed. Checked in Chromium on a flowchart, a sequence diagram, a pie, a Gantt chart and a formula: nothing they draw is removed.

## D3. Tests in happy-dom
happy-dom drops the first element DOMPurify returns and an SVG's children, so the unit tests run the real sanitizer behind a throwaway first element and, for diagrams, check what is removed.

Bundle: DOMPurify (~22 KB, ~8 KB gzip) joins the lazy drawing chunk; first load is unchanged.
