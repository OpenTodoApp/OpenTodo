## ADDED Requirements

### Requirement: Sub-projects in the CLI
`ot project add <name> --parent <project>` SHALL create the project under an open project named by name, id or unique id prefix, and the new project SHALL follow its parent's workspace. `ot project edit <ref> --parent <project>` SHALL move a project under another open project, placed after its new siblings, and `--parent none` SHALL move it to the top level, keeping its workspace. The CLI SHALL refuse an archived parent, the project itself and one of its own sub-projects with exit code 2 before any write, and the server SHALL check the tree again. The write SHALL be the same `parent_id` change the web app makes, so offline devices converge on it at their next sync like any project change.

#### Scenario: Create a sub-project
- **WHEN** the user runs `ot project add "Website redesign" --parent Work`
- **THEN** the new project's `parent_id` is Work's id and the web app shows it under Work after its next sync

#### Scenario: Move a project
- **WHEN** the user runs `ot project edit "Website redesign" --parent Marketing`, then `ot project edit "Website redesign" --parent none`
- **THEN** the project is first under Marketing, last among its sub-projects, then at the top level in the same workspace

#### Scenario: Under its own sub-project
- **WHEN** the user runs `ot project edit Marketing --parent "Website redesign"` while Website redesign is under Marketing
- **THEN** the command exits with code 2, names the reason and changes nothing
