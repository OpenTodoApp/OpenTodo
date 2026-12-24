# A project as the start view

## Why

GitHub issue #3226: a person who keeps almost everything in one project opens the app on an empty Inbox and clicks over to the same project every time. Settings → Tasks → Start view offers built-in lists, saved views, Last used and displays, but not a project.

## What Changes

- The Start view select gains a **Projects** group: the current workspace's open projects, sub-projects indented under their parent as in the sidebar.
- A project start view opens the project at launch, like Last used opens one: a deleted or archived project falls back to the Inbox with the existing notice and the choice resets; a project of another workspace opens the Inbox quietly and the choice stays.
- Stored as `project:<id>` in device meta, never synced, never an op. An older version reads it as an unknown value and opens the Inbox.

Not in this change: the iPhone app's native screens, which don't read the start view yet.

No new op field, no route, no environment variable.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `custom-views`: a project as the start view.
