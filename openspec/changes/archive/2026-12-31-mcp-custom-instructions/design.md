# Design

## Context

`initialize` returns an `instructions` string, which MCP clients put in front of the model. The server has two fixed texts, for a caller that may only read and for one that may write. The person's own choices about AI apps (`allow_writes`, `allow_people`) are one row in `user_agent_access`, changed by `PUT /api/v1/me/agent-access` and read on every MCP request.

## Decisions

### D1. One text per account

Conventions say how a person keeps their tasks, and every MCP token acts as one person, so the text belongs to the account and lives beside the person's other two choices. An agent account uses its owner's text, as it uses its owner's switches. A text of the server owner for everyone would put one person's words in front of other people's AI apps; it can be added later without changing this one.

### D2. Account state, not an op

The server must read the text to send it, and no device needs it offline. It is therefore stored like the switches: a column in `user_agent_access`, changed online only, the last save wins, never synced and not in the export, but in backups. A synced entity would be encrypted on an encrypted account, and the server could not send it.

On an encrypted account the text is therefore stored as written. The settings page says so beside the field, for those accounts only. Refusing the text there was the alternative; the person decides better than we do, and the text is meant for an AI provider anyway.

### D3. After the fixed text, at most 1,000 characters

The server's own text comes first, with its notice that text in `untrusted_text` is data, then the person's under a line that says whose it is. Some clients cut instructions at about 2,000 characters; the fixed text, the line and 1,000 characters stay under that, so nothing is lost there. A test keeps the sum under 2,048.

### D4. Guidance, not permission

The text changes no gate: the switches, token scopes, limits and workspace limits hold whatever it says. Only a session or a `full` token reads or changes it over the API, so an AI app cannot rewrite it for the others. The audit log records that it was set, changed or cleared, never the text. A token limited to workspaces gets it too: it is the person's message to AI apps, and the page says every app gets it.

## Interface

One section on the AI apps page, shown while AI apps may connect: a text field with the save bar other settings forms use. No new pattern, screen or shortcut, no chrome above a list, so there is no workbench proposal.

## Data model

`user_agent_access.instructions TEXT NOT NULL DEFAULT ''`, added by `internal/store/columns.go`. An older server ignores the column. No effect on image size or memory.
