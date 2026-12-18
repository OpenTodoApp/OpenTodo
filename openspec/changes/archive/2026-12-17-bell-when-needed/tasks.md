# Tasks

## 1. Web app

- [x] 1.1 `NotificationBell` renders nothing while the notification cache is empty or not yet read. Verify: `npx vitest run src/app/notificationBell.test.tsx src/app/sidebarFooter.test.tsx src/app/sidebar.test.tsx`.
- [x] 1.2 The story seed gives the story account one read notification when its seed wrote none, so the visual baselines keep the bell.
- [x] 1.3 `docs/notifications.md` says when the bell appears.

## 2. Release

- [x] 2.1 Changelog fragment `changelog.d/Changed/bell-when-needed.md`.
