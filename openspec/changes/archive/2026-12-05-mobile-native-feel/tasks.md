## 1. The plan

- [x] 1.1 Proposal, design (order, rules, per-step table, measure of success) and the device check requirement
- [x] 1.2 One OpenSpec change per step, each with proposal, design, delta specs and tasks; `openspec validate --strict` passes for all

## 2. The steps (each applied and archived on its own)

Phase 1:
- [x] 2.1 `press-feedback-delay`
- [x] 2.2 `touch-input-mode`
- [x] 2.3 `row-lift-overscroll`
- [x] 2.4 `haptic-kinds`
- [x] 2.5 `status-bar-scroll-top`

Phase 2:
- [x] 2.6 `page-transitions`
- [x] 2.7 `swipe-back-follows` (after 2.6)
- [x] 2.8 `ios-keyboard-bar`

Phase 3:
- [x] 2.9 `focus-live-activity` (existing change): moved to the umbrella `native-surfaces` (design D13), which tracks it from here

Phase 4:
- [x] 2.10 `tablet-layouts` (audit first)
- [x] 2.11 `tablet-shells`: moved to the umbrella `native-surfaces` (phases 4 and 5, design D13), which tracks it from here

## 3. Success

- [x] 3.1 Moved to `native-surfaces` design D12 and its tasks 6.4, 8.5 and 10.3: The tester script and today's ratings recorded in `mobile/AUDIT.md` before phase 1 ships
- [x] 3.2 Moved to `native-surfaces` design D12: The same testers re-run the script after phase 2 and after phase 4; results recorded; the plan is archived when the ratings meet D4
