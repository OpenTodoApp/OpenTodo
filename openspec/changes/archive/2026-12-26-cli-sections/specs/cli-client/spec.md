## ADDED Requirements

### Requirement: Sections in the CLI
`ot section list --project <ref>` SHALL list the project's sections that are not deleted, in their order, and `--json` SHALL print them as the REST API returns them. `ot section add <name> --project <ref>` SHALL create a section in that project and print its id, with `--dry-run` and `--idempotency-key` like other creates. Both SHALL exit with code 2 without `--project`. `--section <ref>` on `ot add` and `ot edit` SHALL set the task's `section_id` to a section named by its id, a unique id prefix or its name ignoring case, looked up only among the sections of the project the task will be in (the `--project` given, otherwise the task's current project); a name that matches no section there, a name shared by two of its sections, and a task without a project SHALL exit with code 2 before any write, and the dry run SHALL show the resolved `section_id`. `ot edit --section none` SHALL take the task out of its section.

#### Scenario: Place a new task in a section
- **WHEN** the user runs `ot add "Write tests" --project Work --section "to do"` and Work has a section "To do"
- **THEN** the task is created in Work with that section's id as `section_id`

#### Scenario: Section of another project refused
- **WHEN** the user runs `ot edit 3f1d --section Garden` on a task in Work and only the project Home has a section "Garden"
- **THEN** the command exits with code 2, names Work's sections and changes nothing

#### Scenario: Ambiguous section name
- **WHEN** Work has two sections named "Dup" and "dup" and the user runs `ot edit 3f1d --section dup`
- **THEN** the command exits with code 2 and asks for the id
