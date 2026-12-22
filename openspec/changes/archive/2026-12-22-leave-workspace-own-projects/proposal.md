## Why

#3428: after leaving a workspace, the projects the person owns there show among their personal projects, and nothing said so beforehand. Someone could take them for copies and delete the originals.

## What Changes

- The Leave confirmation names the top-level projects the person owns in the workspace and says they stay theirs and show in the default workspace (the partition rule already places them there). Projects shared with them still leave their devices.
- No server change and no new op: the list comes from the device's projects and cached memberships.

## Capabilities

### Modified Capabilities
- `workspaces`: "Workspace membership and roles" names the person's own projects when they leave.

## Impact

- `web/src/app/WorkspaceGeneral.tsx`, one new string in every catalog.
