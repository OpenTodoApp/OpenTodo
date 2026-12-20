## Why

A reader in Taiwan, Hong Kong or Macau is shown English or, when a Simplified tag follows in the browser list, Simplified Chinese: the simplified-chinese change deliberately left `zh-Hant`, `zh-TW`, `zh-HK` and `zh-MO` unresolved so a Traditional catalog would not inherit people who were shown the wrong script, and no Traditional catalog has shipped since.

## What Changes

- **Traditional Chinese (`zh-TW`), shown as 繁體中文（台灣）, as a community language.** A complete web catalog (100 % of the committed messages at the time of writing, plural entries using only `other`), the service worker's notification texts, and listing in Settings → Language and region → Language after the maintained languages with the community caption.
- **Traditional tags resolve to it.** `zh-Hant`, `zh-TW`, `zh-HK` and `zh-MO`, and a `zh` tag whose script is `Hant`, resolve to `zh-TW` when it is shipped, walking the browser list in order. Unknown regions stay undecided, as they do for Simplified. The Intl locale keeps the browser's own tag when that tag resolves to `zh-TW` (`zh-HK` stays `zh-HK`).
- **Channel messages never use the wrong script.** A channel saved while the app runs in `zh-TW` stores that tag; the server's normalizer would truncate it to `zh` and send Simplified Chinese. Traditional tags now fall back to English, which is what the community-language design already promises for untranslated surfaces.
- **Not BREAKING.** No new environment variable, no op schema change. `user_prefs.language` already accepts any code; a client that does not ship `zh-TW` reads it as `system` and leaves the stored value unchanged.

## Out of scope

- Emails and the weekly digest, channel messages, the browser extension, the Android and iOS shells, and a quick-add vocabulary. Community languages keep those surfaces in English until they are translated; the catalog here covers the web app and the service worker's notification texts.
- Hong Kong or Macau specific wording. `zh-HK` and `zh-MO` resolve to the Taiwan catalog as the closest Traditional Chinese rather than to English; separate catalogs would be their own changes.
- Translating the documentation and the in-app Help, which stay English.
- Waiting for the speaker review before the language is offered. The catalog is a machine draft (automated checks plus hand pins), which @jwcsdy2001, a native speaker, reviews after it is listed. Note the arrangement is contributor-initiated, unlike the Russian, Japanese and Arabic machine drafts, which the maintainer started; `docs/translating.md` accepts machine translation only in that form, so this change asks the maintainer to accept the same arrangement here.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `localization`: Traditional Chinese joins the shipped languages as a community language; Traditional Chinese browser tags resolve to it.
- `notification-channels`: a channel language the server cannot write, including a Traditional Chinese tag, falls back to English rather than to the wrong script.
