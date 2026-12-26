## 1. Loading

- [x] 1.1 `vocab/index.ts`: English static, the rest behind `loadVocabularies`; `hasVocabulary`, `languageDayMonthOrder`; `vocabularyLanguages` returns loaded ones and starts the rest
- [x] 1.2 `resolveLanguages` starts the load; the shell starts it on mount; settings and voice validate with `hasVocabulary`; spoken capture reads loaded vocabularies

## 2. Check

- [x] 2.1 `src/lib/nlp/vocabLoad.test.ts`; the test setup loads every vocabulary in the bundled order; nlp and voice suites
- [x] 2.2 `make web` and `make bundle-budget`: first load 606.5 → 595.7 KB; budget 604 KB
