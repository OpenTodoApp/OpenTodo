# Tasks

## 1. Server

- [x] 1.1 `ruleval.TaskChanged`, `ChangedFields`, the `fields` member and its validation. Verify: `go test ./internal/ruleval -run TestParseTrigger`.
- [x] 1.2 `Derive` adds one `task.changed` event naming the changed fields, none on creation; `rule_events.fields` keeps them. Verify: `go test ./internal/rules -run TestDeriveTaskChanged` and `go test ./internal/store`.
- [x] 1.3 The worker fires a routine when its fields and the event's intersect; a routine's own batch does not fire it. Verify: `go test ./internal/rules -run TestTaskChangedTrigger`.
- [x] 1.4 The agent tools' trigger description names the kind. Verify: `go test ./internal/agenttools` (golden files updated).

## 2. Web

- [x] 2.1 Trigger kind, field toggles in the When card, wording "when a task changes (date, project)", the draft check of `describeDevice`. Verify: `npx vitest run src/lib/rules src/app/routines` in `web/`.
- [x] 2.2 Translations. Verify: `make i18n-check`.

## 3. Docs

- [x] 3.1 `docs/api.md` trigger list. Verify: `make docs-check`.
