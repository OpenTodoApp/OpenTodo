## Why

An Area is OpenTodo's single action list: an ongoing project that never finishes. People coming from OmniFocus build perspectives with the rule "project type: single actions" to see those tasks apart from the steps of real projects. In OpenTodo a saved view can only list areas one by one (`#Home | #Finances`), and has to be edited for each new area (GitHub issue #3729).

## What Changes

- A new keyword of the filter grammar, `area`: tasks whose own project's flow is Area. `!area` is every other task, the Inbox included.
- The web evaluator and the server's (saved view validation, agent tools) read it the same way; shared vectors cover it.

## Capabilities

### Modified Capabilities
- `filter-queries`: the `area` term.

## Impact

`web/src/lib/filter/parse.ts`, `evaluate.ts` and `evaluate.vectors.json`; `internal/filter/filter.go` and `evaluate.go`; the filters and flows guides. No op, no field, no new screen. A custom field named "area" is reached only through its quoted name, like the other reserved words.

Out of scope: terms for the other flows (`sequential`, `parallel`) and a filter on the All projects page. Advances no ROADMAP.md item.
