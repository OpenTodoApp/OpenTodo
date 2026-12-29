## 1. Segmenter

- [x] 1.1 `web/src/lib/nlp/zh.ts`: phrases to English tokens with Chinese spans; numerals; next and this week from Monday; deadline after 前
- [x] 1.2 `segment.ts` loads it on demand; `resolveLanguages` starts the load for `zh`; `parse` segments and joins the title without spaces between Chinese characters
- [x] 1.3 `zh` is a quick-add language without a vocabulary (`SEGMENTED_LANGUAGES`); vocabulary users (reminder wording, line dates, voice) keep the vocabulary languages

## 2. Check

- [x] 2.1 vitest `src/lib/nlp/zh.test.ts` and the nlp suite; `docs/quick-add.md`, `docs/language.md`; bundle budget unchanged
