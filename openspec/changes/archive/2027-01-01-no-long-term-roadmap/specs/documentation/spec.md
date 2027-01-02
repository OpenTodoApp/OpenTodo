## REMOVED Requirements

### Requirement: Public roadmap page
**Reason**: The project grows from requests and has no feature plan months ahead; a generated table of planned changes read as a promise.
**Migration**: The page keeps its address and points to the public board, the changelog and `PLAN.md`.

## ADDED Requirements

### Requirement: What comes next page
The documentation SHALL include a page "What comes next", on the docs website at the address of the former roadmap page and in the in-app Help under the "About" group of the full guide list. It SHALL link the public board of requests, the changelog, the plan for how the project is run and where to ask for something. It SHALL NOT list planned features or give dates. `ROADMAP.md` SHALL stay in the repository as a short page with the same links, so links from older releases and posts keep working.

#### Scenario: Someone looks for the roadmap
- **WHEN** a person opens the former roadmap address on the docs website, or `ROADMAP.md` in the repository
- **THEN** they read that there is no long-term feature roadmap and find the links to the board and the changelog

#### Scenario: Offline Help
- **WHEN** the installed app is offline and the user opens Help, then About, then What comes next
- **THEN** the page is shown from the bundled help
