# Design

## D1. The same write as the web app

`project add --parent` sends `parent_id`, and no `workspace_id`, because a sub-project follows its root ancestor (web `planProject`). `project edit --parent` sends `parent_id` and a `position` after every live sibling under the new parent and not before now (web `moveProject`'s `lastAmongProjectSiblings`). The server adds `workspace_id` when the project leaves a parent (`keepProjectWorkspace`). When the project already has that parent, the edit sends the current value and no position, so nothing moves.

## D2. Refused locally, checked again on the server

The CLI resolves `--parent` with `findProject` (name, id or unique prefix, as `--project` does) and refuses an archived parent, the project itself and a sub-project of it at any depth, with exit 2. `validateProjectParent` still refuses a deleted parent and a cycle on the server.

## Data model

None: `parent_id` and `position` are existing project fields.

## Interface budget

No screen changes.
