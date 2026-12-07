## 1. Row

- [x] 1.1 `firstLinkOf`: the earliest live http(s) link of each task, never a comment's, a note's or a file (vitest `src/lib/attachments.test.ts`)
- [x] 1.2 A row without an origin shows its first link in the trailing group, opening the page in a new tab, named "Open link <name>", never opening the task; the origin wins; an unsafe or comment link is not shown (vitest `src/app/taskRow.test.tsx`)
- [x] 1.3 A link counts as an origin for the list's trailing group, unless origins are hidden (vitest `src/app/rowGrid.test.tsx`)

## 2. Docs

- [x] 2.1 `docs/attachments.md` says links open from the row; ROADMAP row; changelog fragment `changelog.d/Added/row-link.md`; `make docs`

## 3. Check

- [x] 3.1 `npm test` (touched files), `npm run typecheck`, `npm run lint` in web/, `make openspec-validate`
