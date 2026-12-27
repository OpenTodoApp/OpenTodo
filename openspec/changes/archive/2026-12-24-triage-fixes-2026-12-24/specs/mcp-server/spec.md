## ADDED Requirements

### Requirement: Search without descriptions
`search_tasks` SHALL accept an optional boolean `include_descriptions`, true by default. With false it SHALL still match the query against descriptions but SHALL leave every match's `description` out, as `list_tasks` does. Any other value SHALL be refused as invalid input. The tool keeps its authentication and reach.

#### Scenario: Titles only
- **WHEN** an assistant calls `search_tasks` with `{"query": "passport", "include_descriptions": false}` and a task's note mentions a passport
- **THEN** that task is in the results without a `description`

#### Scenario: Wrong type
- **WHEN** an assistant calls `search_tasks` with `"include_descriptions": "no"`
- **THEN** the call fails as invalid input and nothing is returned
