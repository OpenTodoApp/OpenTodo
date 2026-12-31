# Tasks

## 1. Design

- [x] 1.1 Show the three directions on the real app and ask pixari in Factory (OT-1679: 1 · Isola, built and turned down)
- [x] 1.2 Show the header that grows shorter, in motion, in Factory and ask pixari (OT-1711: "La testata è ok")

## 2. Build

- [x] 2.1 PageHeader: `data-page-plain`, no rule; verify with `npm test` in web/ (page header tests) and `npm run build`
- [x] 2.2 index.css: the fade under the band, the quieter actions; verify with `make shots SCREENS=today,project` at 1280 and 390, light and dark, at rest and scrolled
- [x] 2.5 The header grows shorter while scrolling (D3); verify with a recording of Today and a project, light and dark
- [x] 2.3 Decision row in docs/design-decisions.md, changelog fragment; verify with `make docs-check` and `make repo-check`
- [ ] 2.4 Visual baselines for the desktop stories, shots before and after in the pull request; verify with CI green
