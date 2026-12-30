## 1. One account, one command

- [x] 1.1 Choose one account for preview, demo and screenshots, read by the preview seed and the Go demo; verify `go test ./internal/demo` and `make layout-check` (maintainer's choice OT-1577: Alex everywhere, the hard cases stay in the screen checks' own seed, `scripts/ux-audit/seed.mjs`, which the layout check keeps using unchanged; `demo.SeedAccount` is the one definition, `cmd/sampleseed` writes it for `make preview`)
- [ ] 1.2 Replace the inline seed of the website screenshots and the e2e one-off setups where the account covers them; verify `make e2e`
- [x] 1.3 One screenshot script with sets for pull requests, docs, site and stores; the other three scripts removed; verify the docs and site images build (`make shots SET=pr|docs|stores|site`; `scripts/screens.mjs` gone, the docs scenes in `scripts/shots/docs.mjs` on the demo sandbox = Alex, the website's in `scripts/shots/site.mjs` on `cmd/sampleseed` dated 08:40 UTC today with `-now`; all 32 site pictures built 30 Dec, not committed: the next release's pictures take them)
- [x] 1.4 CONTRIBUTING, packages.md and openspec/config.yaml link to the interface guide and the budget instead of restating them; the "when line" idea recorded in ROADMAP.md or dropped; verify `make docs-check`
- [ ] 1.5 `make check`
