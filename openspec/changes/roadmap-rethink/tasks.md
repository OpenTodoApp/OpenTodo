## 1. The roadmap for people

- [x] 1.1 Rewrite `ROADMAP.md` with the sections, horizons and limits of the proposal; every relative link resolves (checked with a link walk over the file)
- [x] 1.2 Point the feature request template at the long range (`.github/ISSUE_TEMPLATE/feature_request.yml`), the two docs links to the future ideas at `openspec/roadmap.md`, and the contributor guides (`AGENTS.md`, `docs/contributing/openspec.md`, `docs/contributing/packages.md`) at both files

## 2. The roadmap in detail

- [x] 2.1 Move the milestone tables to `openspec/roadmap.md`, with links relative to `openspec/`, the five archived changes linked to the archive, the area tables and "Not yet placed"
- [x] 2.2 `roadmapSource` in `web/scripts/docs/roadmap.mjs` reads `openspec/roadmap.md` when it exists; `npx vitest run scripts/docs/roadmap.test.mjs` in `web/` covers both sources
- [x] 2.3 `make docs` regenerates `docs/roadmap.md`; `make docs-check` passes

## 3. Keeping it true (owner)

- [x] 3.1 A step in `RELEASING.md` (After the release, 8) updates the short range, the "Every week" numbers and "Recently shipped" at each minor release
- [ ] 3.2 Move each row of "Not yet placed" to its area, or close the change
- [ ] 3.3 Tidy the `next` label to the short range and add `size: small` / `size: medium` labels on GitHub
