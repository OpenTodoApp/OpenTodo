## 1. Server

- [x] 1.1 `project_prefs.notify_changes` in the op schema, generated files updated (`UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`)
- [x] 1.2 `notify.ListChanged` and `ListSink`; `sync` emits one per recipient and list per committed batch (D2, D3), tested in `internal/sync` (on/off, own change, arrangement, comment, not a member, deleted project)
- [x] 1.3 `InApp` groups `list_changed` per list while unread (D4), tested in `internal/notify`
- [x] 1.4 Push: 2-minute window per recipient and list, payload `changes` with the content rules (D5), tested in `internal/push`

## 2. Web app

- [x] 2.1 "Notify me of changes" check item in the project menu of shared projects (`menus/notifyChanges.test.tsx`)
- [x] 2.2 The bell renders `list_changed` and opens the list or the task (`NotificationBell` test)
- [x] 2.3 The service worker shows `changes` pushes (`pushWorker.test.ts`)
- [x] 2.4 Every catalog translated (`make i18n-check`)

## 3. Wrap-up

- [x] 3.1 Docs: `docs/assignment-notifications.md` "Changes to a shared project"; changelog fragment `changelog.d/Added/shared-list-alerts.md`
- [x] 3.2 `make check`, shots of the menu and the bell at 1280 and 390 px, light and dark
