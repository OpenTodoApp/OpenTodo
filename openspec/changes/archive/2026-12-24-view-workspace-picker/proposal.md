## Why

One shared workspace filter forces unrelated lists to use the same workspaces. A person should be able to see Today at home alongside their work Inbox in one widget.

## What Changes

- Give Today, Upcoming and Inbox independent choices of All workspaces or a fixed set.
- Group projects and saved views by their own workspace and combine the chosen lists as before.
- Reuse the Today ring to show the combined open count and progress for the included workspaces.
- Keep existing widgets working offline without asking people to set them up again.

## Capabilities

### Modified Capabilities

- `native-shells` — configure and combine independently scoped lists in a View widget.

## Impact

Advances Native surfaces in ROADMAP.md. Android widget preferences and presentation change. The widget publication gains an optional daily count for each workspace. Operations, server, other widgets and Wear OS UI stay out of scope. No new dependencies or settings are required.
