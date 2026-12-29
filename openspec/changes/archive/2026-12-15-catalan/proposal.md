## Why
Catalan speakers get OpenTodo in English today (issue #2915). A native speaker, pacoculebras, offered the translation: a machine draft of the whole web catalog, reviewed and corrected by that speaker, a Catalan quick-add vocabulary, and the small surfaces that come with a language. Quick add keeps English until a vocabulary exists, so both arrive together.

## What Changes
- **Catalan (`ca`, shown as Català) as a community language.** A complete web catalog (every message of `messages.json`), listed after the maintained languages with the community caption. A browser that prefers `ca` or `ca-ES` gets it when the account has not chosen a language. Dates and numbers come from `Intl` with the resolved locale.
- **A machine draft, reviewed by a native speaker.** The catalog started as a machine draft and every message was then reviewed by a person who reads Catalan, against a glossary of the app's terms (Entrada, Avui, Planificat, Sense data, Més endavant; buttons in the imperative, *tu*). The translation guide lists Catalan with its reviewer.
- **Quick add understands Catalan.** A Catalan date, time, recurrence, reminder and deadline vocabulary bundled in the web and Go parsers, pinned with shared vectors, with example phrases in the quick-add guide.
- **Small surfaces that cost nothing to carry:** the service worker's notification texts, the browser-too-old notice, Catalan weekday names for note-template placeholders (TypeScript and Go twins and their shared vectors) and Catalan quotes («…» and “…”) for smart typography in notes.
- The scaffold of `scripts/i18n/new-language.mjs`: English copies marked `TODO translate` for the extension, the Android shell and the email templates, as for every new language.
- **Not BREAKING.** No new environment variable, no op schema change; `user_prefs.language` already accepts any code and an older client reads `ca` as `system`.

## Out of Scope
- Promoting Catalan to a maintained language. Emails, the weekly digest, notification-channel messages, the browser extension, the Android and iOS shells and the Obsidian plugin stay English for Catalan, as the community tier allows, until they are translated in later pull requests.
- Constructions the quick-add grammar cannot express (for example "el primer dilluns de cada mes" without `cada` first, which Spanish lacks too) and voice token normalization.
- Help and the documentation stay English.

## Roadmap
Advances ROADMAP milestone 0.21 "Horizons and home", beside `more-languages`. Tracked as issue #2915.

## Capabilities
### Modified Capabilities
- `localization`: Catalan joins the shipped languages as a community language, a machine draft reviewed by a native speaker.
- `natural-language-capture`: Catalan vocabulary.

## Impact
No dependencies, routes, environment variables, data fields or op-log format changes. The catalog is a lazy chunk loaded only when Catalan is picked; the vocabulary adds a few kilobytes to the parser.
