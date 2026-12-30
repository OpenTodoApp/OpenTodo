## 1. One account, one command

- [x] 1.1 Choose one account for preview, demo and screenshots, read by the preview seed and the Go demo; verify `go test ./internal/demo` and `make layout-check` (maintainer's choice OT-1577: Alex everywhere, the hard cases stay in the screen checks' own seed, `scripts/ux-audit/seed.mjs`, which the layout check keeps using unchanged; `demo.SeedAccount` is the one definition, `cmd/sampleseed` writes it for `make preview`)
- [ ] 1.2 Replace the inline seed of the website screenshots and the e2e one-off setups where the account covers them; verify `make e2e`
- [ ] 1.3 One screenshot script with sets for pull requests, docs, site and stores; the other three scripts removed; verify the docs and site images build (so far: `make shots SET=pr`; `SET=docs` and `SET=stores` run the docs scenes, moved to `scripts/shots/docs.mjs`, on the demo sandbox = Alex; left: the site set, after the 1.34.0 website pictures)
- [x] 1.4 CONTRIBUTING, packages.md and openspec/config.yaml link to the interface guide and the budget instead of restating them; the "when line" idea recorded in ROADMAP.md or dropped; verify `make docs-check`
- [ ] 1.5 `make check`
