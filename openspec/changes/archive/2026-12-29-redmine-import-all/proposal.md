## Why

A Redmine connection only asks for issues assigned to the API key's owner, also when it lists projects. On a Redmine where issues have no assignee, or someone else's, nothing arrives although the key check passes and the card says nothing went wrong (GitHub issue 3969, Factory OT-1447). GitHub, GitLab and Gitea/Forgejo already offer "All issues in these repositories".

## What Changes

- Redmine accepts the filter scope `all`: every issue of the listed projects, whoever it is assigned to (none included). Its issue listing leaves out `assigned_to_id=me` for that scope. The default stays "assigned to you".
- The connection editor offers "All issues in these projects" for Redmine; the card reads "All issues · <projects>".
- OpenProject, which also has no `all`, stays as it is for now.

## Capabilities

### Modified Capabilities
- `issue-connections`: Filter.

## Impact

`internal/issues` (store.go `AllIssues`, redmine.go listing), `web/src/app/IssueEditor.tsx` and `issueProviders.ts`, one string in every catalog, docs/issue-import.md, docs/api.md. No new route, request target or stored field: the requests go to the same `/issues.json` listing without the assignee parameter.
