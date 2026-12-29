## Decisions
**Promotion.** `docs/translating.md` makes a language maintained once it is complete on every surface; Catalan now is, so it drops `community: true` and joins `mail.Languages`, which also lists it for channel messages and the digest's language. `make i18n-check` then requires every surface for it, as for Polish. It is listed after Polski, the last maintained language.

**Emails.** Templates in the register of the web catalog, `{{.Placeholders}}` unchanged. Expiry units «hora/hores», «dia/dies»; roles administrador, editor, lector, membre; an inviter without a name is «Algú». The digest's dates read «dt. 20 d’oct.»: the month names carry their preposition (`de gen.`, `d’abr.`), so the shared day-month formatter needs no Catalan branch. Its late tasks are «Encara obertes d’abans», never «vençudes».

**Shells.** Android `values-ca/strings.xml` and the iOS String Catalog follow the web terms: the tab bar's Entrada and Planificat, widgets in the same words, Ajorna 10 min. The Siri phrases are in `ca.lproj/AppShortcuts.strings`, added to the variant group and the project's known regions.

**Obsidian.** The plugin's catalog came in a second pull request, once the Russian and Ukrainian catalogues had set how a language fits in the plugin: Obsidian loads one `main.js`, so the catalogue is bundled and the budget grows by its size (about 18 KB, to 478 KB). A vault is a «cambra forta» and the plugin a «connector», as in the web app's Obsidian settings.

## Alternatives
Keeping Catalan as a community language with complete surfaces was possible, but the tier would then describe it wrongly, and channel messages follow `mail.Languages`.

## Data, Offline and Convergence
No data model change. Emails pick the language as before: the account's language, or the first supported `Accept-Language` tag.

## Size and Interface Budget
No new screen or control. The extension locale, Android and iOS strings are loaded only on Catalan devices. The Obsidian plugin's `main.js` grows by about 18 KB, and its budget with it.

## Verification
`make i18n-check` (ca maintained, every surface), `go test ./internal/mail/ ./internal/channels/ ./internal/digest/` with a Catalan digest golden file, the extension's tests and build, `make obsidian`, `make repo-check`, `make docs-check` and `make openspec-validate`.
