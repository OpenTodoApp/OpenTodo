# Design

## Context

`web/src/app/settingsSections.ts` holds the section table. Before this change Integrations held 7 pages, three of them AI pages (`assistant`, `mcp`, `tokens`). `web/src/app/router.ts` keeps `LEGACY_SUBPAGES` for in-place redirects. `AssistantsPanel` renders the endpoint and the connect dialog, then `AgentAccountsSection`.

## Decisions

**D1. A section of its own.** The section id is `ai`, in group `data`, listed before `integrations`. Three pages keep their existing ids (`assistant`, `mcp`, `tokens`), so only the section changes in every address.

**D2. Legacy addresses.** `LEGACY_SUBPAGES` maps `integrations/assistant`, `integrations/mcp` and `integrations/tokens` to `ai/…`. `LEGACY_SETTINGS_IDS.ai` opens `ai/assistant` with the `ai` anchor. The address is replaced in place, as the other redirects do.

**D3. Agent detail in a side drawer.** An open agent renders its `AgentTokens` and `A2AEditor` inside `Dialog placement="side"`. Closing the drawer calls the same `onSelect` that toggles the row, so the list state does not change. Below 640 px the drawer is a full-screen sheet, as the other side drawers are.

**D4. No new shortcut and no new data.** Pages and copy move; the ops and the API do not change.

## Interface budget (docs/interface-guide.md)

- The AI section has three pages, each under 1.5 screens once the agent list is in the drawer. The MCP page keeps one scroll region.
- No new primary sidebar destination; Settings stays one destination.
- No new shortcut is registered.

## Risks

- Bookmarks to `/settings/integrations/tokens` still open, through the redirect, but the redirect is client-side. The Go route validation only checks the `/settings` prefix, so nothing server-side changes.
- The agent list rows keep their actions; a row with three buttons still wraps on a 390 px screen. Tracked in tasks.md.
