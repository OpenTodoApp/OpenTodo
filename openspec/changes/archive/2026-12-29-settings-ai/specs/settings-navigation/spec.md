# Spec Delta

## ADDED Requirements

### Requirement: AI section in the Data group
Settings SHALL have an **AI** section in the Together and connected group, before Integrations, with an overview and four pages (ai-settings "AI pages"): `ai/assistant` (who answers, whether you accept it, and this device's switches), `ai/apps` (AI apps: the endpoint and its connect dialog), `ai/agents` (agent accounts) and `ai/routines` (routines with AI steps and memory). Integrations SHALL keep Calendars, Issues, Webhooks and Links to other apps, and hold API tokens.

#### Scenario: Finding the assistant settings
- **WHEN** a user opens Settings and looks in the Together and connected group
- **THEN** an AI section lists Assistant, AI apps, Agent accounts, and Routines and memory, and Integrations no longer lists the assistant or the MCP endpoint

#### Scenario: Agent accounts open in a side drawer
- **WHEN** a user opens an agent account on `ai/agents`
- **THEN** its API tokens and agent-to-agent setup open in a side drawer instead of expanding inside the list

### Requirement: Legacy AI addresses redirect in place
Previous Settings addresses for the moved pages SHALL redirect in place without adding a history entry: `integrations/assistant` SHALL open `ai/assistant` and `integrations/mcp` SHALL open `ai/apps`. The `ai` anchor on the assistant page SHALL keep working.

#### Scenario: Old MCP address opens AI apps
- **WHEN** a user opens `/settings/integrations/mcp`
- **THEN** the app opens `/settings/ai/apps` and replaces the URL in place

#### Scenario: Old assistant address opens the assistant
- **WHEN** a user opens `/settings/integrations/assistant`
- **THEN** the app opens `/settings/ai/assistant` and replaces the URL in place

### Requirement: AI pages follow the search and help
Settings search, the command palette, the assistant's set-up link and the in-app help SHALL name the AI pages by their new paths, so every AI setting is found under its AI page.

#### Scenario: Searching for a memory setting
- **WHEN** a user searches Settings for "memory"
- **THEN** the result opens the Routines and memory card on `ai/routines`
