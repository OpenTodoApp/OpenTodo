# Design

## D1. An allowlist, not a denylist

`handleMe` builds its answer as before and, for a token limited to workspaces, keeps only the members of `limitedTokenMeFields`: `user`, `auth`, `encryption`, `minClientVersion`, `time_format`, `day_parts`, `energy_levels`, `time_sectors`, `keep_open_subtasks`. These describe the person and the credential, never another workspace: the user's id, email, name and role; the token's own scope, id, name and write switches; whether the account is encrypted and its key version (no key material); the person's preferences, which every reach may already read (`user_prefs` is reach-readable in `internal/sync`).

Left out: `agent_excluded_projects` and `closed_list` (project and task ids outside the reach), `attachments` (usage of the whole account), `mfa`, `automations`, `maps`, `speech`. A field added to `/me` later is left out until someone adds it to the list, so the default is closed. `TestWorkspaceReachRoutes` pins the route as a reviewed decision.

Rejected: **changing `ot mcp` to start without `/me`.** The scope check that keeps decrypted content behind the agent gate (`--decrypt` needs a `read` or `agent` token) and the key-version check both need `/me`; dropping them weakens `--decrypt`. Rejected: **a new route for the credential only.** It duplicates `/me` and leaves older CLIs broken.

## D2. Security

The limited token still reaches no data outside its workspaces: the collection routes, `/mcp` and the sync service apply the reach. The account key never travels to the token; `GET /api/v1/encryption/keys` keeps refusing it, so the key is unlocked once with a sign-in or a token over every workspace and stays in the local key file. That key could decrypt other workspaces, but the server never sends the limited token their ciphertext.

## Data model

None: no op, no column, no migration. No dependency; no size impact.
