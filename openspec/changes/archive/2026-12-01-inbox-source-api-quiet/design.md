# Design

## Context

The Inbox source line (`inbox-split` D4) is read on the device from what a row holds: the task's origin first, else the device that wrote its creation (`_clock.created_at.device`). A REST write carries the device `server` or `server:<token>`, which the line turned into "Added through the API". The REST API is the path of the command-line client, the extension's Quick save and every script; MCP agents (`agent:`), the in-app assistant (`assistant:`), CalDAV (`caldav:`), the importer (`import`) and the Markdown vault (`vault:`) each have their own device.

History already labels a change set by its device (`lib/history.ts` `deviceLabel`): `server` and `server:` read "API".

## Decisions

### D1. The API is not a source

A task created through the API reads "Added · <age>", the line of a task made in the app. The `api` kind and its icon go. An origin the API wrote (an email, a URL, an issue) still wins, so a page saved with Quick save keeps "From example.org".

Rejected:
- A setting to hide the line (the issue's first suggestion): a better default makes it unnecessary, and a switch for one word on one view is chrome the bar forbids.
- A new "Added through the API" hint in the details panel: History is where the details panel already says which device wrote a change, and it says "API" for this one. A second place would say the same thing.
- Hiding the whole source line: the other sources help sort the Inbox (reply to a mail, open an issue) and nobody asked.

### D2. Not a trust signal

The line is a triage aid, not a safety mark. Changes by AI assistants are marked by their own kind ("Added by an AI assistant", unchanged) and in History ("AI assistant (<token name>)", `trash-and-history`). No spec requires marking API writes on rows; API tokens are the user's own (full or admin scope), and a shared project's History names the member.

## Data model

None. No field, no op, no request.

## Interface budget

The row loses nothing visible but a word and an icon swap; no chrome, property, scroll region or shortcut changes.
