## ADDED Requirements

### Requirement: Group a project with its sub-projects by project
While a project's List includes its sub-projects, its Group by SHALL also offer Project, and only then or while Project is chosen. Grouped by Project, the project's own top-level tasks SHALL come first under the project's name, then each sub-project with open tasks in the sidebar's order, headed by its path below the project (for example "Garden › Beds"); each task SHALL keep its subtasks under it, and Later and Completed SHALL stay at the end. While sub-projects are not included, a stored Project grouping SHALL read as grouping by section.

#### Scenario: Sub-projects in sidebar order
- **WHEN** "Home" includes its sub-projects "Kitchen" and "Garden" (with "Beds" inside it) and is grouped by Project
- **THEN** Home's own tasks come first under "Home", then "Kitchen", "Garden" and "Garden › Beds" in the sidebar's order

#### Scenario: Not offered without sub-projects
- **WHEN** a project's List does not include its sub-projects and is not grouped by Project
- **THEN** its Group by does not offer Project
