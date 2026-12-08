# Design

## Context

See proposal.md for the why. Today:

- `web/src/app/settingsIndex.ts` holds a hand-kept `SETTINGS_INDEX` of 86 entries. `settingsCopy.ts` holds about 199 copy rows. Most rows are not in the index, so they cannot be found.
- `searchSettings` in the index uses `prepare` and `matchPrepared` from `web/src/ui/Combobox/match.ts`. Every typed word must prefix-match inside one entry's label, description or keywords, with no ranking, and fuzzy matching applies to the label only.
- Results render inside the 240 px navigation pane, so long descriptions are cut.
- The feature switches (Habits, Time sectors, Objectives, Energy levels, Billing, Billing snippets, Unlinked mentions, Formatting button) are rendered by `web/src/app/method/HowYouWorkSection.tsx`. Each writes its own `user_prefs` field as an operation, offline first, last-writer-wins.
- At 1024 px and wider, `/settings` opens Account, and the navigation pane repeats every section.

## Goals / Non-Goals

**Goals:**
- Every settings row is reachable by a keyword it contains or by a synonym it declares.
- Results are ranked, readable at full width and keyboard-operable.
- The seven feature switches have one home, with the same data and save behaviour.
- Each phase ships alone and leaves every existing address working.

**Non-Goals:**
- Typo tolerance, semantic search, or search over task content (the command palette already does that).
- New preferences, new ops, or new API fields.
- Changing the settings card anatomy, copy length limits or save rule.

## Decisions

**D1. One index, generated from the copy table.** The index is built at module load from `SETTINGS_COPY` and the section table in `settingsSections.ts`, so a row exists in the index exactly when it exists on a page. Each copy entry gets an optional `keywords` list for synonyms and the words people search for (for example "smtp" on Outgoing email). A test fails when a copy row has no page anchor. Alternative considered: extend the hand-kept list. Rejected, because it drifts from the rows again.

**D2. Matching reuses the existing matcher, with a rule for several words.** `prepare` and `matchPrepared` from `ui/Combobox/match.ts` are reused. A query matches an entry when every query word prefix-matches somewhere in the entry's label, keywords, description, section or page. Results are ranked by the best field each word hit, in this order: label word prefix, label substring, keyword, description, section or page name; ties keep the section order. Alternative considered: a new search library. Rejected; the matcher is already in the bundle and the rule is small.

**D3. Results take the main pane, full width.** While the query is not empty the page content is replaced by a ranked list: row label, the path "Section › Page", and the one-line description. The navigation pane stays as it is. Alternative considered: keep results in the pane. Rejected, because it is where the cut-off text comes from.

**D4. Empty results offer four suggestions.** A fixed list of four queries ("time zone", "password", "backup", "notifications") is kept in the copy table, and a test checks that each one matches at least one row.

**D5. Keys.** `/` focuses the field (unchanged). Up and Down move through results, Enter opens the row, and Escape clears the query and then returns focus to the pane. These keys work only inside the results, and they are registered in the keyboard shortcut registry under the Settings search scope.

**D6. The palette uses the same index.** The command palette adds each settings row as an entry labelled "Settings › Section › Page › Row", so search and the palette give the same answers.

**D7. Features page.** General gains a sub-page `features` (`/settings/general/features`). It lists the seven switches as rows, each with its existing synced preference and save-at-once behaviour, plus the Billing snippets field under Billing. How you work keeps the three method choices, the daily focus style, the bento order and the start guide, and gets one row linking to the Features page. The old anchors `#habits`, `#objectives` and the other switch anchors open the Features page at that row. Alternative considered: a separate top-level section. Rejected, because the switches are preferences about features, not a new area of Settings.

**D8. Settings home on wide screens.** At 1024 px and wider, `/settings` opens a home instead of Account. The home has a "Needs attention" strip, then one card per group (You, App, Data, Server) listing its sections with the state word the section already shows. "Needs attention" reads only state the app already holds (no backup run, outgoing email not configured, two-factor off, push off for this device), and it is hidden offline, following the state-first rule. Below 1024 px the section list stays the home, as it is.

**D9. Data.** Nothing changes in the op log. The seven switches keep their fields (`habits`, `time_sectors`, `objectives`, `energy`, `billing`, `billing_snippets`, `unlinked_mentions`, `formatting_toggle`). The Features page writes through the same functions as the switches do today.

## Risks / Trade-offs

- **Ripple into seven capabilities.** Their location sentences change in their own deltas. → Mitigation: the deltas change only the location, and a test checks that each switch preference is listed on the Features page.
- **Noise: 199 rows on a keyword search.** → Mitigation: ranking tests with fixed fixtures ("week", "passkey", "smtp", "discord") and a check that the first result is the expected row.
- **Translation load: six languages.** → Mitigation: `make i18n-check` runs on every new entry, and German is the length watch (the copy lint's one-third limit).
- **Home duplicates the pane.** → Mitigation: phase 3 is a separate checkpoint. If the owner finds the home redundant on review, phase 3 is dropped and phases 1 and 2 stand.
- **Goals switch lands later.** → Mitigation: the Features page is built from a list, so the Goals row is one entry added after PR #2704 merges.

## Interface budget

Per `docs/interface-guide.md` and `web/src/app/budget.json`:

- Vertical scroll regions per Settings page: the navigation pane and the page, two in total (limit three).
- Rows of chrome above the first list item: the search field only (limit two).
- Primary sidebar destinations: unchanged.
- Task properties: not applicable.
- Shortcuts: `/` already registered; Up, Down, Enter and Escape are scoped to the results and registered under Settings search.

## Migration Plan

- Phase 1 ships alone behind no flag: the index and search are internal, and the old addresses are unchanged.
- Phase 2 ships alone: the seven rows move, and the How you work anchors redirect to the Features page.
- Phase 3 ships alone after a checkpoint on the demo instance with the owner.
- Rollback: each phase is a revert of its own commits. The preferences are untouched, so no data needs migrating back.

## Open Questions

None. The decisions above are the ones the specs depend on. The Goals switch timing is handled by D7 and does not change the specs.
