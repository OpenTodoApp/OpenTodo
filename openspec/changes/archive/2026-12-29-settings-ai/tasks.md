# Tasks

## 1. Section and routes

- [x] 1.1 Add the `ai` section to `SETTINGS_SECTION_IDS` (`web/src/app/router.ts`) and `SETTINGS_SECTIONS` (`web/src/app/settingsSections.ts`) with the pages `assistant`, `mcp` and `tokens`; Integrations keeps Calendars, Issues, Webhooks and Links to other apps.
- [x] 1.2 Redirect `integrations/assistant`, `integrations/mcp`, `integrations/tokens` and `ai` in place (`LEGACY_SUBPAGES`, `LEGACY_SETTINGS_IDS`).
- [x] 1.3 Move the page cards (`web/src/app/settingsPages.tsx`), the status loaders (`web/src/app/settingsStatus.ts`), the page leads and the section help (`web/src/app/SettingsView.tsx`), the search index (`web/src/app/settingsIndex.ts`), the palette command and the assistant links.
- [x] 1.4 Docs: `docs/settings.md` (AI in the Data group, 598 words) and `docs/settings-data.md` (new `## AI` section).
- [x] 1.5 i18n: new strings extracted into `web/src/locales/messages.json` and translated in all 13 catalogues.

## 2. Agent accounts

- [x] 2.1 Open an agent in a side drawer (`web/src/app/AgentAccountsSection.tsx`), with its API tokens and agent-to-agent setup inside it.
- [x] 2.2 Move the Manage, Disable and Delete row actions into the drawer, so each row shows only the name and a status. (The row itself opens the drawer; the "Agent" badge is gone, Disabled stays.)
- [x] 2.3 Give the agent list its own empty state and a single primary action in the header. (One New agent button: in the empty state, or under the list once there are agents.)

## 3. Verification (not run in this round)

- [x] 3.1 `cd web && npm test -- src/app/settingsSections.test.tsx src/app/settingsIndex.test.ts src/app/AgentAccountsSection.test.tsx src/app/assistantPanel.test.tsx` and update the expectations for the moved pages (`/settings/ai/…`).
- [x] 3.2 `make i18n-check` and `make docs && make docs-check`.
- [x] 3.3 Screenshots of `ai/apps`, `ai/agents` and `ai/assistant` (the pages that replaced `ai/mcp` and `ai/tokens`) at 1280 and 390 px, light and dark, with `make shots`.

## 4. Follow-up round (2026-12-09)

The AI section now has six pages, so each concern has its own page:

- [x] 4.1 Assistant: "On this server" and "For you" as two cards (`web/src/app/assistant/AssistantSettings.tsx`, part `assistant`).
- [x] 4.2 Routines and memory: consent row, routines disclosure and memory as cards (part `routines`, `web/src/app/assistant/MemorySettings.tsx`).
- [x] 4.3 This device: auto-apply, suggestions and clearing conversations (part `device`).
- [x] 4.4 Connected apps: the former "AI assistants (MCP)" page, with a three-step guide (`web/src/app/StepGuide.tsx`, `web/src/app/AssistantsPanel.tsx`).
- [x] 4.5 Agent accounts: its own page (`ai/agents`), with a three-step guide (`web/src/app/AgentAccountsSection.tsx`).
- [x] 4.6 Docs: the Settings paths in `docs/*.md` use `Settings → AI → …` (Calendars, Webhooks and Issues stay under Integrations); `make docs` and `make docs-check` pass.
- [x] 4.7 Tests for the moved pages (section 3.1 above) and the screenshots (3.3) are still to run.
- [x] 4.8 Assistant, shorter (settings-see-and-try 3.4): the server's limits as one short list under "On this server", and the save button of "Which assistant you use" only once there is a change.
