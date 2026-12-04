# Tasks

## 1. Bundle

- [x] 1.1 `buildAll` returns `entries` and `rendered`; `docsContent()` in `scripts/site-bundle.mjs` builds `nav.json` and the page files per D1, with `updated` from one `git log` over `docs/`. Verify: `scripts/site-bundle.test.mjs` checks the layout of a page, the audiences, nesting, and that the listed pages and the files match the manifest's `docsPages`.
- [x] 1.2 `buildBundle` writes `docs-content/` and the README lists it. Verify: `node scripts/site-bundle.mjs --no-archive` writes the folder, and the README test finds `docs-content/`.

## 2. Release notes

- [x] 2.1 A changelog fragment `changelog.d/Added/docs-content-bundle.md`. Verify: `make repo-check`.
