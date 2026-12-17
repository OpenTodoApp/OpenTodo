# Design

## Context

OpenTodoFamily today: phone or tablet (React PWA with Dexie) → Family server (Go, SQLite: sign-ins, sealed tokens, a few
tables) → OpenTodo REST, one scoped token per person. Its findings on a real OpenTodo (OpenTodoFamily `PLAN.md` §7): a
scoped token can take and leave a chore, cannot share lists or make groups, cannot use occurrence routes; two ticks in a
row complete twice. Family works around each.

## Goals / Non-Goals

**Goals:** one server; the same Family a home uses today; data where it already is; nothing running when the switch is off.

**Non-Goals:** rewriting Family's screens; making OpenTodo's own screens household-aware.

## Decisions

### D1. A module behind an owner switch

`family.enabled` in the tenant services, read like `desks.enabled`. Off: `/family/` and `/api/v1/family/` answer 404 and
the jobs do not start. A workspace becomes a home by an explicit action of a member who can manage it; that writes a
home record, not an op (membership-like, never an op).

### D2. In-process, as the member, through the op log

The ported logic calls OpenTodo's services instead of its REST client. Each request runs as the signed-in member (or the
tablet's device session, D4), so permissions are OpenTodo's own and "who did it" is right. Writes use `ApplyStrict`, so
offline clients converge. Two ticks in a row are settled by the occurrence the tick names, which in-process code can use
(the scoped-token limit disappears). Workarounds that existed only for the token (password prompts, re-assigning after a
tick) are removed with their tests.

### D3. Data model

Unchanged in the workspace. Family's own tables move to the store with a `workspace_id` and are deleted with the
workspace. Photos stay sealed with the server's key. No op field is renamed or removed; a new one only if a step proves
it needs one.

### D4. The tablet

A member who can manage the home creates a pairing code (short-lived, single use, rate limited). The tablet exchanges it
for a device session scoped to that home's workspace, with a fixed set of rights: read what everyone may see, tick and
take chores for people of the home, accept requests. It can be revoked from the home's settings and from Settings →
Devices. It is not an account and cannot sign in anywhere else.

### D5. The web app

Family's React app moves to `web/family/` and is built as a second entry served at `/family/`, with its own service
worker scope. It keeps its own look (Family's tokens) and does not load OpenTodo's bundle, so `make bundle-budget` for
OpenTodo is unchanged; Family gets its own budget (today 105 KB first load).

### D6. The apps

The Family apps follow `native-apps` in the OpenTodoFamily repository, now with OpenTodo as the server. Living in this
repository, they can share OpenTodo's shells as a second app target instead of a copy; decided in that change.

### D7. Leaving

Turning a home off keeps every task and note; Family's own tables for it are deleted after a confirmation. Turning the
switch off keeps all homes and their tables, and serves nothing until it is on again.

### D8. Installing Family is installing OpenTodo

There is one image. The Family install guide's `compose.yaml` runs OpenTodo with `OPENTODO_FAMILY=on`, an optional preset
read only at first start: it turns the owner switch on and opens the first-run setup on Family's welcome instead of
OpenTodo's. It is never required, changes nothing after the first start (the switch in Settings wins), and every other
install keeps Family off. Updates are OpenTodo's: one version, one changelog, one image.

## Risks / Trade-offs

- **OpenTodo grows by a product.** Kept apart in `internal/family` and `web/family/`, off by default, with its own budget.
- **The port is large.** Done in steps, each behind the switch, with Family's own end-to-end tests moved over first.
- **Server-side logic in a local-first app.** Family's logic runs on the server, as it does today; screens that must work
  offline (shopping, ticking) keep their queue on the device, as `chores-without-network` and `shopping-without-network` do.

## Open Questions

- Does the Family web app keep its own repository for issues and design history, or move entirely?
