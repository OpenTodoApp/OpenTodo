## Implementation

- [x] Share the existing note title and body editors and wire in-place editing, explicit full-note navigation, read-only access, focus and gesture/shortcut guards; verify with Resurface tests.
- [x] Keep the queue and Weekly review count/step stable during edits; verify with a review integration regression test.
- [x] Update the guide, changelog, and roadmap; run make docs and make docs-check.
- [ ] Verify with web tests and build, make check, and before/after preview shots at 1280 and 390 px in light and dark.

- [x] Bound the body to the available space, keeping the title, decisions and review navigation outside its scroll region in both modes; verify long and short notes and a short viewport.

- [x] Match the reading and editing title/body layout, move editor controls outside the prose, preserve scroll/caret, and keep focus clearance from scrolling the hidden portion of the editor.

## Verification status

The focused note and review tests pass, as do the production build, typecheck, web/UI lint, translation, docs and strict OpenSpec checks. The full web run had one Calendar filter assertion fail, which passed on an isolated retry. The baseline and changed builds are both just over the existing 600 KiB first-load budget. The click-away and corner-icon refinement passed all 26 targeted Resurface and Weekly review tests, production build, targeted ESLint, UI check and docs check. The actual local app was visually inspected at 1280 and 390 px in light and dark, including the Markdown heading, Open note icon, click-away and link dialog. The standard automated screenshot workflow is unavailable because its Playwright dependency is missing; full `make check` and archived before/after screenshot files remain unverified.

The scroll and focus refinement passed 52 focused tests (including the note editor, review, proposals and focus clearance), production web/server build and docs checks. Live preview at 1280 × 800 and 390 × 844 in light and dark showed the decisions and navigation outside the note body; on a 390 × 500 viewport the page scrolls instead. The title and visible paragraph/heading positions matched before and after focus at both normal viewport sizes, and a scrolled note retained its offset and clicked caret. Automated screenshot capture still lacks Playwright.

The common text-gutter refinement passed all 26 focused Resurface and Weekly review tests, targeted ESLint, docs checks and the production build. In the dark-theme local app at 390 and 1280 px, measured title, metadata, paragraphs and headings shared the same left edge in reading, title-focused and body-focused modes; the decision row and footer remained stationary.

The short-note vertical-shift fix removes trailing sibling margins in the inline editor (hidden picker and empty error nodes). The 26 focused tests, targeted ESLint and production build passed. In the live app, the short note's heading, list, scroll region, decision bar and footer had identical y coordinates and heights in reading, title-focused, body-focused and dismissed states, at 1280 and 390 px in light and dark.

The draft PR was prepared against upstream main (7e7648647), retaining the newer Notes Sheets title treatment and footer formatting bar. On that base, 96 focused tests, TypeScript, targeted ESLint, docs checks, translation checks, and the production web build passed with the existing local dependency installation. First-load size was 613.6 KiB versus 613.5 KiB for main with those same dependencies; both exceed the 611 KiB gate. The latest Go server build is blocked by the read-only module cache (new upstream dependency versions), so the rebased visual comparison and full `make check` remain pending. Earlier live preview verification applies to the original implementation.


The rebased production builds now pass with the locked dependency installation and writable Go cache. The first-load bundle is 610.8 KiB gzip (main: 610.7 KiB; limit: 611 KiB). The full local web run passed 14,667 tests with one failing sidebar CSS selector assertion; the scoped reveal override was moved after the shared rule, and all 39 focused Resurface, review and sidebar tests now pass, including a new regression for legacy Markdown note loading. The local Go suite's websign HTTP test fails identically on unchanged upstream and this branch (unexpected EOF); the initial staticcheck attempt could not write its cache. The full check is therefore not marked complete pending CI.

Actual server previews of upstream and the PR at 1280 and 390 px in both themes are attached to PR #4002 (11 screenshots). Long-note controls stayed in view, and matched measurements before and after focus confirmed unchanged body, title, list, decisions and footer geometry. The short-note reading, body and title focus states were also measured at 1280 px. Cold mobile legacy-note activation briefly showed an empty editor before the document fold arrived; the reading preview now remains during the local fold, and the rebuilt light mobile preview confirmed unchanged body/decision/footer dimensions before, during, and after activation. The upstream dark desktop screenshot is 720 px tall; the other desktop screenshots are 800 px and mobile is 844 px.
