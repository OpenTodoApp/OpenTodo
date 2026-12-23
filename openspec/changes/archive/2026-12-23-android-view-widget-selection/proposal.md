# Choose several workspaces and views for a View widget

## Why

One widget should cover the lists a person checks together. Today, the Android View widget accepts one workspace and one list, and its All workspaces option can include workspaces the person has hidden.

## What Changes

- Let each View widget follow All workspaces or use a fixed selection of workspaces, including ones hidden from All.
- Combine Today, Upcoming, Inbox, projects and saved lists in the same widget. Show each matching task once and keep distinct projected dates.
- Keep existing single choices readable, including offline. Reuse the same configuration sheet, widget rows and completion path.

## Capabilities

### Modified Capabilities

- `native-shells` — configure a View widget and isolate its rows across workspace and list selections.

## Impact

This advances Native surfaces in ROADMAP.md. The web app supplies workspace membership through the existing widget bridge. The Android app stores selections per widget on the device. Other widgets, dashboards, changes to sync, new routes, dependencies and mandatory settings are out of scope.
