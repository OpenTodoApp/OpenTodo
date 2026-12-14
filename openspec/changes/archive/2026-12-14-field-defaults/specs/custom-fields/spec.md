## ADDED Requirements

### Requirement: Default values for new tasks
A field definition SHALL have the additive content field `default_value`: the JSON of a value of its type, or empty for none, converging by last-writer-wins and set offline in the Fields dialog (each field's **Default** button opens an editor of its type, labelled "Default for new tasks", and the button then reads "Default: <value>"). A task created on a device in a project SHALL start with the default of every live field that applies to that project (its own, inherited, workspace and global fields), written in the task's creation operation as any value. Existing tasks, tasks moved into the project and tasks without a project SHALL NOT be changed. A default that no longer fits its field (a choice no longer among the options, a value of another type) SHALL be no default; renaming the option that is the default SHALL keep it the default; an unticked checkbox SHALL be no default. Tasks created through the REST API or the assistant tools SHALL start empty, as the server cannot read an encrypted default; they set values explicitly.

#### Scenario: A new task starts with the default
- **WHEN** "Status" in "Kitchen" has the default "Quote" and the user adds the task "Paint" to Kitchen, offline
- **THEN** Paint's Status reads "Quote", tasks created before keep an empty Status, and Paint reaches the other devices with that value after sync

#### Scenario: Renamed default option
- **WHEN** the default "Quote" is renamed to "Estimate" in the options
- **THEN** the field's default reads "Estimate" and the next new task starts with "Estimate"
