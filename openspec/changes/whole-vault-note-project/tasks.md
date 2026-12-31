# Tasks

## 1. Build

- [x] 1.1 Both engines: a note's `project` property is the default project of its lines, warns when it names no project, and is the base for `[project:: …]` when a line is written again; verify the shared vector `whole-note-project` with `go test ./internal/vault -run TestSyncVectors` and `npm test` in `obsidian/`
- [x] 1.2 Plugin: Folder sync description and whole-vault choice say where tasks are kept, in every plugin language; verify `npm run check` and `npm test` in `obsidian/` and `make i18n-check`
- [x] 1.3 Guides (`docs/vault.md`, `docs/obsidian.md`) and changelog fragment; verify `make docs-check`
- [x] 1.4 `make check`

## 2. Try

- [ ] 2.1 @person Try it in Obsidian with the whole vault on. Expect: all tasks of the note land in the project named in its properties.
  - In a note of your vault, add the property project with the name of one of your projects.
  - Write two tasks in that note and wait for the sync.
  - Open OpenTodo and look in that project.
