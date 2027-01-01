---
title: "Settings: AI"
summary: "The AI section of Settings: the assistant, AI apps such as Claude or ChatGPT, agent accounts, routines and memory, and what AI may do."
audience: user
section: Guides
specs: [ai-settings, agent-accounts]
screens: [settings/ai#settings-ai, settings/assistants#settings-ai]
order: 142
---

# Settings: AI

<picture><source srcset="images/settings-ai-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/settings-ai-light.webp" alt="Settings, the AI overview: Assistant, AI apps and Agent accounts, each with a line on what it is for and its state, then Routines and memory."></picture>

The **AI** section of [Settings](settings.md) opens on an overview of the three ways to use AI, each with a line on what it is for and its state in a word:

- **Assistant** (Off, Needs your consent, On): chat with AI inside OpenTodo, when the server owner has turned it on — your consent, which assistant you use (the server's, or your own Anthropic, OpenAI or Gemini provider, model and key, if allowed), this month's usage, and (for the owner) the server's provider, models, keys and monthly allowance. Its **This device** group holds **Small changes without review**, **Suggest after adding** and **Clear conversations on this device**, stored only on the device you are on. See [AI assistant](assistant.md) and [Assistant settings](assistant-settings.md).
- **AI apps** (Off, Read only, Read and change): let Claude, ChatGPT, Cursor or another app use your tasks, with a token or by signing in with OAuth. **Connect an app** walks through the endpoint, a token and the app's configuration. The token is for apps you paste one into, such as Claude Desktop or Claude Code; ChatGPT, claude.ai and Gemini sign in with OAuth instead ([OAuth clients](mcp-oauth.md)). The tokens you create there are listed, and revoked, under **Settings → Integrations → API tokens** (**Your tokens**). **Instructions for AI apps** holds your conventions, such as how to title a task, sent to every app when it connects ([Your own instructions](mcp.md#your-own-instructions)). See [AI assistants (MCP)](mcp.md).
- **Agent accounts** (None, or how many): give an AI its own account to assign tasks to. **New agent** asks for a name, the projects it works in and then shows its token once, with the endpoint. An agent sees only the projects it works in, and every change carries its name; **All your projects in** a workspace adds every project you own or administer there, now and later ([agent accounts](mcp.md#agent-accounts)). Its panel also holds **Hand tasks to another service** ([A2A](a2a.md)).
- **Routines and memory**: consent for routines that use Ask AI or Summarise steps, and short facts the assistant remembers across conversations, synced across your devices. See [Assistant memory](assistant-memory.md).

**What AI may do** appears on AI apps, in each agent's panel and in the token dialog: **Nothing**, **Read your tasks** or **Read and change your tasks**. When it is not the last, it names the switch that is off and whose it is — the server owner's **AI apps may connect** or **AI may change tasks**, or your own **Let AI apps and agents change my tasks** — and offers the switch when it is yours. Turning your switch off stops every AI app and agent from writing at once, without revoking their tokens.
