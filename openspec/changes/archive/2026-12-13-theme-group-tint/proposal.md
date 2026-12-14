# Proposal

## Why

Issue #2097: a coloured project group or section header is a soft tint of its colour, mixed into the surface by fixed ratios in the stylesheet. With many groups in All tasks grouped by project, the tints are too pale to tell apart at a glance, and a custom theme cannot change that: stronger `hue-*` colours barely move the header, because the mix stays the same. The reporter asked for the strength to be a key of the theme format, with today's look as the default.

## What Changes

- **A theme can set how strongly a group's colour tints its header.** A new optional top-level key of the theme document, `groupTint`: a whole percent from 5 to 50, the share of the project's or section's colour in the header on the surface. It applies wherever the app draws that tint: project group and section headers in lists and on boards, and a kept habit's card in Today. Task rows are unchanged.
- **Without the key, headers look as they do today.**
- **Applied like the theme's colours:** resolved on the device, cached for the first paint, not applied under high contrast (which keeps its own colours), and written into the page only as that number. The editor's contrast list measures header text on the theme's tint.
- **Additive.** Format 1 already keeps and ignores an unknown top-level key, so an older app or server accepts the theme and shows the default tint. Any other value (`80`, `0.35`, `"30%"`) is refused by the app and the server with the code `tokens`. Not **BREAKING**.
- The JSON Schema and the docs list the key; a theme template carries it with a note, commented out with the nearest percent to today's tint (7 light, 11 dark) while the theme does not set it. One new message (the note), in every language.

Out of scope: a control for it in the theme editor (a theme file sets it, and the editor keeps it), changing the default tint, a setting outside themes, the native shells' own screens.

Roadmap: a follow-up of `theme-engine`, like `theme-title-weight`.

## Capabilities

### Modified Capabilities

- `themes`: new requirement "Group header tint".

## Impact

- Web: `web/src/lib/theme/tokens.ts` (`GROUP_TINT`, `isGroupTint`), `format.ts`, `derive.ts`, `load.ts`, `apply.ts`, `check.ts`, `template.ts`, `web/public/appearance.js`.
- Server: `internal/themes/themes.go`; shared examples `internal/themes/testdata/` (`valid/group-tint.json`, `invalid/group-tint.json`, `invalid/group-tint-fraction.json`, `expected.json`).
- Docs: `docs/themes.md`, `docs/themes/opentodo-theme.schema.json`; `changelog.d/Added/theme-group-tint.md`.
- `web/src/app/themes/templateText.ts` and every catalogue; the two template fixtures in `internal/themes/testdata/template/`.
- No op field, route, setting or dependency; a few lines on the first load (`apply.ts`, the boot script).
