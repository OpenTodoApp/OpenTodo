## 1. Server

- [x] 1.1 Add batch member tools `add_project_members`, `update_project_members`, `remove_project_members` with per-person results.
- [x] 1.2 Implement the member editor over the REST member rules (roles, last owner, sub-projects, audit, wakeups); add tests for batches, partial failures and permission denials.
- [x] 1.3 Add the project member routes to the agent token allow list and map them to the tools; test allowed and refused calls.

## 2. Client

- [x] 2.1 Share dialog: multi-select manageable members, bulk Remove and bulk Change role, immediate refresh; tests.
- [x] 2.2 Workspace Members settings: multi-select, bulk Remove and bulk Change role.

## 3. Docs and check

- [x] 3.1 Update `docs/mcp.md`, `docs/api.md`, goldens, i18n and the changelog fragment.
- [ ] 3.2 Run the full upstream checks and screenshots after review.
