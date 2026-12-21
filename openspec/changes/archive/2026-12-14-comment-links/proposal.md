# Proposal

## Why

A task page can scroll to and focus a comment, but only after a click on its activity line. A notification, webhook, email or agent message that points at one comment can only link to the task, and the reader has to find the comment (#2928).

## What Changes

- The task page reads `#comment-<id>` from its address and opens with that comment in view, focused and highlighted, once it is drawn.
- The guide page "Comments and activity" says how to link to a comment.

Out of scope: a "Copy link to comment" menu item and comment links in notification or webhook payloads, each a decision of its own. No server change, op field, route, setting or dependency.

Roadmap: none; GitHub issue #2928.

## Capabilities

### Modified Capabilities

- `comments`: link to a comment.

## Impact

- `web/src/app/task-detail/TaskTimeline.tsx`, `CommentsTab.tsx`, `activityTab.test.tsx`, `docs/comments-and-activity.md`.
