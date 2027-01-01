# Design: Hide or show any sidebar destination

## Decisions

### Store hidden primary destinations in `user_prefs.sidebar_destinations` with a `-` prefix
Each hidden default-primary destination is stored as `-<id>` (for example `-anytime`, `-views`) in the existing comma-separated `user_prefs.sidebar_destinations` string, alongside promoted ids (`completed`, `trash`, …).

- **Data model impact**: None. No new op field, no schema change, no migration, no API surface change. `sidebar_destinations` is already synced through the op log, editable offline, exported/imported, and converges by last-writer-wins.
- **Backward compatibility**: Older clients split `sidebar_destinations` on commas, ignore entries outside `PROMOTABLE`, and preserve unknown entries when toggling promotions. They continue showing the default primary destinations without error and without stripping `-<id>` tokens.
- **Alternative rejected**: Adding a new `user_prefs.sidebar_hidden` field. Rejected because visibility of sidebar destinations is already governed by `sidebar_destinations`, and a second field would split one preference across two LWW fields and require an op schema addition.

### Hidden primary destinations move into More
Turning off a default-primary destination removes it from the primary sidebar list and places it in **More** (the More menu on desktop, the inline More group on touch).

- Nothing becomes unreachable, and existing `g` keyboard shortcuts and the command palette continue working.
- In All workspaces mode (`all = true`), the sidebar keeps its fixed combined destinations (`all-workspaces` D8).
- On phones, the tab bar continues reading `tab_bar` / `sidebar_order` as specified; hiding a destination affects the primary sidebar / drawer destinations.

### Uniform switches in Settings → Appearance → Layout
Every row in `SidebarView` renders the same `Switch` control (`Show {name} among the primary items`), reusing the existing translated string with no new locale keys required. Default-primary rows start checked (`true`), promotable rows start unchecked (`false`).

## Interface budget and dependencies

- **Dependencies**: None added; zero container image size or runtime memory impact.
- **Interface budget**: No new screen, no new chrome row, no new shortcut. Default primary sidebar destinations remain 6 (within the 6-destination budget in `docs/interface-guide.md`) and users can now show fewer than 6.
