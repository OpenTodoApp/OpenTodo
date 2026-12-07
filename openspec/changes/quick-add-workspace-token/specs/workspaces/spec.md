## ADDED Requirements

### Requirement: Quick add into another workspace
A quick-add line with a workspace token (natural-language-capture, "Workspace token") SHALL be the one exception to quick add acting on the current workspace: the task SHALL be created in the named workspace whatever the device's current workspace, or All workspaces, is. A task without a project SHALL be written with the named workspace's `workspace_id` (null for the default workspace) in its creating batch, so it is listed in that workspace's Inbox; a label the line creates SHALL carry the named workspace's `workspace_id` in the same batch. The device SHALL NOT switch workspace, and the added task SHALL not appear in the current workspace's lists; a polite status SHALL name the workspace it went to. Creating the task SHALL work offline through the same local operations as every quick add and SHALL converge like any created task and label. Only workspaces cached on the device SHALL be named.

#### Scenario: Stay where you are
- **WHEN** the device is in Personal's Today and the user adds `Prepare slides today %work`
- **THEN** the device stays in Personal's Today, the task is not listed there, a status says it was added to Work, and Work's Today lists it

#### Scenario: Offline
- **WHEN** the device is offline in Personal and the user adds `Idea %work`
- **THEN** the task is in Work's Inbox at once on this device, and on the user's other devices after sync, in Work and nowhere else

#### Scenario: Default workspace
- **WHEN** the device is in Work and the user adds `Buy milk %personal`, Personal being the default workspace
- **THEN** the task is in Personal's Inbox and its `workspace_id` is null

#### Scenario: Shared workspace
- **WHEN** Bob is a member of Alice's workspace "Family" and adds `Book the vet %family`
- **THEN** the task is in Family's Inbox on Bob's devices, under the workspace rules for tasks without a project
