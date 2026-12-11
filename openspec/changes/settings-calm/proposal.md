# Proposal

## Why

Even after `settings-rethink` (search across every row, `General › Features`, and the desktop Settings home), Settings still feels dense, chaotic, and overwhelming. Measuring all 60 Settings routes with `scripts/ux-audit/settings-heights.mjs` shows two opposing problems:
- **6 pages exceed the 1.5-screen ceiling on desktop (11 on phones)** — led by `Appearance › Theme` (2,004 px / 2.5 screens desktop, 3,265 px / 3.87 screens phone), `Server › Audit` (1,461 px), `Integrations › Assistant` (1,372 px), `About` (1,331 px), `Integrations › MCP` (1,320 px), and `Notifications › Push` (1,312 px).
- **~43 routes are either dead-end duplicate overviews on desktop** (the right pane repeats the exact sub-page list already expanded in the left sidebar) **or 1–3 row stubs**, forcing constant clicking across 12 sections and 49 sub-pages.
- **Inner configuration flows are inconsistent and cluttered**: `AI assistants (MCP)` nests bordered boxes inside flat sections and keeps a 3-step CLI/JSON tutorial permanently expanded; `Users and invitations` stacks two separate panels and 5 dialogs; `Theme and density` dumps 16 multi-color theme cards and 9 accent cards simultaneously; `Quick add` displays 10 disabled language checkboxes even when following browser languages.

This change makes Settings calm, scannable, and consistent — eliminating desktop duplicate overviews, consolidating tiny fragmented sub-pages, adding progressive disclosure to heavy pages, and unifying messy inner-section flows (AI, People, Calendars, Backups, Audit).

## What Changes

Delivered in three phases, each shippable on its own:

1. **Navigation consolidation & calmer row rhythm.**
   - On wide screens (≥ 1024 px), clicking a section in the navigation pane opens its first page directly instead of a dead-end overview page that repeats the sidebar list. (Below 1024 px, the mobile drill-down list stays unchanged.)
   - Consolidate tiny 1–3 row sub-pages into cohesive pages: merge `Task details` into `Appearance`; merge `Language`, `Date and time`, and `Calendar grid` into `Language & time`; merge `CalDAV`, `Calendar feeds`, and `Calendar sync` into a single `Calendars` page; group `In-app assistant` and `External AI clients (MCP)` clearly under `AI`; consolidate tiny 1-row server toggles (`Attachments`, `Maps`, `Task lists`, `Automations`, `Speech`) into `Server › Defaults & services`. All legacy `/settings/<section>/<page>` addresses redirect cleanly.
   - Give `SettingsSection` and `SettingRow` calmer spacing (`space-y-10` between sections, slightly relaxed row padding, no ad-hoc bordered boxes nested inside flat sections) and widen constrained `<Select>` controls so labels never truncate.
2. **Progressive disclosure on heavy pages (every page ≤ 1.5 screens).**
   - `Appearance › Theme`: show only the active mode's themes (or a Light / Dark toggle under System) in a compact swatch strip, replace the 9 large accent preview cards with a compact swatch row + `Custom`, and move `Your themes` / `Import` / `Download template` into a `Customize themes…` dialog.
   - `About`: replace 8 stacked full `SettingRow` link rows with a compact version/license header, a 2-column link strip, a collapsible What's new section, and Support.
   - `Capture › Quick add`: hide the 10-language NLP checkbox grid while `Follow browser languages` is checked.
   - `Notifications › Push`, `Server › Branding`, and `Server › Audit`: remove nested bordered boxes, move Audit retention/export settings into a compact `Settings…` popover/disclosure above the log, and tuck Branding's custom server themes behind a disclosure/dialog.
3. **Cleaner inner-section interaction flows.**
   - **External AI clients (MCP):** remove the nested bordered `OwnerSwitches` box; separate server policy from personal access; replace the permanent 3-step tutorial/JSON/CLI wall with a clean endpoint/status summary + a **Connect a client…** dialog + a compact Connected apps (OAuth) list.
   - **In-app assistant:** keep the page focused on active provider/model summary + `Configure…` button, with Memory, Routines, and on-device details behind clean disclosures.
   - **People (Users & invitations):** unify `UsersPanel` and `MembersPanel` under one page with a segmented filter (**Users** · **Invitations** with pending count) and a single primary **Invite someone** CTA; keep all user row actions in one predictable overflow menu.
   - **Backups:** replace the inline `Change settings` form expansion with a **Configure…** dialog matching Assistant and Webhooks, keeping the main page a calm status + recent runs + restore view.

- **BREAKING**: none. No new mandatory environment variables, no op log schema changes, no API changes, and all existing `/settings/...` bookmarks and anchors keep working via redirect.
- **Out of scope**: changing what any preference or API endpoint does, new server features, mobile native shell settings screens (`mobile/`), and changing the search index or Features page introduced by `settings-rethink`.
- **ROADMAP.md**: advances the `UX polish (2026-11 feedback)` table (builds directly on `settings-rethink`).

## Capabilities

### New Capabilities

None. All changes refine existing Settings navigation, appearance, and MCP configuration behaviors.

### Modified Capabilities

- `settings-navigation`: desktop sections open their first page directly instead of a duplicate overview; fragmented sub-pages are consolidated with legacy redirects; `SettingsSection`/`SettingRow` rhythm and select widths are refined; `About`, `Capture › Quick add`, `Notifications › Push`, `People`, `Calendars`, `Backups`, and `Server` use consistent progressive disclosure and summary + dialog flows; every Settings page stays within 1.5 screens at 1280×800 and 390×844.
- `appearance-preferences`: `Appearance › Theme` shows only the active mode's themes (or a Light/Dark switch under System), compact accent swatches, and moves custom theme management behind a `Customize themes…` dialog.
- `mcp-server`: the Settings screen for external AI assistants (MCP) separates server policy from personal access and moves the 3-step token/client configuration flow into a focused `Connect a client…` dialog.

## Impact

- Web client: `web/src/app/SettingsView.tsx`, `settingsSections.ts`, `settingsPages.tsx`, `settingsIndex.ts`, `web/src/ui/patterns/SettingsSection.tsx`, `AppearanceSection.tsx`, `ThemeRow.tsx`, `AboutSection.tsx`, `QuickAddSettings.tsx`, `NotificationsSettings.tsx`, `AssistantsPanel.tsx`, `assistant/AssistantSettings.tsx`, `UsersPanel.tsx`, `MembersPanel.tsx`, `BackupsPanel.tsx`, `AuditPanel.tsx`, `BrandingPanel.tsx`, and `web/src/lib/settingsCopy.ts`.
- Tests & baselines: `settingsAnatomy.test.tsx`, `settingsCopy.test.ts`, `scripts/ux-audit/settings-heights.mjs` (`STRICT=1`), Storybook stories and visual baselines.
- Docs: `docs/interface-guide.md` (Settings section), `docs/settings.md`, and `ROADMAP.md`.
- APIs, op log, dependencies: none. Zero bundle or container size increase.
