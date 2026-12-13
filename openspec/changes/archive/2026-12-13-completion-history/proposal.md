## Why

People want to know when they actually did a repeating task: when they last backed up, replaced the toothbrush or called someone, and how often that really happened (#2811). The completions are recorded, one occurrence record each, but only the Completed view shows them, mixed with every other task.

## What Changes

- The panel and the page of a repeating task show **Completed** with a count and the days its occurrences were completed, newest first: the last five, then **Show all (n)**.
- The day is the completion's own day (after the day start), not the due date or the deadline. Skipped occurrences are left out. It works for every rule, "after completion" included, and for a series split from an occurrence (its whole lineage).
- Read-only, from this device's records, so it works offline and follows sync.

Out of scope: editing or removing a completion from the list, completions of a habit (its page has them), history imported from other apps that was not imported as occurrence records.

Roadmap: none; a small addition to `recurring-tasks`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `recurring-tasks`: a repeating task shows when its occurrences were completed.

## Impact

- Web only: `lib/completionHistory.ts`, `app/task-detail/CompletionHistory.tsx`, in the task panel and the task page. No new op field, no server change, no new string to translate.
