## 1. Labels on phone rows

- [x] 1.1 `factsOf` adds the labels fact and honours `hidden` (date, project, labels); `PhoneTaskRow` passes `labels`, `omitLabel`, `hidden`; `PhoneList` passes the list's `hidden`. Verify: `npx vitest run src/phone/rowModel.test.tsx src/phone/phoneRowLabels.test.tsx`
- [x] 1.2 Docs (`docs/row-layouts.md`), changelog fragment. Verify: `make docs-check`; `npm test` and `npm run build` in web/
