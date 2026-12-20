## Context

Simplified Chinese (`zh`) is shipped and maintained. Its resolver classifies a `zh` browser tag by script and region: simplified tags resolve to `zh`; `zh-Hant`, `zh-TW`, `zh-HK`, `zh-MO` and unknown regions deliberately do not, so a Traditional catalog would not inherit people who were shown the wrong script (simplified-chinese D2). `user_prefs.language` already stores any code, and a client that does not know a code treats it as `system` and leaves the stored value alone. Community languages ship a catalog at 90 % coverage or better with the untranslated surfaces in English (more-languages).

The service worker keeps its few notification texts in a table in `web/src/push-sw.js`, pinned to the catalogs by tests. Notification-channel messages are written in the language the app reported when the channel was saved; the server truncates any tag at the first separator (`zh-TW` → `zh`), so a Traditional tag would silently select the Simplified messages.

## Goals / Non-Goals

**Goals:**

- A Traditional Chinese browser (`zh-Hant`, `zh-TW`, `zh-HK`, `zh-MO`) gets Traditional Chinese when the account has not chosen a language, and Settings lists 繁體中文（台灣）as a community language.
- A complete web catalog, plural entries using only `other`, with placeholders, tags and plural structure intact, as one lazy chunk outside the first load.
- A channel saved from a Traditional Chinese app sends English messages, never Simplified ones.
- The review arrangement is stated honestly: a machine draft, checked mechanically and pinned by hand, reviewed by a native speaker after listing.

**Non-Goals:**

- Emails, the digest, channel messages, the extension, the native shells, and a quick-add vocabulary. These stay English, as the community-language design provides.
- Hong Kong or Macau wording, a `zh-Hant` generic catalog, and right-to-left layout (not applicable).
- Translating Help or the documentation.

## Decisions

**D1. The shipped code is `zh-TW`, the name in the list is 繁體中文（台灣）.** The catalog is written in Taiwan usage (你 for "you", 資料/軟體/網路 vocabulary, fullwidth punctuation), and `zh-TW` says so honestly. `zh-Hant` would claim coverage the wording does not have, and Hong Kong and Macau readers still resolve to the catalog through region matching. The language list, the catalog filename, the manifest's lazy chunk and the stored preference all carry the region code, so the filename and test patterns that assumed a primary subtag are widened to `<code>[-<region>]`. Alternative: ship `zh-Hant` with Taiwan wording. Rejected: the code would overpromise, and a later Hong Kong catalog could not coexist with it cleanly.

**D2. Traditional tags resolve by script and region, mirroring the simplified rule.** A new `isTraditionalChineseTag` classifies a `zh` tag: an explicit `Hant` script, or region `tw`, `hk` or `mo` (after an optional script subtag), is Traditional; an explicit `Hans` never is; unknown regions stay undecided. In the browser-order walk the first tag that resolves to a shipped language wins, so `zh-TW, zh-CN` now resolves to `zh-TW` — before this change it resolved to `zh` because nothing Traditional was shipped. The Intl locale keeps the browser's own tag when that tag resolves to `zh-TW` (`zh-HK` keeps `zh-HK` date and number formats), else `zh-TW`. Alternative: resolve Traditional tags only when no Simplified tag follows. Rejected: script is the stronger signal; a reader who puts a Traditional tag first reads Traditional.

**D3. Community tier, machine draft, speaker review after listing.** The catalog is machine-translated, then mechanically gated (upstream parity checks run unchanged, plus rules the Simplified catalog does not have: a Big5 encoding oracle that flags simplified-only characters, fullwidth-punctuation rules for Chinese-flow text, and a check that a `|context` key's value never contains the hint) and hand-pinned where the machine is wrong (98 entries, among them the literal syntax characters of filter error messages, which must stay ASCII). @jwcsdy2001, a native speaker, reviews the wording after it is listed; the maintainer table in `docs/translating.md` names the reviewer. This is a contributor-initiated machine draft; the precedent catalogs were maintainer-initiated, and accepting this one is the maintainer's call. Alternative: hold the change until the full review is done. Rejected: the review is weeks of work against a moving catalog, and the community tier exists exactly so a language can ship while it is being finished.

**D4. Channel messages in the wrong script are worse than English.** `normalizeLang` in `internal/channels` truncates any tag at the first separator. For a Traditional input the truncation lands on `zh`, which the server can write — in Simplified Chinese. The normalizer now detects a Traditional tag (`hant` script or `tw`/`hk`/`mo` region, mirroring D2) and returns English for it, which is what the community-language design already promises for untranslated surfaces. Mail needs no change: `mail.langTag` already sends Traditional tags to English. Alternative: map Traditional tags to `zh` on purpose. Rejected: the community design's fallback is English, and a Hong Kong reader who chose English notification content gets a script they may not read.

**D5. Surfaces.**

| Surface | Where `zh-TW` is added |
|---|---|
| Web catalog | `web/src/locales/zh-TW.json`, then `SHIPPED` with `community: true` |
| Service worker | the `TEXT` table in `web/src/push-sw.js` |
| Server channels | no message rows; the English fallback in D4 instead |

The extension, the Android and iOS shells, emails and the digest, channel messages and quick add are not scaffolded. `new-language.mjs` refuses a non-lowercase code and its scaffolds are for maintained-tier completeness; a community language needs none of them, and `make i18n-check` passes without them.
