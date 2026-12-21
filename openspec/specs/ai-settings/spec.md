# ai-settings Specification

## Purpose
Defines Settings → AI for someone who does not already know how it works: an overview of the three ways to use AI (the assistant inside OpenTodo, AI apps that use your tasks, agent accounts) with each one's state, one "What AI may do" line wherever access is given, and plain names for scopes and switches.

## Requirements

### Requirement: AI overview
`/settings/ai` SHALL open the AI section's overview, not a sub-page. It SHALL list, in this order, one row for each way to use AI, with an icon, a name, one line saying what it is for, and its state in a word:
- **Assistant**: "Chat with AI inside OpenTodo". The state is Off, Needs your consent or On.
- **AI apps**: "Let Claude, ChatGPT or another app use your tasks". The state is Off, Read only or Read and change.
- **Agent accounts**: "Give an AI its own account to assign tasks to". The state is None, or the number of agent accounts that are not disabled.

A separate row, **Routines and memory**, SHALL follow below them. States are read from the server when the overview opens. Offline, or when the server refuses, the rows SHALL be listed without a state and still open their pages. The overview SHALL follow the sub-page rules of settings-navigation for focus, back navigation and the breadcrumb.

#### Scenario: A fresh server
- **WHEN** the owner of a new server opens `/settings/ai`
- **THEN** the page lists Assistant "Off", AI apps "Off" and Agent accounts "None", each with its line, then Routines and memory, and the address stays `/settings/ai`

#### Scenario: AI apps that may read
- **WHEN** the owner has let AI apps connect but not change tasks
- **THEN** the AI apps row reads "Read only"

#### Scenario: Offline overview
- **WHEN** a user opens `/settings/ai` without a connection
- **THEN** the four rows are listed without states and each opens its page

### Requirement: AI pages
The AI section SHALL have four pages:
- `ai/assistant`: the built-in assistant, including the rows that apply to this device;
- `ai/routines`: routines and memory;
- `ai/apps`: AI apps;
- `ai/agents`: agent accounts.

API tokens SHALL be a page of Integrations at `integrations/tokens`. The old addresses SHALL open the new page and replace the address in place, without a history entry:
- `ai/device` opens `ai/assistant` at the device rows;
- `ai/mcp` and `integrations/mcp` open `ai/apps`;
- `ai/tokens` opens `integrations/tokens`.

Settings search, the command palette and in-app help SHALL name the pages by these paths.

#### Scenario: Old connected apps address
- **WHEN** a user opens `/settings/ai/mcp`
- **THEN** the AI apps page opens and the address becomes `/settings/ai/apps`

#### Scenario: Device rows on the Assistant page
- **WHEN** a user whose assistant is on opens `/settings/ai/device`
- **THEN** the Assistant page opens at "Apply small changes without review", marked "this device", and the address becomes `/settings/ai/assistant`

#### Scenario: Tokens under Integrations
- **WHEN** a user searches Settings for "token"
- **THEN** the result opens API tokens at `/settings/integrations/tokens`, and the AI section lists no API tokens page

### Requirement: What AI may do
The AI apps page, every agent account's panel, and the token dialog when its AI app scope is chosen SHALL show one line, **What AI may do**. The line SHALL read one of:
- "Nothing": the owner has not let AI apps connect;
- "Read your tasks": AI apps may connect but one of the two change switches is off;
- "Read and change your tasks": both change switches are on.

When the answer is not "Read and change your tasks", the line SHALL name the switch that is off and whose it is ("the server owner's" or "yours"). It SHALL offer that switch in place when it is the viewer's own, or when the viewer owns the server. For anyone else it SHALL say to ask the server owner. A change made through the line SHALL take effect at once and show in every other place that shows the line. The line is server state: offline it SHALL show the last fetched answer with its switches disabled.

#### Scenario: Agent that cannot change tasks
- **WHEN** a member whose server owner allows changes, but whose own switch is off, opens an agent account's panel
- **THEN** the panel reads "Read your tasks" and "Your switch is off", with the member's switch beside it, and turning it on makes the line read "Read and change your tasks" there and on AI apps

#### Scenario: Member while the owner keeps changes off
- **WHEN** a member opens AI apps on a server whose owner has not allowed changes
- **THEN** the line reads "Read your tasks", says the server owner has not allowed changes, and offers no switch for it

#### Scenario: Offline
- **WHEN** the device is offline
- **THEN** the line shows the last fetched answer and its switches are disabled

### Requirement: Guided agent set-up
**New agent** on `ai/agents` SHALL open a dialog of three numbered steps:
1. **Name**: up to 60 characters.
2. **Projects**: the user's projects that are not archived and that they own or administer, with a switch each. Projects already on are kept if the dialog is closed.
3. **Token**: the agent's first token, shown once with Copy. The step also shows the endpoint and a short configuration snippet that holds both, and the What AI may do line.

The agent SHALL exist from the end of step 1. Closing the dialog at any later step SHALL keep it, with the projects chosen so far. With no project chosen, step 2 SHALL say the agent sees nothing until it works in a project. Every step needs a connection.

The agents list SHALL come first on the page. **Manage** SHALL open the agent's panel with, in this order:
- Projects;
- Tokens;
- the What AI may do line;
- **Hand tasks to another service** (the remote agent connection);
- Disable and Delete.

The server owner's switch for handing tasks to other services SHALL be at the bottom of the page in a "For everyone on this server" group.

#### Scenario: First agent
- **WHEN** a user with the projects Home and Garden chooses New agent, names it "Chore manager", switches on Home and goes on
- **THEN** step 3 shows a token once with Copy, the endpoint and a snippet, and after closing, the list shows Chore manager working in Home

#### Scenario: Closing early
- **WHEN** the user closes the dialog after step 1
- **THEN** the agent is listed, works in no project, and its panel says so

### Requirement: Plain names for AI access
The interface SHALL use these names in every shipped language's equivalent:
- **AI app** for the `agent` token scope's badge and choice;
- **AI apps may connect** for the owner's switch that turns the endpoint on;
- **AI may change tasks** for the owner's change switch;
- **Let AI apps and agents change my tasks** for the user's switch;
- **Hand tasks to another service** for the remote agent connection.

The terms "MCP" and "A2A" SHALL NOT appear in a Settings page title, section name, row label or overview line. They MAY appear inside the connect dialog, the remote agent form and help. Error messages and the command-line tool SHALL name settings by their current paths.

#### Scenario: Token badge
- **WHEN** a user lists their API tokens and one has the `agent` scope
- **THEN** its badge reads "AI app"

#### Scenario: Error names the current page
- **WHEN** an agent token's change is refused because the owner has not allowed changes
- **THEN** the error message names Settings → AI → AI apps
