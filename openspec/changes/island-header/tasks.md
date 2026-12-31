# Tasks

## 1. Design

- [x] 1.1 Show the three directions on the real app and ask pixari in Factory (OT-1679: 1 · Isola)

## 2. Build

- [x] 2.1 PageHeader: the capsule inside the sticky band and the scrolled state; verify with `npm test` in web/ (page header tests) and `npm run build`
- [x] 2.2 index.css: the island's look, drawing in, the folding briefing, actions on demand with hover only, reduced motion; verify with `make shots SCREENS=today,inbox,upcoming,project` at 1280, 1024 and 390, light and dark
- [x] 2.3 Decision row in docs/design-decisions.md, changelog fragment; verify with `make docs-check` and `make repo-check`
- [ ] 2.4 Visual baselines for the desktop stories (ui-baselines), shots before and after in the pull request; verify with CI green
- [ ] 2.5 @person Look at it on your computer and tablet.
  - Open Today and a project on the computer, scroll the list down and back up.
  - Point at the header, then move the pointer away.
  - Open the same pages on the tablet.
  - Expect: the header is a rounded capsule that draws in while the list scrolls; on the computer its actions show when you point at it, on the tablet they are always there.
