# Tasks

## 1. Web app

- [x] 1.1 `lib/setupPresets.ts` (starts, `featureChanges`) and `app/Setup.tsx` (five steps on the dark stage, `.setup-*` in `index.css`). Verify: `npx vitest run src/app/firstRun.test.tsx`.
- [x] 1.2 `FirstRun.tsx` hosts the setup (on its own, or reopened) and "Your first day"; `Shell.tsx` no longer mounts the welcome note on its own; `WelcomeDialog.tsx` keeps the links. Verify: `npx vitest run src/app/firstRun.test.tsx src/app/welcomeDialog.test.tsx`.
- [x] 1.3 `WorkspaceFeatures` `chosen`/`onToggle`/`wide`, `MethodModeChooser large`, the Settings row "Setup". Verify: `npx vitest run src/app/method/howYouWork.test.tsx src/app/moreFeatures.test.tsx`.
- [x] 1.4 Strings in every catalog, unused ones removed. Verify: `make i18n-check`.
- [x] 1.5 Stories `Screens/Setup`, baselines refreshed. Verify: `make ui-check`.
- [x] 1.6 Shots at 1280 and 390 px in light and dark. Verify: `make shots` and the pull request.

## 2. Release

- [x] 2.1 Changelog fragment `changelog.d/Changed/full-page-setup.md`; a row in `docs/design-decisions.md`; the onboarding docs. Verify: `make docs-check`, `make check`.
