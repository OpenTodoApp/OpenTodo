## 1. Relay

- [x] 1.1 `notice` kind, payload and per-device limits; PROTOCOL.md. Verify: `go test ./internal/pushrelay` (TestProtocolDoc, TestRelayPayloadsAreFixed, TestNoticesLeaveRemindersTheirRoom).

## 2. Server

- [x] 2.1 Migration 0095, kinds per registration, notice queue and wake, notices fetch. Verify: `go test ./internal/push` (TestNotice*).
- [x] 2.2 Routes `GET /api/v1/push/apple/notices` and `PUT /api/v1/push/apple/{id}/notify`, docs/api.md, OpenAPI, v1 surface, route matrix. Verify: `go test ./internal/httpapi` (TestAppleNoticeRoutes, TestRouteMatrix).

## 3. Apps

- [x] 3.1 Web: the kinds under Deliver on time in the iPhone app's Settings → Notifications. Verify: `npm test` (applePush.test.ts, shellNotifications.test.tsx).
- [x] 3.2 iOS notification extension and strings. Verify: iOS CI (ApplePushTests).

## 4. Docs and checks

- [x] 4.1 docs/push-relay.md, docs/assignment-notifications.md, changelog. Verify: `make docs-check`.
- [ ] 4.2 Security review of the diff, findings fixed. Verify: the pull request's Security section.
- [ ] 4.3 `make check` and the iOS job green.

## 5. On a phone (owner)

- [ ] 5.1 @person Publish the relay of this release on push.open-todo.app, then on an iPhone turn on Assigned to me, force-quit the app and assign yourself a task from another account in a shared project. Expect: "… assigned you a task" with its title, and a tap opens it.
