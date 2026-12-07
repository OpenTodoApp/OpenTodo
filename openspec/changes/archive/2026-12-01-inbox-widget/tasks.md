# Tasks

## 1. Published data

- [x] 1.1 `shellInbox` publishes the app's Inbox in its order, subtasks after their parent, at most 50, title and priority; locked: the count only. Verified: `web/src/lib/shellPublish.test.ts` (`npx vitest run`).
- [x] 1.2 The shared bridge fixtures `widget.json` and `widget-locked.json` carry the Inbox. Verified: `web/src/lib/shellBridge.fixture.test.ts`.

## 2. Android widget

- [x] 2.1 `InboxWidget`: the list with circles, the count, quick add, the update time, the header and "+ N more" opening the Inbox; locked: the count. Verified: `./gradlew :app:testDebugUnitTest` (`WidgetModelTest`, `BridgeFixtureTest`, `WidgetColorTest`), `:app:lintDebug`, `:app:checkTranslations`, `:app:assembleDebug`.
- [ ] 2.2 A check on a real Android phone (after the merge; a cloud session has none).

## 3. iOS widget

- [x] 3.1 `InboxWidget` in the widget bundle, ticks through `WidgetPublication.complete`, `opentodo://inbox`. Verified: `make ios` in CI (`ShellDataTests`).
- [ ] 3.2 A check on a real iPhone (after the merge).

## 4. Docs, release

- [x] 4.1 Docs: the Android and iPhone apps' Widgets sections name the Inbox widget. Verified: `make docs-check`.
- [x] 4.2 Changelog fragment `changelog.d/Added/inbox-widget.md`. Verified: `make repo-check`.
