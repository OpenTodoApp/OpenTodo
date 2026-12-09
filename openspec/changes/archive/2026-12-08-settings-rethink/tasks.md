# Tasks

Each phase ships on its own. Phase 1 and phase 2 can be archived separately; phase 3 waits for the checkpoint in group 3.

## 0. Roadmap

- [x] 0.1 Add a row for this change under "UX polish (2026-11 feedback)" in ROADMAP.md, linking `openspec/changes/settings-rethink/`; verify `grep -n settings-rethink ROADMAP.md` shows the row and `make docs-check` passes.

## 1. Find by any words (phase 1)

- [x] 1.1 Add an optional `keywords` list to the settings copy entries (for example "smtp" on Outgoing email) and the four empty-state suggestions ("time zone", "password", "backup", "notifications") to `web/src/lib/settingsCopy.ts`; verify `npm test -- settingsCopy` passes the copy lint with the new fields.
- [x] 1.2 Generate the settings index from `SETTINGS_COPY` and the section table in `web/src/app/settingsSections.ts`, and delete the hand-kept `SETTINGS_INDEX` in `web/src/app/settingsIndex.ts`; verify a new `settingsIndex.test.ts` finds every copy row with its page and anchor, and fails naming a row whose page has no anchor.
- [x] 1.3 Rank results in `searchSettings` on top of `prepare` and `matchPrepared` from `web/src/ui/Combobox/match.ts`, with every query word matched in one of the fields and the tiers from the spec; verify `npm test -- settingsSearch` covers "week" → "Week starts on" first, "smtp" → Outgoing email, and "two factor" ordering.
- [x] 1.4 Show results at full width in place of the page content while the query is not empty, leaving the navigation pane as it is; verify `npm test -- settingsSearch` renders the results without the page content and the pane still lists every section.
- [x] 1.5 Show "No setting matches" with the four suggestions, each of which shows results; verify `npm test -- settingsSearch` for "zzz" and for each suggestion.
- [x] 1.6 Add Up, Down, Enter and Escape inside the results (Escape clears the query before it moves focus), and register them under the Settings search scope in the keyboard shortcut registry; verify the registry test reports no conflict and `npm test -- settingsSearch` covers the keys.
- [x] 1.7 Feed the command palette from the same index, with role and mode filtering and the "Settings › …" titles; verify `npm test -- command-palette` finds "passkey" for an owner and not "smtp" for a member.
- [x] 1.8 Translate the new copy and the search strings into all six languages; verify `make i18n-check` passes and German entries are at most a third longer than English (the copy lint).
- [x] 1.9 Update the search section of `docs/settings.md` and regenerate the help bundle; verify `make docs` and `make docs-check` pass.
- [x] 1.10 Add a changelog fragment `changelog.d/Changed/settings-search.md`; verify `make docs-check` reads it and it is not in `CHANGELOG.md`.
- [x] 1.11 Run the web checks for phase 1; verify `npm test` and `npm run build` pass in `web/`.

## 2. A Features page (phase 2)

- [x] 2.1 Add the `features` sub-page under General in `web/src/app/settingsSections.ts` at `/settings/general/features`, listed after Maps; verify `npm test -- settingsSections` shows the sub-page and its overview row.
- [x] 2.2 Move the seven switch rows (Habits, Time sectors, Objectives, Energy levels, Billing with Billing snippets, Unlinked mentions, Formatting button) from `web/src/app/method/HowYouWorkSection.tsx` to the Features page, keeping each switch's existing setter and `data-*` attribute; verify `npm test -- habitsSwitch objectivesSwitch timeSectorsSwitch howYouWork` passes with the switches found on Features.
- [x] 2.3 Leave one link row in How you work that opens General → Features and no switch; verify `npm test -- howYouWork` checks the row and the absence of the switches.
- [x] 2.4 Make the old switch anchors (for example `#habits`) open the Features page at its row; verify `npm test -- settingsSections` for `/settings/account/profile#habits`.
- [x] 2.5 Add copy entries for the Features page rows and the How you work link (one line each, at most 90 characters in English) and their translations; verify `npm test -- settingsCopy` and `make i18n-check`.
- [x] 2.6 Check that every feature preference with a switch in the app is listed on the Features page; verify `npm test -- features` fails when a switch is missing from the list.
- [x] 2.7 Check that each switch still saves at once and works offline; verify the existing switch tests pass offline and the synced preference is written as an operation (`npm test -- habitsSwitch timeSectorsSwitch`).
- [x] 2.8 Check that no switch named in the seven deltas is still under How you work; verify `openspec validate settings-rethink --strict` passes and `grep -rn "How you work" web/src/app/method/HowYouWorkSection.tsx` shows no switch id.
- [x] 2.9 Update `docs/settings.md`, `docs/habits.md` and any guide that says a switch is in How you work; verify `make docs` and `make docs-check` pass.
- [x] 2.10 Add a changelog fragment `changelog.d/Changed/features-page.md`; verify `make docs-check` reads it.
- [x] 2.11 Run the web checks for phase 2; verify `npm test` and `npm run build` pass in `web/`.

## 3. Settings home on wide screens (phase 3)

- [x] 3.1 Checkpoint: the owner reviews phases 1 and 2 on the demo instance before this group starts; verify the review is recorded in the pull request for this group. If the home is dropped, close this group and keep phases 1 and 2.
- [x] 3.2 Build the Settings home for 1024 px and wider at `/settings`, with one card per group (You, App, Data, Server) listing its sections with their state words, reusing the existing settings row and card components; verify `npm test -- settingsView` renders the home at 1280 px and the section list at 390 px.
- [x] 3.3 Build the "Needs attention" strip from state the session already holds (backup, outgoing email, two-factor, push for this device), hidden when empty and offline; verify `npm test -- settingsHome` covers items listed, nothing to do, and offline.
- [x] 3.4 Add copy for the strip and the group cards (one line each, translated); verify `npm test -- settingsCopy` and `make i18n-check`.
- [ ] 3.5 Check the Settings page heights at 1280×800 and 390×844 with `node scripts/ux-audit/settings-heights.mjs`; verify no page is taller than 1.5 screens.
- [ ] 3.6 Review the home screenshots at 1280×800 and 390×844 with the `ui-reviewer` agent; verify its findings are addressed or recorded as deferred in the pull request.
- [x] 3.7 Update `docs/settings.md` for the home and add a changelog fragment `changelog.d/Changed/settings-home.md`; verify `make docs` and `make docs-check` pass.
- [x] 3.8 Run the web checks for phase 3; verify `npm test` and `npm run build` pass in `web/`.

## 4. Integration

- [x] 4.1 Check the interface budget for the Settings screens (two scroll regions, one row of chrome above the list, no new primary destination, every new shortcut registered); verify the budget test in `web/src/app/budget.json` passes under `npm test`.
- [ ] 4.2 Run the full project checks; verify `make check` passes, and `make i18n-check` and `make docs-check` pass with it.
- [ ] 4.3 Walk through the demo: search "week", "smtp" and "zzz", turn Habits on from General → Features, and open the Settings home at 1280 px; verify each step behaves as the spec scenarios say and record it in the pull request.

## Workflow follow-up

- Archive each phase after its review with `/opsx:archive`, so the main specs in `openspec/specs/` are updated.
- Move the ROADMAP.md row from "UX polish" to shipped when the last phase is archived.
