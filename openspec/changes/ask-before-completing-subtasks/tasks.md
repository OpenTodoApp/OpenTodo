## 1. Web app

- [ ] 1.1 With `ask`, completing one task or a selection that has open descendants asks first; "Complete all", "Only this task" and "Cancel" write what the spec says, offline too, and one Undo reverses an answer (`npm test`, a new `askSubtasks.test.tsx`)
- [ ] 1.2 No question without open descendants, on reopening, on a repeating task that rolls forward, or with another value of the preference (same test)
- [ ] 1.3 Keyboard only: focus on "Complete all", Escape cancels and the focus returns; a bottom sheet at 360 px (`dialogSheet.test.tsx` pattern, the accessibility gate with the dialog in `scripts/ux-audit/screens.json`)
- [ ] 1.4 Settings → General → Tasks offers the three choices and writes empty, `keep` and `ask` (`tasksSettings.test.tsx`); the strings in every catalogue (`make i18n-check`)

## 2. Server

- [ ] 2.1 `GET /api/v1/me` reports `complete_subtasks`, also to a workspace-limited token; the v1 surface snapshot updated (`go test ./internal/httpapi`)
- [ ] 2.2 With `ask`, the agent tools, rules, routines, public links and `ot done` complete the open subtasks (`go test ./internal/agenttools ./internal/rules ./internal/cli ./internal/httpapi`)

## 3. Docs and checks

- [ ] 3.1 `docs/keep-open-subtasks.md` with a new screenshot, `docs/api.md`, and the fragment `changelog.d/Added/ask-before-completing-subtasks.md`; `make docs-check`
- [ ] 3.2 Before and after screenshots of the setting and the dialog; `npm test` and `npm run build` in web/, `make bundle-budget`, `make check`
