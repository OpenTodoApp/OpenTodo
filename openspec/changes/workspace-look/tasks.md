## 1. Data

- [x] 1.1 Add `workspace_themes` and `workspace_titles` to the `user_prefs` Schema in `internal/sync/ops.go`; regenerate (`UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`), update the fixtures; `go test ./internal/sync ./internal/httpapi` passes.
- [x] 1.2 `web/src/lib/workspaceLook.ts` (read, first load) and `workspaceLookEdit.ts` (write, Settings): both fields (unknown ids kept, empty entries dropped, malformed read as none), the overlay on the row; unit tests in `workspaceLook.test.ts`.

## 2. Applying

- [x] 2.1 `AppearanceProvider` applies the current workspace's theme overlay; All workspaces uses Appearance (test: switching workspace changes `data-ot-theme`).
- [x] 2.2 Background picture per workspace in `lib/backgroundPicture.ts` and `public/appearance.js` (tests in `backgroundPicture.test.ts`).
- [x] 2.3 Tab title from the workspace (`pageTitle`, test in `pageFocus` tests).

## 3. Settings

- [x] 3.1 "Your look in …" section in Settings → Workspaces → General (`WorkspaceLook.tsx`), strings in every locale (`npm run i18n-check`), test in `workspaceLook.test.tsx`.
- [x] 3.2 Docs: new guide `docs/workspace-look.md` with its screenshot, links from the workspaces and themes guides; design-decisions row; changelog fragment `changelog.d/Added/workspace-look.md`.
- [ ] 3.3 Shots at 1280 and 390 px, light and dark; `make check`.
