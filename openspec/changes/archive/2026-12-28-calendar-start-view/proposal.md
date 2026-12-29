## Why

Someone who works from the calendar (a wall tablet, a desk) can't make it the screen the app opens on: Start view lists lists, projects and displays but not the calendar pages, and Last used is replaced by any list opened in between (GitHub issue #3690).

## What Changes

- Start view offers Day, Week, Month, Quarter and Plan in a Calendar group while the workspace has the calendar.
- They open as Last used opens a calendar page, so a workspace without the calendar opens the Inbox quietly.

## Impact

- `web/src/lib/views.ts` (`calendar:<page>` start views), `web/src/app/PreferencesPanels.tsx`. Device-local, no sync or server change.
