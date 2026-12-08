# Design

## Approach

Extend the existing sheet opener with optional project/section context and the trigger for focus return. Reset on close, navigation and ordinary opening; retain context for repeated adds. Record the opening address so upstream's Inbox-tab hold can navigate and open capture in the same render. Use the existing 768 px viewport query; keep desktop inline entry and the standalone component fallback.

Apply context to single and batch saves; an explicit different project clears the source section. Reuse existing ops, placement, reusable-list, Undo and overlay helpers. Keep upstream's Completed/request-status board restrictions, native-frame entry and project chips. The top phone input removal is already upstream and is not part of this diff.

## Constraints

No schema/API/dependency changes, expected material container-size or runtime-memory growth, new controls or shortcuts. The existing sheet stays within the interface budget: two chrome rows, seven task properties, six sidebar destinations and three scrollers. Ordinary web/server deployment and rollback; no migration or native release.

## Validation

Full `make check` passed: 12,612 web tests (four existing opt-in skips), 26 performance tests, 186 Obsidian tests and all Go/static/repository gates. Production build-output tests: 8/8. Bundle: 356.6/360 KB gzip entry, 622.9/712 KB first load. Focused capture/navigation suites and the live 8081 smoke test cover upstream's Inbox hold and native prefill as well as contextual capture.

Chromium checks passed for list/board destinations, offline capture/reconnect, No section, send without field focus, focus return and ordinary reopen. Before/after screenshots at 390/1280 px light/dark are in `dist/2105-review-20261208/{before,after}/` (local review artifacts). Contextual sheets have no serious/critical axe findings. The layout matrix has four desktop Hide sidebar 24×24 px target failures, reproduced identically on unchanged upstream; phone layouts pass. Real software-keyboard gestures remain available for manual review on 8081.
