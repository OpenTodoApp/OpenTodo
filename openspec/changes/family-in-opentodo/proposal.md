# Family in OpenTodo: the household module and one server for OpenTodoFamily

## Why

OpenTodoFamily (`OpenTodoApp/OpenTodoFamily`) is a second server that a home installs beside OpenTodo. Its chores, lists,
meals and people already live in an OpenTodo workspace; what it adds is a Go server of its own (about 17,000 lines with
tests) that sits between its web app and OpenTodo and holds the household logic: turns and being away, requests between
people, the weekly hand-over of an area, the noon proposal, stars, the three notifications, and the scheduled jobs behind
them. To reach OpenTodo it keeps one sealed, workspace-scoped token per person and asks for a password again for the
actions a scoped token cannot do.

Two servers mean two things to install, update and keep compatible, and a token layer that exists only because Family is
outside. The owner decided on 2026-12-17 to make OpenTodo Family's server: a home installs OpenTodo, the owner turns
Family on, and the Family web app and the coming Family apps for iPhone, iPad and Android connect to that one server.
Nobody runs a service for the homes.

## What Changes

This is an umbrella change: the architecture, the rules and the order. Each step is its own change.

- **A module, `family`, off by default.** An owner switch, **Family** (`family.enabled`), in Settings → Features, like
  `desks.enabled`. While it is off, nothing of Family is served and no job runs. When it is on, a member can make a
  workspace a **home**.
- **Two ways to get Family, one server.** The separate OpenTodoFamily server goes away; both ways run only OpenTodo.
  - **Install Family:** the Family install guide starts OpenTodo, the same image with the same updates, with Family
    already on at first start (an optional preset in that guide's compose file, design D8). The home opens `/family/` or
    the app and never has to see OpenTodo's own screens.
  - **Already have OpenTodo:** the owner updates to a release with the module, turns Family on in Settings → Features, and
    the home connects the app or opens `/family/`.
- **The household logic moves in.** Family's `internal/household` and its jobs become `internal/family`, acting as the
  signed-in member in-process. Every write goes through `internal/sync` (`ApplyStrict`, then `NotifyApplied`), so a chore
  taken in Family converges on every device like any other op. The scoped tokens, the password prompts and the
  server-to-server sign-in go away. How the data is laid out in the workspace does not change (projects "Faccende",
  "Persone", lists, meals and recipes as tasks and notes), so a home stays readable in OpenTodo and can leave Family at any
  time.
- **Family's own tables** (photos, rides, stand-ins, thanks, notices, shared lists, settings) become tables of OpenTodo's
  store, scoped to the home's workspace and deleted with it.
- **The home's tablet signs in without an email.** A member who manages the home pairs a tablet with a code; the tablet
  gets a device session limited to that home and to what everyone in it may see. People without an account (small
  children) stay entries of the home, as today.
- **The Family web app is served by OpenTodo** at `/family/`, built from `web/family/` as its own entry, so OpenTodo's
  first-load budget does not change.
- **Notifications** use OpenTodo's providers: Web Push, UnifiedPush on Android, and the iPhone relay (`ios-push-relay`) where
  the owner turned it on.
- **Moving a home.** An import reads an OpenTodoFamily data folder and brings its tables in, for the homes that use the
  separate server today.
- **The apps** (the Family umbrella `native-apps`) connect to OpenTodo. Their first start asks "Do you already have
  OpenTodo?": yes, the person scans the tablet's code or types the address and signs in, and the app offers to make a
  workspace a home (or says whom to ask to turn Family on); no, the app links to the install guide, where OpenTodo starts
  with Family already available.

The steps, in order: `family-module` (switch, home, logic, jobs, routes), `family-tablet` (paired device session),
`family-web` (the web app at `/family/`), `family-notifications`, `family-import`, then the Family apps.

Not **BREAKING**: no new mandatory environment variable and no change to the op log format. New op fields, if any step
needs one, are additive and declared in `Schema`.

Advances ROADMAP 0.21 "Horizons and home" (the household), after `chore-rotation` and `reusable-lists`.

## Out of scope

- Accounts without an email as a general OpenTodo feature: the tablet's device session is for a home only. Real
  profiles for people without an account are a later change (`household-profiles`).
- Personal stars and rewards that buy things: Family builds only the shared jar (`stars-together`).
- A paid tier of the server. The Family apps may be sold in the stores; the server and the web app stay free.
- Removing the separate OpenTodoFamily server before `family-import` has moved the homes that use it.

## Capabilities

### New Capabilities

- `family`: the module, a home, who can turn it on, what the tablet sees, and what leaving looks like.

### Modified Capabilities

None in this change. The steps modify `settings`, `notifications` and `auth`.

## Impact

- Planning only in this change: `openspec/changes/family-in-opentodo/`, `ROADMAP.md`.
- The steps add `internal/family`, store migrations, routes under `/api/v1/family/` (all authenticated, demo-denied where
  abusable), `web/family/`, and an importer.
- The OpenTodoFamily repository keeps the design history; its server is retired after `family-import`.
