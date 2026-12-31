## Why

People want to log something that is happening right now, or that they will do right away, with one word: `Call Anna now` should be due today at the current minute, from whichever list they type it in, the Inbox included. Today `now` stays in the title.

## What Changes

- A new word list per bundled language, `nowWords` (English `now`, `right now`; Italian `adesso`; German `jetzt`; French `maintenant`; Spanish `ahora`; Portuguese `agora`; Dutch and Swedish `nu`; Catalan `ara`; Polish `teraz`; Russian `сейчас`; Turkish `şimdi`; Latvian `tagad`).
- The word counts only as the last word of the title: nothing but other recognised attributes (project, labels, priority, estimate, a link) may follow it. `Now playing` and `Call now about the bill` keep it as text.
- The task is due on the calendar day of now at the current minute, so it shows in Today; the rule that moves a past time to tomorrow does not move it. Like `today`, it does not apply on a line that already names a date, a time or a rule: there the word stays in the title.
- The web parser and the server's parser (API, MCP, email, CLI) read it the same way; shared vectors cover it.

## Capabilities

### Modified Capabilities
- `natural-language-capture`: `now` at the end of a line sets today at the current minute.

## Impact

`web/src/lib/nlp/vocab/*` and `internal/quickadd/vocab.json` (a `nowWords` list), `web/src/lib/nlp/parse.ts`, `internal/quickadd/parse.go`, the shared `quickadd.vectors.json`, the quick-add guide. No op, no field, no sync change: the line becomes the usual floating `{date, time}` due.

Out of scope: `now` in the middle of a line, `now` as a reminder (`remind me now`), other wordings (`asap`, `immediately`), and Chinese, where the word comes first in the sentence. Advances no ROADMAP.md item.
