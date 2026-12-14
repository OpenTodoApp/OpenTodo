## 1. Language resolution

- [x] 1.1 Add `isTraditionalChineseTag` to `web/src/lib/i18n/locale.ts` (design D2): `zh-Hant`, `zh-TW`, `zh-HK`, `zh-MO` and any `Hant` tag are Traditional once `zh-TW` is shipped; explicit `Hans` never is; unknown regions stay undecided. `resolveLanguage` walks the browser list in order, so `zh-TW, zh-CN` resolves to `zh-TW` and `zh-MY` alone stays English. The Intl locale keeps the browser's own tag when that tag resolves to `zh-TW`. Verify `cd web && npm test -- i18n`: `zh-TW` → `zh-TW`, `zh-HK` → `zh-TW`, `zh-Hant` → `zh-TW`, `zh-CN` → `zh`, `zh-TW` then `zh-CN` → `zh-TW`, a chosen `zh-TW` on an `en-US` browser uses locale `zh-TW`, an unknown code still reads as `system` and the stored value is unchanged
- [x] 1.2 Set the document `lang` to `zh-TW` when it is active. Verify the same suite

## 2. Catalog

- [x] 2.1 `web/src/locales/zh-TW.json`, complete against the committed English messages, plural entries using only `other`. Verify `node scripts/i18n-check.mjs` reports `zh-TW: 100.0 %` (community) and `cd web && npm test -- i18n`
- [x] 2.2 Service worker texts in `web/src/push-sw.js`. Verify `cd web && npm test -- pushWorker` and the storeCatalogues test (`cd web && npm test -- storeCatalogues`)
- [x] 2.3 List the language in `SHIPPED` in `web/src/locales/index.ts` as `{ code: 'zh-TW', name: '繁體中文（台灣）', community: true }` after the maintained languages. Verify `node scripts/i18n-check.mjs` passes and `cd web && npm test -- languageSettings` shows the community caption
- [x] 2.4 Widen the catalog filename and key patterns that assumed a primary subtag (`scripts/i18n-check.mjs`, `scripts/i18n/status.mjs`, `scripts/site-bundle.mjs`, `web/scripts/app-manifest.test.mjs`) to `<code>[-<region>]`. Verify `node --test scripts/i18n-check.test.mjs` and `node --test scripts/site-bundle.test.mjs`

## 3. Server

- [x] 3.1 In `internal/channels`, detect a Traditional Chinese tag in `normalizeLang` (design D4) and return English for it, so a channel saved from a Traditional Chinese app never sends Simplified messages. Verify `go test ./internal/channels/`: `zh-TW`, `zh-HK`, `zh-MO`, `zh-Hant` → `en`; `zh`, `zh-CN`, `zh-Hans` → `zh`

## 4. Review

- [x] 4.1 Name the reviewer in `docs/translating.md` (design D3): machine draft, reviewed by @jwcsdy2001 after listing

## 5. After merge

- [ ] 5.1 Archive the change once it merges (`/opsx:archive traditional-chinese`), then run `openspec validate --all --strict`
