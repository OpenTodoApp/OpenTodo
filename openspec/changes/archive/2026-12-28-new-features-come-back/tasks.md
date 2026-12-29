# Tasks

## 1. Count and offer

- [x] 1.1 `web/src/lib/featureDiscovery.ts`: personal switches, `NEW_FEATURES`, the count with and without Hide; verify with `npm test -- moreFeatures`
- [x] 1.2 `markTipsOffered` in `web/src/lib/tips.ts` writes several ids in one op, one write at a time; verify the Hide test keeps both `seen:people` and `features`
- [x] 1.3 `MoreFeaturesButton` and the lazy `MoreFeaturesSheet` with the New, workspace and personal groups; `FeatureTile` shared with `WorkspaceFeatures`; verify with `npm test -- moreFeatures` and `npm run build`

## 2. Words and docs

- [x] 2.1 Lines and headings in English and the shipped catalogs; verify with `make i18n-check`
- [x] 2.2 `docs/workspace-features.md` and `docs/what-else.md`; verify with `make docs-check`
- [x] 2.3 Changelog fragment `changelog.d/Changed/new-features-come-back.md`
