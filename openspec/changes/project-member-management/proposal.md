# Project member management: batch add, role change and removal in MCP and the UI

## Why
Project members can only be managed one person at a time in the app, and an agent token cannot manage them at all: the REST member routes are outside the agent allow list and MCP only has the read-only `list_members` lookup (stacked on #3450).

## What Changes
- Add MCP write tools `add_project_members`, `update_project_members` and `remove_project_members`: batch arrays of registered accounts resolved by account id, email or exact name, with a project role, returning one success/failure result per person.
- Allow an `agent` token on the project member REST routes (`POST /projects/{id}/members`, `PATCH` and `DELETE /projects/{id}/members/{userId}`), translated to the same tools and rules.
- Add multi-select and bulk Remove / bulk Change role to the project Share dialog's member list and the workspace Members settings list.
- Keep the existing role rules: owner/admin only, admin grants viewers/editors only, the owner cannot be removed or demoted, sub-projects cascade per the existing `subprojects` option, and agent accounts remain unable to manage members.
