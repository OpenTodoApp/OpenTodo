# Spec Delta

## ADDED Requirements

### Requirement: AI section in the Data group
Settings SHALL have an **AI** section in the Data group, before Integrations, with six pages: `ai/assistant` (who answers and whether you accept it), `ai/routines` (routines with AI steps and memory), `ai/device` (this device's assistant switches), `ai/mcp` (connected apps, the MCP endpoint and its connect dialog), `ai/agents` (agent accounts) and `ai/tokens` (API tokens). Integrations SHALL keep Calendars, Issues, Webhooks and Links to other apps.

#### Scenario: Finding the assistant settings
- **WHEN** a user opens Settings and looks in the Data group
- **THEN** an AI section lists Assistant, Routines and memory, This device, Connected apps, Agent accounts and API tokens, and Integrations no longer lists the assistant, the MCP endpoint or API tokens

#### Scenario: Agent accounts open in a side drawer
- **WHEN** a user opens an agent account on `ai/agents`
- **THEN** its API tokens and agent-to-agent setup open in a side drawer instead of expanding inside the list

### Requirement: Legacy AI addresses redirect in place
Previous Settings addresses for the moved pages SHALL redirect in place without adding a history entry: `integrations/assistant`, `integrations/mcp` and `integrations/tokens` SHALL open the matching `ai/` page, and `ai` SHALL open `ai/assistant`. The `ai` anchor on the assistant page SHALL keep working.

#### Scenario: Old MCP address opens connected apps
- **WHEN** a user opens `/settings/integrations/mcp`
- **THEN** the app opens `/settings/ai/mcp` and replaces the URL in place

#### Scenario: Old tokens address opens API tokens
- **WHEN** a user opens `/settings/integrations/tokens`
- **THEN** the app opens `/settings/ai/tokens` and replaces the URL in place

### Requirement: AI pages follow the search and help
Settings search, the command palette, the assistant's set-up link and the in-app help SHALL name the AI pages by their new paths, so every AI setting is found under its AI page.

#### Scenario: Searching for a memory setting
- **WHEN** a user searches Settings for "memory"
- **THEN** the result opens the Routines and memory card on `ai/routines`
