# Tasks

This is an umbrella change. Its own tasks are planning, docs and checks. Each step is a separate change with its own tasks, applied and archived on its own. A step's box is ticked here when that change is archived. Docs tasks are verified by `make docs` and `make docs-check`. Planning tasks are verified by `make openspec-validate`.

## 1. The plan (phase 0)

- [x] 1.1 Proposal, design (architecture, rules, native set and promotion rule, watches, calendar, harmonization map, measure of success) and the shared requirements of `native-surfaces`. Verified by `npx @fission-ai/openspec@1.13.2 validate native-surfaces --strict`.
- [x] 1.2 Full change folders for phases 1 and 2: `bridge-contract`, `native-kit`, `native-chrome-android`, `native-today-android`. Verified by `make openspec-validate`.
- [x] 1.3 `ROADMAP.md`: the milestone "Native surfaces" with every step of D9, linked where a folder exists. Verified by `make docs` and the roadmap page listing the steps as planned.

## 2. Harmonize what exists (phase 0)

- [x] 2.1 `mobile-native-feel`: tick 2.4 to 2.8 and 2.10 (their changes are archived), move 2.9 and 2.11 to this plan with a line pointing here, and record that D12 replaces its measure of success. Then archive it. Verified by `make openspec-validate` and the change appearing under `openspec/changes/archive/`.
- [x] 2.2 `tablet-shells` and `focus-live-activity`: their proposals say they are steps of `native-surfaces` (phases 4 and 5, and the sweep). Verified by reading both proposals and `make openspec-validate`.
- [x] 2.3 `apple-shortcuts`: its out-of-scope lines name `app-intents-engine` and `watch-companion-ios`. Verified by `make openspec-validate`.
- [x] 2.4 Remove the stale mentions of the paused React Native app (`mobile-native-feel` proposal "Out of scope", any `native-app-*` reference in `docs/` and `mobile/`). Verified by `grep -rn "React Native" docs mobile openspec/changes --include=*.md` listing only archive entries and this plan's history.
- [x] 2.5 `mobile/README.md`: an "Architecture" section with D1's diagram, what belongs in the engine, a surface and the shell, and the rule "no task semantics in Swift or Kotlin". Verified by `make docs-check`.
- [x] 2.6 `AGENTS.md`: one line under "On every change" pointing to that section for any work in `mobile/`. Verified by `make repo-check`.
- [x] 2.7 `mobile/AUDIT.md`: the plan's header (shells plus native surfaces, not shells only), D12's extended tester script, and the hardware column in the device check table. Verified by `make docs-check`.
- [x] 2.8 `docs/contributing/openspec.md`: umbrella changes and rolling-wave planning in two sentences. Verified by `make docs-check`.

## 3. Device sweep (phase 0, on the owner's iPhone and Android phones)

- [x] 3.1 Collect every open device-run task of the mobile changes listed in design D13 into one table in `mobile/AUDIT.md` ("Sweep 2026-12"), with the change, the task, the device needed and the time it takes. Verified by the table listing each open `- [ ]` that names a device, emulator or owner review.
- [ ] 3.2 Run the rows that need an iPhone or an Android phone in one session. Record the result and the device, and tick the task in its change. Verified by the sweep table having a result in every iPhone and Android row.
- [ ] 3.3 Rows that need hardware the project does not have (iPad, Android tablet, foldable, watch) are recorded as "not run: no hardware", with the change that will run them (`tablet-shells`, `native-tablet-*`, the companions). Verified by no row left without a result or a reason.
- [ ] 3.4 Archive each change whose last open tasks were the sweep's. Verified by `make openspec-validate` and the roadmap page showing them shipped.

## 4. Phase 1: foundations

- [ ] 4.1 `bridge-contract` archived. Verified by its tasks and M1's first half: the v1 payloads come from the schema and the apps behave as before.
- [x] 4.2 `native-kit` archived. Verified by M1's second half: the component screenshots in CI for Compose and SwiftUI, and the APK size recorded.

## 5. Phase 2: the Android frame and Today

- [x] 5.1 `native-chrome-android` archived. Verified by its device check on both Android phones.
- [x] 5.2 `native-today-android` archived. Verified by its device check and the cold-start and scroll budgets in its design.
- [x] 5.3 Milestone M2 in a release: Native screens (beta) on Android. Verified by the release notes naming it and the setting appearing in the Play internal track build.

## 6. Phase 3: the Android daily set

- [x] 6.1 Write `native-lists-android` and `native-quick-add` from design D9 and what phase 2 taught. Verified by `make openspec-validate`.
- [x] 6.2 `native-lists-android` archived. Verified by its device check.
- [x] 6.3 `native-quick-add` (Android half) done. Verified by its device check.
- [ ] 6.4 First tester round with D12's script on Android. Ratings recorded in `mobile/AUDIT.md`. Verified by the recorded table.

## 7. Phase 4: Android tablets

- [x] 7.1 Decide the Wear OS channel with the owner (design D8) and write `native-tablet-android`. Decided 2026-12-11: no Wear OS app, recorded in D8. Verified by D8 and `make openspec-validate`.
- [ ] 7.2 `tablet-shells` (Android half) done. Verified by its device check (emulator or tablet, recorded).
- [x] 7.3 `native-tablet-android` archived. Verified by its device check. Archived 2026-12-12 without it, by the owner's choice ("Procediamo senza provare"); its rows are under "Not run" in `mobile/AUDIT.md`, to run before `native-default`.

## 8. Phase 5: iPhone and iPad

- [x] 8.1 Write `native-chrome-ios`, `native-today-ios`, `native-lists-ios` and `native-tablet-ios`, each naming its Android counterpart and the tasks that need a rented Mac. Verified by `make openspec-validate`. `native-tablet-ios` written 2026-12-12.
- [ ] 8.2 `native-chrome-ios` and `native-today-ios` archived. Verified by the CI screenshots and a TestFlight run on the iPhone.
- [ ] 8.3 `native-lists-ios` and `native-quick-add` (iOS half) done. Verified by the CI screenshots and the device check on the iPhone.
- [ ] 8.4 `tablet-shells` (iPad half) and `native-tablet-ios` archived. Verified by iPad simulator rows on a rented Mac, recorded as such.
- [ ] 8.5 Second tester round on Android and iPhone. Ratings recorded. Verified by the recorded table.

## 9. Phase 6: Apple Watch

- [x] 9.1 Write `watch-companion-ios`. Verified by `make openspec-validate`. Written 2026-12-15.
- [ ] 9.2 `watch-companion-ios` archived and the watch app in TestFlight. Verified by simulator rows on a rented Mac and, before promotion, a real watch run.

## 10. Phase 7 and success

- [ ] 10.1 Write and ship `native-default`. Verified by one release with Native screens on by default and no regression report attributed to it.
- [x] 10.2 Write `app-intents-engine` and decide `native-task-page` by the promotion rule (D7). Verified by `make openspec-validate`, or by a recorded "not promoted" with the reason. `app-intents-engine` written 2026-12-15. `native-task-page`: not promoted (2026-12-15), because rule 4 needs the tester script and no tester round has run yet (6.4, 8.5); to be decided again after 8.5.
- [ ] 10.3 Final tester round. D12 met on Android and iOS. Verified by the ratings in `mobile/AUDIT.md`. Then archive this change.
