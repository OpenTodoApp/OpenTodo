## 1. Suggestion list

- [x] 1.1 `useTokenSuggest`: ↑ from the first entry skips Create, the highlight resets with the query, a list of only Create starts with nothing highlighted and leaves Enter and Tab to the field; verified by `npx vitest run src/app/tokenSuggestKeys.test.tsx` (failing before the fix) and `npm test` in web/
- [x] 1.2 `docs/quick-add.md` says how Create is reached; verified by `make docs && make docs-check`
- [x] 1.3 Changelog fragment `changelog.d/Fixed/no-accidental-project-create.md`; `npm run build` in web/
