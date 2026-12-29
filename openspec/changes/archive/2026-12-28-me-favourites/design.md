## Context

`user_prefs.favourites` is one string of comma-separated `kind:id` entries (`docs/sync.md`). `GET /api/v1/me` already reads that row for the other preferences.

## Decisions

### D1. The stored entries, not resolved items

The field is the list `agenttools.FavouriteEntries` parses, the server's counterpart of `parseFavourites` in the web app: trimmed, in order, each entry once. Entries of an unknown kind or for a missing, archived or deleted item stay in, as in the stored value; the client skips them, which it can do because it loads the projects, labels and views anyway. Resolving them here would load every collection on each `/me` call.

### D2. Pinned views stay where they are

The sidebar leaves out a listed view whose `pinned` is false and adds the views with `pinned` true that the list does not name, by position. `GET /api/v1/views` already carries `pinned`, so the field does not repeat it; `docs/api.md` states the rule. Built-in views promoted through the old `sidebar_destinations` preference and never pinned since are not in the field: it is the stored preference, not the rendered group.

### D3. Not for tokens limited to workspaces

The entries can name items in workspaces the token does not cover, so the field stays out of `limitedTokenMeFields`.

### D4. Always present otherwise

The field is an empty list when nothing is pinned. An older server lacks it, so a client can tell "none" from "not supported".

## Data model

None: the preference already exists and syncs as before. No dependency, no size change.

## Interface budget

No screen changes.
