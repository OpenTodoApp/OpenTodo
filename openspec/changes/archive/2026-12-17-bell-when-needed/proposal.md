# Proposal

## Why

User feedback on r/OpenTodoApp: "In-app notifications seem redundant to me". The bell only receives what comes from other people, routines and task pages (assignments, mentions, tasks ready to start, guest replies, routine notices and failures, workspace invitations). A person who works alone and uses none of these sees a bell in the sidebar footer that never rings: one control with nothing behind it, against the bar of "cut what a screen does not need".

## What Changes

- The sidebar footer shows the notification bell only once the device's notification cache holds at least one notification, read or unread. Before that the footer has one control less; the bell appears with the first notification and stays.
- Nothing else changes: the marker, the list, Mark all as read, the briefing's link to the list (only offered when there is a reply to open) and push notifications are as before.

## Capabilities

### Modified Capabilities

- `app-shell`: "Notification bell marker" says when the bell is shown.

## Impact

- `web/src/app/NotificationBell.tsx` (reads the cache with `useNotificationsRead`, renders nothing while it is empty), tests, the story seed (`reseed` gives the story account one read notification, so the screenshots keep the bell), `docs/notifications.md`.
- No new op, route, setting, string or dependency.
