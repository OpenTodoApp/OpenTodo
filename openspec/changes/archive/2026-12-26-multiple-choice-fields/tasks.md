## 1. Server

- [x] 1.1 `choices` in `FieldTypes`; `CheckFieldValue` checks every line, no repeat, not empty (`go test ./internal/sync -run TestCheckFieldValue`).
- [x] 1.2 REST definitions accept options for `choices`; the desk form offers its options; assistant tools list them and describe the value (`go test ./internal/httpapi ./internal/agenttools`).

## 2. App

- [x] 2.1 `fields.ts`: type, validation, formatting, options, rename inside values, defaults (`npm test -- fields`).
- [x] 2.2 Fields dialog options editor and the panel's multiple picker (`npm test -- FieldsGroup FieldsDialog`).
- [x] 2.3 Filter `name = option` matches a value holding it (`npm test -- filter`).
- [x] 2.4 Desk form preview and public page offer the options.

## 3. Docs and checks

- [x] 3.1 Guides and API docs, translations, changelog fragment; `make check`.
