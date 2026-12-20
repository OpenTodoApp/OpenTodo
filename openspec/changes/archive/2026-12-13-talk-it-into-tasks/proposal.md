# Proposal

## Why

The command palette entry that opens the assistant listening, to turn a spoken brain dump into tasks, is called "Ramble into tasks". Ramble is the name another task app gives to its own version of this feature, and a community member asked (2026-12-13) whether OpenTodo would ever have "a Ramble (Todoist) like feature", not knowing it already had one under that name. OpenTodo's features should have names of their own: a borrowed name blurs where the feature comes from, and invites confusion with another product.

## What Changes

- The palette entry is renamed **Talk it into tasks**. Its id (`assistant:ramble`), what it does, its icon and its lack of a default key are unchanged. "ramble" stays among its search keywords, so typing the old name still finds it.
- The translations keep their wording (none uses the borrowed name) under the new message.
- The guide (`docs/assistant-capture.md`, `docs/quick-add.md`) uses the new name; its summary says "Talk through a brain dump".

Out of scope: internal names in the code (`useRamble`, `lib/voice/ramble.ts`) and the archived change `voice-ramble`, which no one sees. Not **BREAKING**. Advances ROADMAP.md: "Every week: bugs and small improvements".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `in-app-assistant`: "Ramble from the command palette" becomes "Talk it into tasks from the command palette".

## Impact

- Web: `web/src/app/palette/registry.ts` (label and keywords), comments naming the entry, `web/src/locales/*.json` (the message id) and `messages.json`, `registry.test.tsx`, `assistantRamble.test.tsx`.
- Docs: `docs/assistant-capture.md`, `docs/quick-add.md`; changelog fragment.
- No dependency, no data change.
