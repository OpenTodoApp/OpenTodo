## Decisions

1. Keep ordinary task reads cheap. Opt in to a map keyed by task ID so derived values cannot be mistaken for writable task fields. Compute them before project and completion filters so a prerequisite outside the result still counts. Use the existing workspace partition, dependency graph and flow engine.
2. A read-only POST keeps filter text out of URLs and access logs. Reuse the list evaluator, defaults, warnings and encrypted-account refusal. Creating a temporary view would generate operations and sync it to other devices.
3. Apply the route's workspace policy before reading any rows. Use visible projects to limit member lookups as well. A hidden member name must behave like an unknown one. Reject a workspace outside the token in the same way as an unknown one.

## Impact

No data model, storage or operation changes. No new dependency or configuration. Extra memory is linear in visible tasks for a read that requests state. The UI and offline sync are unchanged.
