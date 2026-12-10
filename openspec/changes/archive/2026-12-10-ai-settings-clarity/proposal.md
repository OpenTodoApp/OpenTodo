# Proposal

## Why

Settings → AI can only be used by someone who already knows how it works. On 2026-12-09 the maintainer created an agent account and a token, and the token "had no permissions with no way to add them". Three separate things were wrong:
- the agent could not join a project (fixed in #2744);
- the two switches that allow changes live on another page (Connected apps);
- the error named a path that no longer exists.

More broadly, the section has six pages and three overlapping ways to give an AI access (an AI app over OAuth, an "Assistant"-scoped API token, an agent account). Nothing says which to pick. The word "Assistant" means both the chat inside OpenTodo and a token scope, and jargon (MCP, A2A, agent card) is in the titles. This must be fixed before 1.18.0, which is the first release to ship agent accounts and the new Settings.

## What Changes

**The AI section's front page**
- `/settings/ai` becomes the AI overview instead of jumping to Assistant. It starts from what you want to do, with one row per way and its state in a word:
  - **Assistant**: chat with AI inside OpenTodo (Off, Needs your consent, On).
  - **AI apps**: let Claude, ChatGPT or another app use your tasks (Off, Read only, Read and change).
  - **Agent accounts**: give an AI its own account to assign tasks to (None, or the number of agents).
  - **Routines and memory**: in a quieter row below the three.

**Fewer pages: six become four**
- **This device** joins the Assistant page. Its rows already say "this device".
- **API tokens** go back to Integrations, which is where scripts and the command line belong and where the account-access spec places them.
- **Connected apps** is renamed **AI apps**.
- The old addresses `ai/device`, `ai/mcp` and `ai/tokens` open the new page in place.

**Permissions shown where access is given**
- One line, **What AI may do**, reads "Nothing", "Read your tasks" or "Read and change your tasks". It names which switch is missing and whose it is, with the switch itself when it is yours or you own the server.
- The line appears in three places:
  - on the AI apps page;
  - in an agent account's panel;
  - in the token dialog when the AI app scope is chosen.
- The server owner's switches sit in a "For everyone on this server" group on AI apps, as they already do on the Assistant page.

**Agent set-up as one guided flow**
- **New agent** opens a dialog with three steps:
  1. A name.
  2. The projects it works in, with a switch for each.
  3. Its token, shown once, with the endpoint and a "how to connect" snippet.
- Managing an agent stays in its side panel.
- Handing tasks to a remote agent (A2A) moves into that panel under **Hand tasks to another service**. The server owner's switch moves to the bottom of the page, in the "For everyone on this server" group.

**Plain names**
- The token scope "Assistant" reads **AI app**.
- "Allow AI assistants" reads **AI apps may connect**.
- "AI assistants may make changes" reads **AI may change tasks**.
- MCP and A2A appear only inside details (the connect dialog, the remote-agent form), never in page titles or row labels.
- The three-step "How … works" guide boxes on Connected apps and Agent accounts are removed. The overview and the guided flow replace them.

## Capabilities

### New Capabilities
- `ai-settings`: the AI section of Settings, covering:
  - its overview and its pages;
  - the "What AI may do" line;
  - the guided agent set-up;
  - the plain names of AI access.

### Modified Capabilities
- `mcp-server`: "Settings screen for assistants". The page is named AI apps, the owner's switches sit in a "For everyone on this server" group, and the user's switch is shown through "What AI may do".
- `account-access`: "API tokens in Settings". The token list lives in Integrations again, and the `agent` scope's badge and choice read "AI app" with the access line.

## Impact

- **Web:**
  - `web/src/app/settingsSections.ts`, `router.ts` (the AI overview, redirects) and `settingsStatus.ts` (state words).
  - `AssistantsPanel.tsx`, `AgentAccountsSection.tsx`, `TokensSection.tsx`, `assistant/AssistantSettings.tsx` and `settingsIndex.ts` (search).
  - The settings copy table, all shipped locales, and the settings stories and their visual baselines.
- **Server:** no new route or field. Error and CLI texts that name settings paths change.
- **Docs:**
  - the `docs/settings*.md` pages, `ai-and-agents.md`, `mcp.md`, `a2a.md` and `api.md` where they name pages;
  - the help ids of the AI pages;
  - the docs screenshots of the AI pages.
- **Specs:** the open change `settings-ai` names six pages. Its delta is updated to the four pages here, so both archive consistently.
- **Not a breaking change:** no new environment variable and no op-log change. Old settings addresses keep working.
- **Out of scope:**
  - any change to what the assistant, MCP, tokens or agents can do on the server;
  - the in-app assistant's chat;
  - the share dialog's "AI assistants" row (agent-project-exclusion);
  - adding agents from the share dialog (they are added from their own panel since #2744).
- **Roadmap:** it continues the Settings work of `settings-ai` and `settings-calm` and makes `agent-accounts` usable. It adds a row to ROADMAP.md's in-progress table.
