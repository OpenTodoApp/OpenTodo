## Why

Issue import only brings in issues assigned to the account, also when a connection lists repositories. On repositories a person owns, new issues usually have no assignee, so they never become tasks (GitHub issue 3613).

## What Changes

- A third filter scope, `all`: every issue of the listed repositories, whoever it is assigned to (none included), with the label filter still applying. Only for GitHub, GitLab and Gitea/Forgejo, whose repository listings take the assignee as an optional parameter; other providers answer 400 naming `scope`.
- The connection editor offers "All issues in these repositories" for those three providers; the card reads "All issues · N repositories".

## Capabilities

### Modified Capabilities
- `issue-connections`: Filter.

## Impact

`internal/issues` (store.go scope and validation, run.go, github/gitlab/gitea listings), `web/src/app/IssueEditor.tsx`, `IssuesPanel.tsx`, `web/src/lib/types.ts`, two strings in every catalog. No new route, request target or stored field: the filter is already stored as JSON; the requests go to the same repository listing without the assignee parameter.
