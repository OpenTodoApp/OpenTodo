# Design: workspace-look

## Context

Appearance lives in the synced `user_prefs` row (`theme_light`, `theme_dark` and the rest) and is applied by `AppearanceProvider` through `readThemeChoices`. The background picture is device-only (`lib/backgroundPicture.ts`), painted before the first frame by `public/appearance.js`. The current workspace is per device, in IndexedDB. The tab title is written by `usePageFocus` through `pageTitle()`.

## Decisions

### D1. Where: the workspace's General tab (alternative A)

Prototype canvas with three alternatives, shown to the maintainer on 2026-12-26: A, a section in Settings → Workspaces → General (chosen); B, a "For: All / Personal / Work" switch on top of Appearance, with Reset per row; C, the workspace colour as accent and its name as tab title, automatic, with only the picture to choose. A keeps Appearance as it is and puts the look next to the workspace's name, colour and icon. The section uses the standard settings patterns (SettingsSection, SettingRow, Select, the Segmented control of the background row); no new pattern. A row in docs/design-decisions.md records the choice.

Interface budget: Settings only, no list chrome, properties, sidebar destinations, scroll regions or shortcuts change.

### D2. Data: an overlay on two sides, two additive fields

- `user_prefs.workspace_themes`: a JSON object from workspace id to `{"light"?: choice, "dark"?: choice}`, where a choice is a value `theme_light`/`theme_dark` accept (`""`, `builtin:<id>`, `user:<id>`, `instance:<id>`). A side left out follows Appearance. `""` (or malformed JSON) is no overrides. Not content (themes "Theme choice per light and dark side": theme choices are not encrypted).
- `user_prefs.workspace_titles`: a JSON object from workspace id to a title of 1 to 60 characters. Not content: it stands for a workspace name, which the server holds in plain text anyway, and keeping it out of the content list leaves `internal/e2ee` untouched. The guide says the titles are not end-to-end encrypted.

Both are written as whole values with last-writer-wins, like `all_workspaces_hidden` and `calendars_hidden`. A writer keeps entries of workspaces it does not know and drops an entry when it becomes empty. Clients read a malformed value or entry as none and keep it stored.

The overlay is applied to the row before `readThemeChoices`: `{...row, theme_light: override.light ?? row.theme_light, ...}`. Everything downstream (theme loading, the cache read by `appearance.js`, the native bars) works unchanged: the cache holds the theme last applied, which is the current workspace's, so the next start paints it before the first frame.

### D3. Background picture: device keys per workspace

`opentodo.backgroundPicture.ws.<id>` (mode) and `opentodo.backgroundPictureData.ws.<id>` (JPEG data URL), same validation as today. No mode key means "Same as Appearance". `opentodo.backgroundPictureWorkspace` names the workspace whose picture was applied last, so `appearance.js` picks the same keys before the first paint. A picture device storage refuses leaves the kept one, as today.

### D4. Tab title

`pageTitle()` takes the current workspace's title when it has one: "Today – Work"; otherwise the instance name or "OpenTodo" as today. In All workspaces, none.

## Data model impact

Two additive op fields on `user_prefs` (Schema in `internal/sync/ops.go`, generated TypeScript). No migration, no route, no outbound request. Image size and memory: unchanged.

## Risks

- Device storage: one picture per workspace (each a JPEG up to 1600 px). Storage refusal is handled as for Appearance's picture.
- A theme chosen for a workspace that is later deleted stays in the JSON until the person next writes the field; harmless and small.
