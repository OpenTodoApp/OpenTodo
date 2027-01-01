## Why
OpenTodo Wall is a new app of the family. It already puts itself on the list of a person's apps, but OpenTodo does not know it, so no icon is drawn and it cannot be added by hand.

## What Changes
- OpenTodo knows `wall`: its mark, its name and its place after Read, in the sidebar and in Settings.

## Impact
- `web/src/lib/apps.ts`, `web/src/ui/icons`, `docs/your-apps.md`, `docs/settings-data.md`, `README.md`. The server is unchanged: it keeps any app.
