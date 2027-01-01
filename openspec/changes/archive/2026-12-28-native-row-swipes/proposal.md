## Why

Fixed task gestures make frequent actions hard to reach. Someone who uses native lists should be able to set the same gestures as someone using the web list.

## What Changes

Let people choose up to three actions per direction in Appearance and disable either direction. Send the available choices with each editable native row. A full swipe can run the first choice, except for Delete, which always takes a tap. Keep Today, Inbox, Upcoming, projects and labels native on Android and iOS.

## Capabilities

### Modified Capabilities

- native-shells: Respect device swipe choices on web and native task rows.

## Impact

The bridge gains optional row information. Reuse existing operations, permission checks, sheets and Undo. No new account preference, task operation, dependency, server route or watch change.
