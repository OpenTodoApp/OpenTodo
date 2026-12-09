# Tasks

## 1. The section

- [x] 1.1 `features` in `SETTINGS_SECTION_IDS` after `general` and in `SETTINGS_SECTIONS` (App group, `sliders-horizontal`); General loses its `features` page; `settingsPages.tsx` renders `FeaturesSettings` for the section (D1). Verify: `web/src/app/settingsSections.test.tsx` lists the sections and General's pages.
- [x] 1.2 `/settings/general/features` opens `/settings/features`, replacing the address; old anchors open the new section (D4). Verify: `settingsSections.test.tsx` and `FeaturesSettings.test.tsx`.
- [x] 1.3 "Manage features" in How you work and on the Goals screen open `/settings/features`.

## 2. The page

- [x] 2.1 `SettingRow` takes an optional `icon` (D2), with its story. Verify: `make ui-lint`.
- [x] 2.2 `FeaturesSettings` in two groups, Planning and Tasks and notes, each row with its icon, line, Learn more to `features/<id>` and switch, Goals included (D2, D3). Verify: `FeaturesSettings.test.tsx` checks the order, the icons and the Learn more screens.
- [x] 2.3 Look at it: `make preview`, `/settings/features` at 1280 and 390 px, light and dark, before and after; ui-reviewer.

## 3. Docs

- [x] 3.1 The guides declare `features/<id>` screens and name Settings → Features; `docs/settings-app.md` gets a Features part with screen `settings/features`. Verify: `make docs` and `make docs-check`.
- [x] 3.2 Changelog fragment.
