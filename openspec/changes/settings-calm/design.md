# Design

## Context

See `proposal.md` for motivation and height measurements from `scripts/ux-audit/settings-heights.mjs`. This change builds directly on `spec/settings-rethink` (generated settings index, full-width search, `General › Features`, and the desktop Settings home at `/settings`).

Today:
- `SettingsView.tsx` renders `SettingsOverviewPage` whenever a section with sub-pages is opened at `/settings/<section>`, even at ≥ 1024 px where `PanePages` already lists those exact sub-pages in the left navigation pane.
- `settingsSections.ts` defines 12 sections and 49 sub-pages, many holding 1–3 rows while 6 pages exceed 1.5 screens at 1280×800 (`appearance/theme` at 2,004 px, `server/audit` at 1,461 px, `integrations/assistant` at 1,372 px, `about` at 1,331 px, `integrations/mcp` at 1,320 px, `notifications/push` at 1,312 px).
- Inner panels mix 4 inconsistent patterns (instant save, `SettingsSaveBar`, inline `Change settings` expansion in `BackupsPanel`, permanent 3-step tutorial in `AssistantsPanel`, stacked dual panels in `AdministrationSections`, and ad-hoc bordered boxes inside flat `SettingsSection`s).

## Goals / Non-Goals

**Goals:**
- Every Settings page stays ≤ 1.5 screens tall at 1280×800 and 390×844 (`settings-heights.mjs STRICT=1`).
- Zero duplicate overview pages on desktop (≥ 1024 px).
- One predictable pattern for complex configs: summary rows + focused `Dialog` (or `SettingsSaveBar` for compact multi-field forms).
- Preserve all legacy `/settings/<section>/<page>` URLs and anchors via in-place redirects.

**Non-Goals:**
- Changing any preference semantics, op log fields, or REST API contracts.
- Rewriting the Settings search index or `General › Features` (already handled by `settings-rethink`).
- Touching `mobile/` native settings screens.

## Decisions

**D1. Direct-open first sub-page on desktop (≥ 1024 px).**
In `SettingsView.tsx`, when `twoColumn` is true and a section has `visiblePages.length > 0` with no `pageId`, redirect in place (`replace: true`) to its first visible sub-page. Below 1024 px, keep `SettingsOverviewPage` so phones retain the drill-down list.
*Alternative considered:* Hide `PanePages` in the sidebar and keep overviews. Rejected because it forces an extra click on desktop for every section.

**D2. Sub-page consolidation with legacy route map.**
Consolidate tiny sub-pages in `settingsSections.ts` and `settingsPages.tsx`:
- `appearance`: `theme` (Theme & density) and `layout` (Sidebar + Task details). Legacy `appearance/sidebar` and `appearance/task-details` redirect to `appearance/layout` with anchors.
- `language`: single page holding Language, Date & time, and Calendar grid (no sub-pages). Legacy `language/*` redirect to `language`.
- `integrations`: unify `caldav`, `calendar-feeds`, `calendar-sync` into `integrations/calendars` (with segmented tabs: Sync, Feeds, CalDAV); keep `integrations/assistant` (In-app assistant) and `integrations/mcp` (External AI clients) clearly named and adjacent.
- `server`: consolidate `attachments`, `maps`, `task-lists`, `automations`, `speech` into `server/defaults` (Defaults & services), keeping `backups`, `outgoing-email`, `branding`, `defaults`, and `audit`.
Legacy sub-page redirects are handled in `SettingsView.tsx` via a `LEGACY_SUBPAGES` map alongside `LEGACY_SETTINGS_IDS`.

**D3. Theme & density progressive disclosure.**
In `AppearanceSection.tsx` and `ThemeRow.tsx`:
- When `mode === 'system'`, render a Light / Dark segmented switch above one theme grid instead of stacking both Light (7 cards) and Dark (9 cards) grids.
- Render accents as a compact single-row swatch strip (small pill/circle swatches + `Custom` button) instead of 9 tall preview cards.
- Move `Your themes`, `New theme`, `Import`, and `Download template` into a `Customize themes…` `Dialog` opened from a single `SettingRow` button.

**D4. Consistent summary + Dialog pattern for heavy inner panels.**
- **MCP (`AssistantsPanel.tsx`):** Remove the bordered `OwnerSwitches` wrapper; render server switches and personal write switch as standard `SettingRow`s; replace the inline `<ol data-mcp-steps>` wall with an Endpoint summary row + primary `Connect a client…` button opening `ConnectClientDialog` (reusing the existing step UI inside `Dialog`).
- **People (`UsersPanel.tsx` + `MembersPanel.tsx`):** Render a segmented switch (`Users` | `Invitations (n)`) and a single top `Invite someone` button, showing only the active tab's list.
- **Backups (`BackupsPanel.tsx`):** Move the `editing` inline form into a `Dialog` opened by `Configure…`, keeping the main page to Status, Last run, `Back up now`, Recent runs, and Restore.
- **Audit (`AuditPanel.tsx`):** Move retention/export controls into a compact disclosure/popover above the audit table.
- **About (`AboutSection.tsx`) & Quick add (`QuickAddSettings.tsx`):** Render `About` links as a compact 2-column grid instead of 8 `SettingRow`s; hide the 10-language NLP checkbox list in `QuickAddSettings` when `Follow browser languages` is checked.

**D5. Calmer row rhythm & non-truncating selects.**
In `web/src/ui/patterns/SettingsSection.tsx`, adjust section spacing (`space-y-10` in `SettingsView.tsx`), relax `SettingRow` padding (`py-3.5`), and allow `<Select>` controls in `data-setting-control` to size cleanly (`min-w-44 max-w-full`) so labels like `"Use the server default (Select, then open)"` do not truncate prematurely at 1280 px.

## Data Model & Dependency Impact

- **Data model / op log:** None. All preferences write the exact same `user_prefs` op fields and REST endpoints as today.
- **Dependencies / container size / memory:** None. Zero new packages; uses existing `Dialog`, `SegmentedControl`, `SettingRow`, and `SettingsSection` primitives from `web/src/ui`.

## Interface Budget

Per `docs/interface-guide.md` and `web/src/app/budget.json`:
- **Vertical scroll regions:** 2 (navigation pane + page content; limit 3).
- **Rows of chrome above first item:** 1 (compact header / search; limit 2).
- **Primary sidebar destinations:** Unchanged (≤ 6).
- **Task properties:** Not applicable.
- **Keyboard shortcuts:** No new shortcuts added; `/` and modal Escape/focus-return follow existing registry and `Dialog` behavior.

## Risks / Trade-offs

- **Existing tests & stories asserting old sub-page URLs or inline MCP/Backups DOM** → Mitigation: keep legacy URL redirects in `SettingsView.tsx`, update affected unit/anatomy tests and Storybook stories in the same phase, and run `make check` + `settings-heights.mjs STRICT=1`.
- **Copy lint (`settingsCopy.test.ts`) and 6-language i18n (`make i18n-check`)** → Mitigation: keep all new labels ≤ 4 words and descriptions ≤ 90 chars in `settingsCopy.ts` and update locale files together.

## Migration Plan

- Phase 1 (Navigation & rhythm), Phase 2 (Heavy pages & progressive disclosure), and Phase 3 (Inner-section flows: MCP, People, Calendars, Backups) can each land and be verified independently on `spec/settings-calm`.
- Rollback is a clean git revert with zero data or schema migration required.
