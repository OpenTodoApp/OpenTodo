## ADDED Requirements

### Requirement: Area term
`area` SHALL match tasks whose own project's flow is Area (project-flow "Areas"), OpenTodo's single action lists; `!area` SHALL therefore match every other task, those of the Inbox and of a sub-project with its own flow inside an area included. It SHALL be a keyword of the published grammar, accepted by the server's query validation for saved views and by the agent tools, evaluated on the device from local data with the same open-only default as every other term, and SHALL follow a project's flow changed on another device after sync without a reload. A custom field named "area" SHALL be reached only through its quoted name. The web and server evaluators SHALL agree, checked by the shared vectors.

#### Scenario: Single actions apart from projects
- **WHEN** "Home" is an area, "Move house" a parallel project, and the user saves a view `area`
- **THEN** the view lists the open tasks of "Home" and none of "Move house", and a view `!area & available` lists the available tasks of "Move house" and none of "Home"

#### Scenario: Sub-project of an area
- **WHEN** the area "Home" has the sequential sub-project "Kitchen renovation"
- **THEN** the tasks of "Kitchen renovation" match `!area`, not `area`

#### Scenario: Flow changed on another device
- **WHEN** a saved view `area` is open and another device turns "Errands" into an area
- **THEN** the open tasks of "Errands" appear in the view after sync, without a reload
