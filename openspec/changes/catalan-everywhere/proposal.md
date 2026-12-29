## Why
Catalan shipped as a community language with the web app, quick add and the small surfaces (`catalan`). Everything else a Catalan speaker meets stayed English: the emails and the weekly digest, notification-channel messages, the browser extension, the Android and iOS shells with their widgets and Siri phrases, and the Obsidian plugin. The same native reviewer, pacoculebras, translated them, so Catalan can be complete on every surface.

## What Changes
- **Every surface in Catalan:** the 17 email templates and the digest's words, weekday and month names; the notification-channel messages; the extension's 58 strings; the Android shell's strings; the iOS shell's String Catalog, Info.plist strings and Siri phrases (`ca.lproj`, a known region of the project); the Obsidian plugin's catalog. Same glossary and register as the web catalog: *tu*, buttons in the imperative, Entrada, Avui, Planificat, data prevista, data de venciment.
- **Catalan becomes a maintained language.** Complete on every surface, it drops `community: true`, joins `mail.Languages` (so channel messages and `Accept-Language` emails follow) with its hour and day units, role names and "Algú", and is listed with the maintained languages, without the community caption. Its reviewer stays named in the translation guide.
- **Not BREAKING.** No new environment variable, route or op schema change.

## Out of Scope
- Help and the documentation stay English.

## Roadmap
Follows `catalan` (issue #2915).

## Capabilities
### Modified Capabilities
- `localization`: Catalan is a maintained language, complete on every surface.

## Impact
No dependencies, routes, environment variables, data fields or op-log format changes. One more set of email templates, a channel row, an extension locale, an Android `values-ca`, an iOS `ca` region and an Obsidian catalog (about 18 KB in the plugin's bundle, whose budget grows to 478 KB).
