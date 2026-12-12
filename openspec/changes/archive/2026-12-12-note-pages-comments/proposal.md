## Why

A note shared for review often has its discussion in passage comments. When the note is published, the reader sees the text but not the questions and answers next to it. The publisher should be able to show them, without every published note exposing its comments.

## What Changes

- Publishing a note page gains **Show comments**, off by default. On a live page it shows the note's open passage threads: the passage quoted, then each comment with the member's name and time.
- Resolved threads and deleted comments never show. An end-to-end encrypted page never shows comments.
- The choice is kept with the page; republishing ("Copy a new link") starts from it.

## Capabilities

### New Capabilities

### Modified Capabilities
- `note-pages`: an opt-in to show passage comments on a live note page.

## Impact

- Server: `task_pages.include_comments` (a late column), `includeComments` on publish and status, `comments` in the live page answer. Additive to the v1 surface.
- Web: the switch in the publish dialog, the comments section of the public page.
