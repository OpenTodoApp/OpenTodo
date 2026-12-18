# An area's card counts its open tasks

## Why

GitHub issue #3181: an area (project-flow "Areas") is an ongoing list such as Home or Finances. On the phone's Projects tab its card shows "92 of 100" and a nearly full progress bar, which hides how much is left; and project-flow already says an area shows no progress.

## What Changes

- On a phone's Projects tab, the card of a project whose flow is Area shows its open tasks ("8 open tasks"), counted as the sidebar counts them (deferred and Someday tasks wait, sub-projects included), in place of "done of total", and no progress bar.
- With no open task the card shows no count, as the sidebar shows none.
- Every other card is unchanged.

No new op field, no route, no environment variable; the counts are the device's own, as before.

## Out of scope

- The desktop All projects table (its Progress cell already reads "Area").
- Reusable lists and other flows.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `phone-ui`: an area's card on the Projects tab.
