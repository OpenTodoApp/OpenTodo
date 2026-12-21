## 1. Server

- [x] 1.1 Move the daily note's draft (title, filled template, labels) of the routine step into `rules.DailyDraft` (`go test ./internal/rules`)
- [x] 1.2 `PUT /api/v1/daily-notes/{day}`: return, restore or create the note (`go test ./internal/httpapi -run TestDailyNoteRoute`)

## 2. Docs

- [x] 2.1 The route in `docs/api.md`, the OpenAPI description and the v1 surface (`go test ./internal/httpapi -run 'APIDoc|OpenAPI|Surface|Policy'`)
