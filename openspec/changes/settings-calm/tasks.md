# Tasks

## 1. Navigation consolidation & calmer row rhythm

- [x] 1.1 Done by `settings-see-and-try` (each page opens on its settings; detail views instead of overviews; legacy addresses repaired). Was: Update `web/src/app/SettingsView.tsx` so sections with sub-pages open their first visible sub-page directly at ≥ 1024 px (`twoColumn`) while keeping the mobile overview drill-down below 1024 px, and add `LEGACY_SUBPAGES` in-place redirects; verify with `cd web && npm test -- src/app/settingsNavigation.test.tsx`.
- [x] 1.2 Done by `settings-see-and-try` (Appearance, Today, Tasks, Reminders, Capture, Account and Integrations each on one page; Layout as Appearance's detail view; maps on Server › Defaults). Was: Consolidate fragmented sub-pages in `web/src/app/settingsSections.ts`, `web/src/app/settingsPages.tsx`, and `web/src/lib/settingsCopy.ts` (`appearance/layout` merging Sidebar + Task details, single-page `language`, `integrations/calendars`, `server/defaults`), update locale strings, and verify with `cd web && npm test -- src/lib/settingsCopy.test.ts src/app/settingsAnatomy.test.tsx && make i18n-check`.
- [ ] 1.3 Refine `web/src/ui/patterns/SettingsSection.tsx` and `SettingsView.tsx` spacing (`space-y-10` between sections, `py-3.5` row rhythm, non-truncating select widths in `data-setting-control`), and verify with `cd web && npm test -- src/app/settingsAnatomy.test.tsx && npm run build`.

## 2. Progressive disclosure on heavy pages (≤ 1.5 screens)

- [ ] 2.1 Redesign `web/src/app/AppearanceSection.tsx` and `web/src/app/ThemeRow.tsx` to show one theme list at a time (Light/Dark switch under `system`), a compact single-row accent swatch strip, and a `Customize themes…` dialog for custom themes/import/template; update `appearanceSettings.stories.tsx` and verify with `cd web && npm test -- src/app/appearance`.
- [ ] 2.2 Simplify `web/src/app/AboutSection.tsx` (compact 2-column link strip instead of 8 `SettingRow`s) and `web/src/app/QuickAddSettings.tsx` (hide per-language NLP checkboxes while "Follow browser languages" is checked); verify with `cd web && npm test -- src/app/settingsAnatomy.test.tsx`.
- [ ] 2.3 Remove nested bordered boxes in `web/src/app/NotificationsSettings.tsx` and `web/src/app/TwoFactorPanel.tsx`, move retention/export controls in `web/src/app/AuditPanel.tsx` into a compact disclosure above the log, and tuck custom server themes in `web/src/app/BrandingPanel.tsx` behind a disclosure/dialog; verify with `cd web && npm test && npm run build`.

## 3. Inner-section interaction flows (AI, People, Calendars, Backups)

- [ ] 3.1 Overhaul `web/src/app/AssistantsPanel.tsx` (remove bordered `OwnerSwitches`, separate server policy from personal access, move the 3-step endpoint/token/snippet flow into a `Connect a client…` `Dialog`) and tighten `web/src/app/assistant/AssistantSettings.tsx` disclosures; verify with `cd web && npm test -- src/app/assistants`.
- [ ] 3.2 Unify `web/src/app/UsersPanel.tsx` and `web/src/app/MembersPanel.tsx` under a segmented `Users` / `Invitations (n)` view with a single top `Invite someone` CTA and consistent row overflow menus; verify with `cd web && npm test -- src/app/users`.
- [ ] 3.3 Move `web/src/app/BackupsPanel.tsx` inline `Change settings` form into a `Configure…` `Dialog` and unify `integrations/calendars` (`CalendarSyncPanel`, `CalendarFeedsPanel`, `CaldavPanel`) under segmented tabs; verify with `cd web && npm test -- src/app/backups src/app/calendarSyncSettings.test.tsx`.

## 4. Docs, heights verification & final checks

- [ ] 4.1 Update `docs/interface-guide.md` and `docs/settings.md` (ROADMAP.md stays as it is, maintainer 2026-12-22), and add `changelog.d/Changed/settings-calm.md`; verify with `make docs && make docs-check`.
- [ ] 4.2 (Shared with `settings-see-and-try` 3.4.) Run `STRICT=1 node scripts/ux-audit/settings-heights.mjs` against the rebuilt binary to confirm every Settings page is ≤ 1.5 screens at 1280×800 and 390×844 with 0 touch controls under 44 px, and run `make check`.

## Workflow follow-up

- Archive the change with `openspec archive settings-calm` after review and verify `openspec validate --all --strict`.

## 5. Feedback round (2026-12-09)

Done in this round:

- [x] 5.1 About: Buy me a coffee and Sponsor on GitHub are equal buttons with icons, and a thank-you line (`web/src/app/AboutSection.tsx`).
- [x] 5.2 Delivery channel, issue connection and webhook forms open as a side drawer (`Dialog` `placement="side"`) in `web/src/app/NotificationChannelEditor.tsx`, `web/src/app/IssueEditor.tsx` and `web/src/app/WebhooksPanel.tsx`.
- [x] 5.3 Security holds end-to-end encryption, the sessions and recent activity; `account/activity` and `account/encryption` redirect to `account/security` (`web/src/app/settingsPages.tsx`, `web/src/app/router.ts`).
- [x] 5.4 The AI section is split out of Integrations (see `openspec/changes/settings-ai`).
- [x] 5.5 The Data, People and Server options are written up for a decision (see `openspec/changes/settings-explorations`).

Not done in this round:

- [ ] 5.6 Profile: a compact identity row with inline edit.
- [ ] 5.7 How you work: its own Profile block with corrected spacing, icons on the three methods, and "Open loops" as a link; Daily focus, Features and Start guide after it.
- [ ] 5.8 Workspaces: an inline form instead of a dialog, and features as a grid of toggle tiles.
- [ ] 5.9 Layout: flatten the nested elements.
- [ ] 5.10 Maps, Weekly digest and Email to task: spacing.
- [ ] 5.11 The Serviceworker test: fixed by building into a clean `dist` (`web/package.json` build step); the full `make check` was not re-run after this round.
