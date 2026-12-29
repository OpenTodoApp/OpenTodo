## 1. Design

- [x] 1.1 Proposal stories Proposals/person-pictures (A, B, C) and the maintainer's choice (A; Factory OT-1499/OT-1500)

## 2. Data

- [x] 2.1 `person.photo` and `person.cover` of kind `person_picture` in `internal/sync/ops.go`, generated schema (`UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`); `TestPersonPictureValidation` and `TestObjectContentIsSealed` pass
- [x] 2.2 Merge keeps a picture (`internal/persons/merge.go`, `web/src/lib/peopleMerge.ts`, shared vectors): `go test ./internal/persons`, `npx vitest run src/lib/peopleMerge.test.ts`
- [x] 2.3 AI apps get no picture: a test in `internal/agenttools`

## 3. Web

- [x] 3.1 Picture shrinker in `web/src/lib/personPictures.ts` (square photo ≤ 320 px, cover ≤ 1080 × 360, under 44 KiB): unit test
- [x] 3.2 Photo and Top picture rows in `PersonForm` (Add/Change, Remove), written with the rest on Save: component test
- [x] 3.3 The photo in `PersonFace`, the cover on the person's page: component test
- [x] 3.4 Translations (`node scripts/i18n/extract.mjs --write`), docs `docs/people.md`, changelog fragment
- [x] 3.5 `make check` (CI); shots at 1280 and 390, light and dark (`make shots`), with the pull request

## 4. Try

- [ ] 4.1 @person Add a photo and a top picture on a phone
  - Open People, open someone, tap Edit
  - Tap Add beside Photo, take or choose a picture, then do the same beside Top picture, and save
  - Expect: their face shows the photo in People and Today, and their page has the picture on top; Remove brings back the initials and the colour band
