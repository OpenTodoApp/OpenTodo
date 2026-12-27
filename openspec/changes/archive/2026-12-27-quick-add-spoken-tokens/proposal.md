## Why

Quick add reads `#Project` and `@label`. Dictation apps (Wispr Flow, the phone's own dictation, Siri) cannot type `#` or `@`: they write the words "project Home" or "label urgent", so a dictated task always lands in the Inbox without labels (GitHub issue #3730, from a person moving from OmniFocus).

## What Changes

- Two word lists per bundled language, `projectWords` and `labelWords` (English `project`, `label` and `tag`; Italian `progetto`, `etichetta`; German `Projekt`, `Label`, `Etikett`; and so on).
- A project or label word followed by the full name of an existing project or label (case, spaces, dashes and closing punctuation ignored, up to six words, the longest name first) reads as `#name` or `@name`.
- Like `now`, it counts only after the last title word: nothing but other recognised attributes may follow it. `Write the project plan`, `Print the label for the box` and a name that is new or only a prefix keep every word. A `#project` on the line wins over a spoken one; a label already typed is not added twice.
- The parse context carries the account's labels. The web parser and the server's (quick add route used by the extension and the shells, email subjects) read the words the same way; shared vectors cover them. A line read without labels (routines, `ot`) keeps "label …" as text.

## Capabilities

### Modified Capabilities
- `natural-language-capture`: spoken project and label words at the end of a line.

## Impact

`web/src/lib/nlp/vocab/*`, `internal/quickadd/vocab.json` (`projectWords`, `labelWords`), `web/src/lib/nlp/parse.ts`, `internal/quickadd/spoken.go`, the parse context (`labels`) in `web/src/app/QuickAdd.tsx`, the shell host, the add-subtask line, the command bar's Add as a task, and `internal/quickadd/account`. The shared `quickadd.vectors.json`, the quick-add guide. No op, no field, no sync change.

Out of scope: creating a project or label by voice, spoken priority or dates beyond what quick add already reads, and Chinese. Advances no ROADMAP.md item.
