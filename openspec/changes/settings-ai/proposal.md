# Proposal

## Why

The AI settings are spread over two sections. The in-app assistant, the MCP endpoint and API tokens sit under Integrations next to calendars and webhooks, and the agent accounts sit inside the MCP page, where they read as one long list. A person who wants to connect an assistant or manage an agent has to know which section holds which part. This is the second round of the settings feedback on `settings-calm`: "agent accounts is a very important feature and looks shitty".

## What Changes

- A new Settings section **AI** (group Data, before Integrations) with three pages: **Assistant** (the in-app assistant), **AI assistants (MCP)** (the endpoint, the connect dialog and the agent accounts) and **API tokens**.
- **Integrations** keeps **Calendars**, **Issues**, **Webhooks** and **Links to other apps**.
- Opening an agent account shows its tokens and agent-to-agent setup in a side drawer (`Dialog` with `placement="side"`) instead of a box that expands inside the list.
- Old addresses redirect in place: `integrations/assistant`, `integrations/mcp` and `integrations/tokens` open the matching `ai/` page, and `ai` opens `ai/assistant`. The `ai` anchor on the assistant page stays.
- Search, the command palette, the assistant's "set it up" link and the page leads follow the move. The in-app help still names the same screens.

## Out of scope

- Maps stays in General and Server (`general/maps`, `server/defaults`).
- No server API, op-log or schema change. Tokens and agents behave as before.
- The agent list row actions (Manage, Disable, Delete) stay on the row. Moving them into the drawer is a follow-up.
- Screenshots and the strict heights audit are not part of this round.

## Roadmap

Advances the `settings-calm` row in `ROADMAP.md` (UX polish, 2026-11 feedback).
