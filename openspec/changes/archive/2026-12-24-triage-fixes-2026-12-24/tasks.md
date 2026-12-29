## 1. Fixes

- [x] 1.1 Overdue habit completed as a task checks in today (#3564) — `habitActions.test.ts` "completing an overdue habit as a task"
- [x] 1.2 Past day's current state clears the day (#3509) — `dayMenu.test.tsx`
- [x] 1.3 Move to the Trash in Change tasks (#3562) — `actionFieldsTrash.test.tsx`, `editor.test.ts`
- [x] 1.4 Subtask placed among completed siblings (#3532) — `ordering.test.ts`
- [x] 1.5 Year in other years' date headings (#3548) — `dateFormat.test.ts`
- [x] 1.6 `search_tasks` `include_descriptions` (#3536) — `go test ./internal/agenttools` `TestSearchWithoutDescriptions`, golden tool lists
- [x] 1.7 Android capture screen not framed (#3527) — `ShareMapperTest.theCapturePageIsKnown`, CI Android build
- [x] 1.8 Public VAPID contact (#3543) — `go test ./internal/push` `TestPublicSubject`, `TestNewUsesDefaultSubjectForAPrivateOrigin`
- [x] 1.9 Apple Maps on iPhone and iPad (#3553) — `locations.test.ts`

## 2. Checks

- [x] 2.1 `npm test` for the touched areas, `go test ./internal/agenttools ./internal/mcp`, docs (`docs/mcp.md`, `docs/routines.md` already lists the Trash)
