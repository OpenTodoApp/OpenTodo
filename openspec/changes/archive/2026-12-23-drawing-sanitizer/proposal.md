# Drawing sanitizer

## Why

Formulas and diagrams are inserted as markup that KaTeX and Mermaid write, and each library filters its own output (`trust: false`, Mermaid's strict mode). The page then depends on two libraries' filtering alone, on content that can come from a shared or published note. One more independent pass, with a short allow-list, keeps that markup inert whatever a future library version lets through.

## What Changes

- Both drawings pass through DOMPurify before they reach the page: SVG (and its filters) for diagrams, HTML, MathML and SVG for formulas; no links, frames, forms, `foreignObject`, external images or event handlers.
- DOMPurify is already in the lockfile as a Mermaid dependency (3.x, MPL-2.0 OR Apache-2.0); `web/package.json` now names it at the version already locked (3.5.1, published 2026-12-02, no install script). It is loaded with the drawing libraries, so first load is unchanged.

Unchanged: what a formula or diagram looks like; the Copy control; previews.

## Capabilities

### Modified Capabilities
- `rich-text-editing`: drawn markup holds nothing active.

## Impact

`web/src/lib/drawCode.ts` and its tests; `web/package.json` (no new package in the lockfile). No server, op or data change.
