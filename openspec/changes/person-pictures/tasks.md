## 1. Design

- [x] 1.1 Proposal stories Proposals/person-pictures (A, B, C) and the maintainer's choice (A; Factory OT-1499/OT-1500)

## 2. Data

- [x] 2.1 `person.photo` and `person.cover` of kind `person_picture` in `internal/sync/ops.go`, generated schema (`UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`); `TestPersonPictureValidation` and `TestObjectContentIsSealed` pass
- [x] 2.2 Merge keeps a picture (`internal/persons/merge.go`, `web/src/lib/peopleMerge.ts`, shared vectors): `go test ./internal/persons`, `npx vitest run src/lib/peopleMerge.test.ts`
- [ ] 2.3 AI apps get no picture: a test in `internal/agenttools`

## 3. Web

- [ ] 3.1 Picture shrinker in `web/src/lib/personPictures.ts` (square photo ≤ 320 px, cover ≤ 1200 × 400, under 96 KiB): unit test
- [ ] 3.2 Photo and Top picture rows in `PersonForm` (Add/Change, Remove), written with the rest on Save: component test
- [ ] 3.3 The photo in `PersonFace`, the cover on the person's page: component test
- [ ] 3.4 Translations (`node scripts/i18n/extract.mjs --write`), docs `docs/people.md`, changelog fragment
- [ ] 3.5 `make check`; shots at 1280 and 390, light and dark (`make shots`), attached to the pull request
