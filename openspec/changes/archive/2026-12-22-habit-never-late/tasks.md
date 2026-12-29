## 1. Web

- [x] 1.1 `neverLate` in views.ts; the briefing leaves every habit out of its late fact; `briefing.test.ts` "a habit is never late, only missed"
- [x] 1.2 The widgets' Today list: no earlier date and no overdue count for any habit; `shellPublish.test.ts` "keeps habits out of the overdue rows"

## 2. Agent tools

- [x] 2.1 `overdue` false for any habit; `today_summary` lists a past habit under `due_today`; `go test ./internal/agenttools -run TestMissedHabitIsNotLate`
