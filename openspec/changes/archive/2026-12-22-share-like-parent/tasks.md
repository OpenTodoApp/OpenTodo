## 1. Offer

- [x] 1.1 `parentPeople` lists the parent's people the moved project lacks, with the role to give; the move toast offers Share with them. Verify: `cd web && npx vitest run src/lib/parentSharing.test.ts`.

## 2. Docs and checks

- [x] 2.1 Changelog fragment `changelog.d/Added/share-like-parent.md`. Verify: `make docs`, `make docs-check`, `make openspec-validate`, `cd web && npm test`.
