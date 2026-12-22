## Why

Issue import reads only GitHub and GitLab. People who plan their day in OpenTodo but are handed work in Jira, Linear, Trello, Gitea or Forgejo, Redmine, OpenProject, Nextcloud Deck, Azure DevOps or ClickUp have to copy it by hand. Super Productivity reads all of these; the maintainer asked for the same.

## What Changes

- Nine more providers for issue connections: `gitea` (Gitea and Forgejo, Codeberg included), `jira` (Cloud and Data Center), `linear`, `trello`, `redmine`, `openproject`, `deck` (Nextcloud Deck), `azure` (Azure DevOps) and `clickup`. Each reads the items assigned to the token's user, as tasks that follow them exactly as GitHub and GitLab issues do today.
- Each provider has its own token shape (two-part tokens are `email:api-token`, `key:token` or `user:app-password`), its own shape for a repositories entry (project key, team key, board id, list id…) and says whether it has labels.
- Hosted-only services (Linear, Trello, ClickUp) take no host.
- The connection editor picks the service from a list instead of two buttons and names the scope as the service does.
- Still read-only: nothing is written back to any provider. Writing a done state or tracked time back is a later, separate change.

## Capabilities

### New Capabilities

### Modified Capabilities
- `issue-connections`: new "Providers" requirement; "Connection fields", "Filter", "Connection editor" and "Privacy of tokens and issue content" cover the new providers.

## Impact

`internal/issues` (one client per provider, a provider registry, cursor paging), `internal/httpapi/issues*.go` (per-provider token, host and filter checks), `web/src/app/IssueEditor.tsx`, `IssuesPanel.tsx`, `issueProviders.ts`, docs `docs/issue-import.md` and `docs/api.md`, ten new interface strings in every catalog. No new dependency, no op change, no migration (the provider column is free text), no new environment variable.

Out of scope: writing back to providers (status, time), pull requests, Plainspace, Google Calendar and CalDAV (calendar sync already covers them). Advances no ROADMAP.md item; it extends an existing integration, within the rule that OpenTodo gets enhancements and no new features.
