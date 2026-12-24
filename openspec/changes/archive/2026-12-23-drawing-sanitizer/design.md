# Design: drawing sanitizer

## D1. Sanitize where the markup is made
`drawCode` returns the cleaned markup, so every caller (note, task notes, comments, public page, editor) gets it without a change of its own.

## D2. Allow-list per kind
Both kinds: HTML, MathML, SVG and SVG filters, plus `semantics`/`annotation` (screen readers keep KaTeX's MathML) and `role`; `a`, `img`, `image`, `use`, media, frames, forms and `href`/`src` attributes are removed. Diagrams also keep `style` (Mermaid scopes it to the diagram id) and HTML inside `foreignObject` only, where the user-journey diagram and math labels put their text. Checked in Chromium on every diagram type Mermaid 12.3 draws (flowchart, sequence with math, class, state, ER, journey, Gantt, pie, C4, timeline, mindmap, git graph, quadrant, XY, Sankey, block, kanban, requirement, architecture) and a formula: nothing they draw is removed.

## D2c. CSS fetches nothing
DOMPurify does not read CSS, and state, class and block diagrams let `style X fill:url(...)` through to attributes and `<style>`. A hook turns every `url()` that is not `url(#…)`, every `@import` and `image-set()` into nothing, in any attribute and in `<style>`; Mermaid's arrowheads and gradients use `url(#…)` and stay. Checked in Chromium: no request leaves.

## D2b. No CSS from the diagram source
Mermaid's own CSS filter only balances braces, so a `%%{init}%%` line could bring rules with `url()`. `secure` lists `themeCSS`, `themeVariables`, `theme`, fonts, `htmlLabels` and `flowchart`, so only `drawCode` sets them. Checked in Chromium: without the list a `themeCSS` `url()` reaches the markup, with it nothing does.

## D3. Tests in happy-dom
happy-dom drops the first element DOMPurify returns and an SVG's children, so the unit tests run the real sanitizer behind a throwaway first element and, for diagrams, check what is removed.

Bundle: DOMPurify (~22 KB, ~8 KB gzip) joins the lazy drawing chunk; first load is unchanged.
