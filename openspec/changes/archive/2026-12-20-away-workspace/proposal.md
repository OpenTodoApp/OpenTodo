# Away for a whole workspace

## Why

GitHub issue #3206: someone with a Personal and a Work workspace wants Away for Work only. Today that means ticking every Work project under Only; a project added later is easy to miss, and Work's tasks without a project cannot be chosen at all.

## What Changes

- With more than one workspace, **Only** in the Away dialog also lists the workspaces. A chosen workspace covers the repeating tasks of its projects and sub-projects and those without a project.
- The existing rules stay: a series assigned to someone else is never covered, a series of a shared project only when that project is chosen, a series the user may not edit never.
- API: `POST /api/v1/away` takes `workspaces` (ids); an unknown one answers 404. CLI: `ot away … --workspace <ref>`, the command's workspace as `ot import` reads it.
- Pausing reminders stays for the whole account (pixari, 2026-12-20): a per-workspace pause is a larger server change and can follow.

No new op field (the scope is not stored), no route, no environment variable.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `away-periods`: a workspace in the scope.
