# Tasks

## 1. Server
- [x] 1.1 Tables `habit_partners` and `habit_cheers`; `internal/partners` stores them (`go test ./internal/partners`)
- [x] 1.2 The view a partner gets, from the numbers in `internal/habits` (`go test ./internal/agenttools -run Shared`)
- [x] 1.3 Routes with policies, the demo rule, limits and notifications (`go test ./internal/httpapi -run 'HabitPartner|RouteMatrix|Policy|Demo'`)
- [x] 1.4 `docs/openapi.json` describes the routes (`go test ./internal/httpapi -run OpenAPI`)

## 2. Choosing the design
- [x] 2.1 Three proposals with shots at 1280 and 390 px, light and dark (`make proposal-shots NAME=habit-partners`)
- [x] 2.2 The maintainer's choice recorded in `design.md` and `docs/design-decisions.md`

## 3. App
- [x] 3.1 The partners list cached on the device and refreshed after a sync (`npm test`)
- [x] 3.2 Invite, accept, decline and stop (`npm test`)
- [x] 3.3 The partner's habit, cheers, waves, sealed notes, thank you, days together (`npm test`)
- [x] 3.4 Notifications in the bell (`npm test`)
- [x] 3.5 Stories and baselines (`make ui-check`)

## 4. Docs
- [x] 4.1 A guide page, the changelog fragment and translations (`make docs-check i18n-check`)
- [x] 4.2 `make check`
