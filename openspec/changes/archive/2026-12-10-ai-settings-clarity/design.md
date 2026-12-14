# Design

## Context

How Settings → AI works today:
- **Six sub-pages:** Assistant, Routines and memory, This device, Connected apps, Agent accounts and API tokens (`settingsSections.ts`, the open change `settings-ai`).
- **No overview on wide screens.** From 1024 px a section with sub-pages opens its first sub-page directly (settings-calm D1), so `/settings/ai` lands on Assistant and nothing says what the six pages are for.
- **Three server switches gate AI apps and agent accounts.** The endpoint (`mcpSettings.Enabled`), the owner's write switch (`WritesEnabled`) and each user's `allow_writes` (`/api/v1/me/agent-access`; for an agent account, its owner's). The web app already combines them in `writesAllowed(status, access)` (`web/src/lib/assistants.ts`).
- **Those switches live only on Connected apps.** Agent accounts (since #2744) only warns about them, with a link.

The assistant's own enablement (`getMyAssistant`) and consent are separate. They apply only to the chat inside OpenTodo and its routines.

## Goals / Non-Goals

**Goals:**
- A person who has never used AI in OpenTodo can tell, from one page, which of the three ways fits and whether it works yet.
- Every place that gives an AI access shows what that AI may do, and how to change it.
- Fewer pages and plain names, with every old address still working.

**Non-Goals:**
- No change to server-side permissions, scopes, routes or the op log.
- No change to the assistant chat, routines, memory or the A2A protocol.
- Agents are not added from the share dialog.

## Decisions

**D1. An overview that is shown on every width.** `SettingsSection` gets `overview: 'always'`. For AI, the section opens its overview at 1024 px and above instead of the first sub-page; every other section keeps settings-calm D1.

`SettingsPage` gets an optional `line()`: the one-line purpose shown under the row's name on the overview. The line appears only where the section asks for it, so other overviews keep their single-line rows.

States come from `settingsStatus.ts` as today:
- `ai/assistant`: Off, Needs your consent, On;
- `ai/apps`: Off, Read only, Read and change;
- `ai/agents`: None, or the number of active agents.

Routines and memory is a fourth row, set apart by a hairline and with no line. *Alternative considered:* a bespoke AI landing component with large cards. It was rejected because it would be a second overview pattern; the existing overview rows with an extra line stay within the interface guide's chrome budget.

**D2. Four pages; tokens back to Integrations.** `ai/device` is removed and its rows (`part === 'device'`) render at the end of `ai/assistant` under a "This device" heading. They are already device-scoped and labelled so.

`ai/mcp` becomes `ai/apps`. `ai/tokens` becomes `integrations/tokens`, which the account-access spec already names. In `LEGACY_SUBPAGES`:
- `ai/device` → `ai/assistant` (anchor `assistant-device`);
- `ai/mcp` → `ai/apps`;
- `integrations/mcp` → `ai/apps`;
- `ai/tokens` → `integrations/tokens`.

The help ids keep their names (`settings/assistants`, `settings/tokens`), so the guide links do not churn. The search index (`settingsIndex.ts`) moves its entries.

**D3. One "What AI may do" component.** `AiAccessLine` reads `getMcpSettings()` and `getAgentAccess()` once per mount and derives one of three answers:

| Answer | When |
| --- | --- |
| Nothing | `!status.enabled` |
| Read your tasks | enabled, but `!writes_enabled` or `!allow_writes` |
| Read and change your tasks | all three on |

It names the first switch that is off and whose it is. It renders the owner switches (when `isOwner`) and the user's switch inline as `Switch` controls that call the existing routes. It publishes changes through a tiny module-level store (`aiAccessStore`) so every mounted line updates at once. It is used on AI apps (above the connect action), in the agent panel and in the token dialog (AI app scope).

On AI apps, the owner's two switches and the OAuth apps sit in a "For everyone on this server" group at the bottom of the page, after the viewer's own line and Connect an app, as on Agent accounts. The access line there only offers the user's switch, so no control appears twice.

**D4. Guided agent creation.** `NewAgentDialog` has three steps with a step indicator (`1 Name · 2 Projects · 3 Token`):
- **Step 1** calls `createAgent` on Continue.
- **Step 2** reuses `AgentProjects` from #2744. Each switch applies at once, as in the panel.
- **Step 3** calls `createAgentToken` once, on entering the step. It shows `SecretReveal`, the endpoint from `getMcpSettings().endpoint`, a JSON snippet with both, and `AiAccessLine`.

Closing early keeps what exists. The panel's order is Projects, Tokens, the access line, then a collapsed "Hand tasks to another service" (the existing A2A editor), then Disable and Delete. The owner's A2A switch moves to the bottom of the page in a "For everyone on this server" group.

**D5. Names.** These are copy changes in the settings copy table and the component strings, across every shipped locale:
- the `agent` scope badge and choice read "AI app" (the API value stays `agent`);
- the owner switches read "AI apps may connect" and "AI may change tasks";
- the user switch reads "Let AI apps and agents change my tasks".

The StepGuide boxes on Connected apps and Agent accounts are removed. The server's write-gate messages and the CLI name `Settings → AI → AI apps`.

**D6. The open `settings-ai` change.** Its ADDED requirement lists six pages. Its delta is edited to the four pages of this change, so archiving both leaves one consistent `settings-navigation` and `ai-settings`.

**Data model:** none. No new field, route or migration; image size and memory are unchanged.

**Interface budget** (docs/interface-guide.md):
- The overview is a Settings page, with no task list, so the "2 rows of chrome above a list's first item" and "7 task properties" limits do not apply.
- No sidebar destination is added (still 6).
- One scroll region per page, and the dialog scrolls inside itself (at most 2 regions).
- No new shortcut.
- Settings page length: AI pages stay within 1.5 screens, except Assistant for the owner, which settings-navigation already exempts as a set-up page.

## Risks / Trade-offs

- **Moving API tokens again two days after settings-ai moved them in.** The redirect keeps old links working, and 1.18.0 is the first release with either location, so no released user sees two moves.
- **The access line in three places could drift.** One component and one store make them read the same answer.
- **Step 3 makes a token even if the user only wanted A2A.** The token can be revoked from the panel. A2A needs no token, but nearly every agent does.
- **Translations of new copy in 13 locales.** They are written with the change; the catalogue tests fail if any is missing.
