# Label commands in the CLI

## Why

GitHub issue #3298: after `ot import` created 18 labels, there was no way to list, rename or delete them from the command line. `ot` creates labels through `--label` but has no `label` command, so cleaning up meant the app's labels page, one label at a time.

## What Changes

- `ot label list|add|rename|rm`, like `ot project`: a label is named by its name (ignoring case and a leading `@`), id or unique id prefix. `list` shows id, name and colour; `add` prints the new id; `rm` asks unless `--yes` and is refused without it off a terminal or with `--json`.
- All four take `--json`; the writes take `--dry-run`, and they use the existing `/api/v1/labels` routes, so no new route, op field, setting or environment variable. Not **BREAKING**.

## Out of scope

- `ot label merge`: the REST API has no merge, and doing it in the CLI would rewrite every task's labels. The app's labels page merges.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `cli-client`: label commands beside the project and token commands.
