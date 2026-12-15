## Decisions
**Catalog.** A complete `web/src/locales/ca.json` listed as `{ code: 'ca', name: 'Català', community: true }`. It started as a machine draft and a native speaker reviewed every message against a glossary kept with the translation: Inbox = Entrada, Today = Avui, Upcoming = Planificat, Anytime = Sense data, Someday = Més endavant, due date = data prevista, deadline = data de venciment; to schedule a task = planificar (Plan stays Planificació); buttons in the imperative of *tu* (Desa, Tanca), confirmations as «Vols…?», the typographic apostrophe ’ and «…» quotes. Plurals use `one` and `other`, as Catalan does in `Intl.PluralRules`. Where an English message has no plural but takes a number that can be 1 (`{n}-day streak`, `Keep the last {keep}`), the Catalan text adds one so that «Ratxa d’1 dia» reads right.

**Small surfaces.** The service worker's notification texts and the browser-too-old notice get a `ca` entry. Note-template placeholders get Catalan weekday names and keep the slash for day-month dates (16/11/2026); smart typography in notes types «…» then “…”, as Spanish and French do.

**Quick add.** The existing typed Vocabulary contract and the generated JSON for Go and the importer, as Latvian did (`latvian-quick-add`). Catalan uses day-month numeric dates and `15h` times, like Spanish and French. Elided month forms (`3 d’octubre`, `d’abril`, `d’agost`) are abbreviations, so they count only next to a day number: `Pagar factures d’octubre` stays a title. `a` alone is not an "at" word, so `Anar a 3 llocs` stays a title; `a mitjanit` is a named time instead. `més endavant` and `algun dia` park a task in Someday, matching the interface term. With Catalan in SHIPPED, its name comes from there; the parser-only entry is removed.

## Alternatives
Shipping the vocabulary and the catalog in two pull requests was considered; one change is simpler to review, since the vocabulary's Someday words follow the catalog's terms. Waiting until every surface (emails, extension, native apps) is translated would hold back the part everyone sees; the community tier exists for this.

## Data, Offline and Convergence
No data model change. The language preference is the existing synced `user_prefs.language`; an older client reads `ca` as `system` and keeps the stored value. The catalog is precached with the other lazy catalogs and works offline. Parsing stays pure and offline, and tasks are created through the same ops.

## Size and Interface Budget
No new dependencies, services or configuration. The catalog is one more lazy chunk, loaded only when Catalan is picked, so the first-load budget does not change; the vocabulary adds a few kilobytes. No new screen or control: the Language panel and the quick-add language picker each gain one choice. Catalan words run longer than English in places: «Planificat» fits the phone tab bar, and an audit of the main screens at 360, 768 and 1280 px found no new overflow.

## Verification
`make i18n-check` (ca 100 %), the language and settings tests, the weekday and note-template vectors in TypeScript and Go, the shared quick-add vectors, the web build and bundle budget, `make docs-check`, `make openspec-validate` and `make repo-check`.
