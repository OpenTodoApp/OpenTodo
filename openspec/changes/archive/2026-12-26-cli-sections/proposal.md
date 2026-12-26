## Why

A script or an assistant using `ot` can create tasks in a project but cannot see its sections or place a task in one; it has to fall back to raw REST calls (GitHub issue 3647).

## What Changes

- `ot section list --project <ref>` lists a project's live sections in order; `--json` prints them as the REST API returns them.
- `ot section add <name> --project <ref>` creates a section at the end of the project, with `--dry-run` and `--idempotency-key`.
- `--section <name-or-id>` on `ot add` and `ot edit` sets the task's section, resolved only among the sections of the task's project; `ot edit --section none` clears it.

## Capabilities

### Modified Capabilities
- `cli-client`: sections in the CLI.

## Impact

`internal/cli` only (new `cmd_sections.go`, the `section` command, a `--section` flag, a `section` output schema). The server already validates a task's section against its project and accepts sections on agent routes; no server change.
