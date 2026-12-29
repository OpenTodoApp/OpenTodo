# Design

## Context

Checked in the code of the three apps on 2026-12-27:

- OpenTodo keeps no list of the apps that use it: Connected apps lists AI apps with OAuth access only.
- Family holds one token per person, of scope `full`, limited to the home's workspace. Such a token cannot write preferences or call any route not declared open to it.
- Read's link to OpenTodo is optional. Without it Read knows no other app.
- Family and Read can reach OpenTodo at an address that a browser cannot open (a name inside Docker), and Family already has a setting for the public one.

## Goals / Non-Goals

**Goals:** an address is entered at most once; the row takes no attention from people with one app; an app that comes later needs no new design.

**Non-Goals:** see the proposal's Out of Scope.

## Decisions

### D1. What was chosen, and over what

Prototype reviewed: canvas "Le tue app: due proposte per il menu" (computer and phone, light and dark, the three apps).

| Question | Chosen | Rejected |
| --- | --- | --- |
| Where | "A · Riga in fondo": a row at the foot of the sidebar | "B · Menu del profilo": one more step, and only OpenTodo has such a menu |
| What it shows | Icons only, the name in the tooltip and for screen readers | Icon and name: the names are long and two of them fill the row |
| Where the list lives | Once, in OpenTodo, per person | The addresses of the others typed in each app |

The story `Proposals/your-apps` in the workbench, deleted when the change was archived, showed the row in the open sidebar, the icon rail and the phone drawer, and the settings page. The settings page was not in the prototype, so the maintainer saw it before it was merged, and approved it on 2026-12-27.

### D2. The data: one additive preference

`user_prefs.apps`, a string holding a JSON array, default `""`:

`[{"app":"family","url":"https://family.example.com","by":"<token id>"},{"app":"read","url":"https://read.example.com","by":"","off":true}]`

- `app`: a lower-case id of 1 to 32 letters. Clients draw the ids they know and keep the others.
- `url`: `http` or `https`, no user name, password, query or fragment, at most 500 characters, without a trailing slash.
- `by`: the token that added it; empty when a person did.
- `off`: the person removed it (D4).

At most 12 entries. The list is a setting and names no content, so it is not encrypted; the server has to read it to answer the routes. The value is written whole and the later write wins, as for `favourites`. A lost entry comes back by itself: an app puts its address again each day (D3). The parsing and the edits are one contract with vectors read by a Go and a TypeScript test.

Rejected: an entity per app. It would converge entry by entry, but adds an entity type, its export and its sync for a list of two or three that changes when an app is installed.

### D3. The routes

| Route | Who | Does |
| --- | --- | --- |
| `GET /api/v1/apps` | any signed-in caller, limited tokens included | `{"apps":[{"app":"opentodo","url":"…"},{"app":"read","url":"…"}]}` without the removed ones; `opentodo` first, only when the server's public address is configured |
| `PUT /api/v1/apps/self` | tokens that can write, limited ones included | `{"app":"read","url":"…"}`: adds or updates the caller's own entry |
| `DELETE /api/v1/apps/self` | as `PUT` | removes the caller's own entry |

An app calls `PUT` when it is connected, when its address changes and once a day, so it needs no other state. The address is the app's own, which it already knows. Without `opentodo` in the answer the app uses the address for browsers that it was configured with, and leaves OpenTodo out when it has none.

A limited token cannot write `user_prefs` through sync or the collections, and that stays so. The `PUT` and `DELETE` handlers write that one field for it, changing only the entry of the calling token. They build the op themselves and go through `ApplyStrict` and `NotifyApplied`; the request supplies no field name.

Rejected: opening `user_prefs` to limited tokens. It would let a token of one workspace change every preference.

### D4. Removing, and staying removed

Remove marks the entry `off` rather than deleting it when an app added it, because the app would put it back the next day. `PUT` leaves `off` as it is. The mark is matched by app and address, not by token, because Family makes a new token at each sign-in. Adding the same address by hand clears it. When a token is revoked, the server drops the entry it added, unless it is `off`.

### D5. Several entries of one app

Two homes can mean two Family servers. An entry is matched by its token first, then by app and address, so each has its own icon; when an app shows twice, the tooltip and the accessible name add the host.

### D6. The row

- Order: OpenTodo, Family, Read, then the apps that come later, then by address. There is nothing to arrange.
- 32 px high targets on a computer, 44 px on touch, the marks at 20 px, in the footer above the account row. On the icon rail they stack above the avatar. More than fit in one line wrap.
- An ordinary link: it opens in the same tab, and the browser's own gestures open a new one. In the phone apps another address opens in the system's browser, as today.
- `referrerpolicy="no-referrer"`, so an address with a task id never reaches the other app.
- The marks of Family and Read share a frame and differ inside it (a check, lines of text). They were legible side by side in the prototype; changing them is a matter for the brand, not this change.

### D7. The interface budget

The row is in the footer, which is pinned: no row of chrome above a list, no primary destination, no scroll region, no task property, no shortcut. A person with OpenTodo alone sees no change. Patterns used: Where an item goes in the sidebar; One feature, one place (the list is edited only in Settings → Integrations → Your apps).

### D8. Security

- An app's token can place a link in the person's sidebar. The address is limited to `http` and `https`, checked on writing and again before it is drawn, since a session can write the preference through sync. It is drawn only under the mark of a known app; the tooltip and Settings show the address, and Settings can remove it.
- An import does not bring the list back, so a file from someone else cannot place a link; a connected app adds itself again.
- The server never requests the addresses, so they open no way into its network.
- `read` and `agent` tokens cannot write the list. An assistant cannot place a link.
- `GET` tells a limited token the addresses of the person's other apps. That is the purpose; it carries nothing of other workspaces.
- On a demo the two writes are refused.

## Risks / Trade-offs

- [The later write wins for the whole list: an edit made offline can drop an app added meanwhile] → the app adds itself again within a day.
- [An app older than its change does not add itself] → it is added by hand.
- [An app learns a wrong public address] → Settings shows the address and the app's own setting corrects it.

## Data model, size and memory

One additive string field; no migration, no table, no new dependency. No effect on the image. The value is a few hundred bytes per person.

## Rollout

1. OpenTodo: the field, the routes, the row and the settings page, in one release.
2. Read and Family: each puts its address, reads the list and draws the row, in a change of its own repository. Against an older OpenTodo the routes answer 404 and the app shows OpenTodo alone.
3. Later: the phone apps open one another when installed.
