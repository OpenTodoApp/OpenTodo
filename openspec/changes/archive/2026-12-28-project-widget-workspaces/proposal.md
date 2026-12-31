## Why

A saved list such as `(workspace: Home | workspace: Work) & no project` matches on the web but returns no rows in the Project widget. Even with that fixed, a saved query cannot stand in for Today or Inbox. Neither standalone widget lets someone keep one list on the home screen while switching workspaces in the app.

## What Changes

- Give the saved-view evaluator the same workspace names and task ownership as the app.
- Offer Today and Inbox in the Android Project widget's existing picker. Pick visible workspaces together or select specific ones independently for each widget.
- Keep existing widget choices, links, completion and locked-account protections.

## Capabilities

### Modified Capabilities

- `native-shells` covers the Project widget's sources and the workspace-aware publication.

## Impact

Web widget publisher, additive mobile contract, Android Project widget picker and renderer. No server API, task storage or permission changes.
