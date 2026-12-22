## Context

`internal/issues` already separates a provider's REST client (`Provider`: `Account`, `List`) from the poller, the op mapping and the store. A provider returns normalised `Issue`s with a key, title, body, URL, state, close time, update time and labels, one numbered page at a time, from an updated-since cursor.

## Decisions

### D1 One client per provider behind the same interface
Each new provider is one file in `internal/issues` with `Account` and `List`, nothing else changes in the poller. Every listing asks for the items assigned to the token's user, open only on a first listing and every state after (so a close is seen), changed since the cursor when the API can filter by it. Trello and Deck cannot, so their clients drop older items themselves.

### D2 A provider registry
`providers.go` holds, per provider, the API path or API host, whether the host is fixed (Linear, Trello, ClickUp), the shape of a repositories entry, whether the token has two parts and whether the service has labels. `APIBase`, `ValidProvider`, `Filter.Validate(provider)`, `CheckToken` and the HTTP layer read it. A fixed host is replaced by the service's API host; any other host is used as is, which is how tests reach a fake.

### D3 Credentials
Headers per provider: `token` (Gitea), Basic `email:api-token` or Bearer PAT (Jira, by whether the token has a colon), the bare key (Linear, ClickUp), OAuth header with key and token (Trello, never in the URL), `X-Redmine-API-Key`, Basic `apikey:<token>` (OpenProject), Basic user and app password plus `OCS-APIRequest` (Deck), Basic with an empty user (Azure DevOps). Tokens stay in `<data>/secrets/issues.json` as one string; no schema change.

### D4 Pages that are cursors
Jira Cloud (`/search/jql`, `nextPageToken`), Linear (GraphQL `endCursor`) and ClickUp across several workspaces page with opaque tokens, while the poller asks for numbered pages and stores a page number for a partial run. `cursors` keeps each page's token for the life of a provider client (one run) and reaches an unknown page by walking from the nearest known one. A partial run resumed in a later run walks again, within the run's page budget. Deck's assigned scope is one page per board; Azure DevOps runs WIQL once per listing and reads 200 work items per page.

### D5 Reads sent as POST
Linear's GraphQL and Azure DevOps' WIQL are POST requests that only read. `api.post` sends them with the same limits, timeout, redirect refusal and outbound policy as GETs.

### D6 Done
Each service's own idea of done maps to `closed`: Jira's status category Done, Linear's completed or canceled state types, an archived or due-complete Trello card, Redmine's `is_closed` (or `closed_on` before Redmine 5.1), OpenProject's closed statuses (read once per run), a done or archived Deck card, Azure DevOps' Closed, Done, Removed, Resolved or Completed states of the stock processes, ClickUp's done and closed status types.

## Data model

None. The `provider` column is free text; no op field changes.

## Interface

The editor's first step replaces two provider buttons with one `Select` (an existing control) listing eleven services. Hosted-only services hide the host field; services without labels hide the label filter and label mapping. The screen keeps its three steps, chrome and actions, so it stays within the interface budget. No new pattern: the change follows the existing settings form pattern in docs/design-patterns.md, so no workbench proposal is needed.

## Size

No dependency (golang.org/x/net/html is already one). A few kilobytes of Go and of web code in the settings chunk, which loads only with Settings.

## Risks

- APIs change: Jira Cloud removed `/search` for `/search/jql`; the client uses the new endpoint on `*.atlassian.net` and the old one on Data Center.
- Linear sorts by newest change only; a run that runs out of pages may revisit items, which the deterministic op ids make harmless.
- Azure DevOps' done states differ in custom processes; a custom done state is read as open until the reconcile marks it unlinked.
