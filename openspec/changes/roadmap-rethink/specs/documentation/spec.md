## MODIFIED Requirements

### Requirement: Public roadmap page
The documentation SHALL include a roadmap page, generated at docs build from the milestone tables of the roadmap in detail (`openspec/roadmap.md`, or `ROADMAP.md` in a tree without it) and the OpenSpec state of each named change. Each change SHALL be shown with one of these statuses:
- "Shipped in x.y" when archived, with the oldest release of the changelog that names it, or else the last release on the first release date on or after the change's archive date;
- "Shipped" when archived after the last release;
- "In progress (n of m)" when its tasks are partly checked;
- "Planned" otherwise.

The page SHALL be on the docs website and in the in-app Help under an "About" group of the full guide list. The status SHALL be text, never colour alone. The docs check SHALL fail when the generated page is stale.

#### Scenario: A change ships
- **WHEN** `time-sectors` is archived and the 0.21.0 changelog section names it
- **THEN** after the next docs build the roadmap page shows "Shipped in 0.21" for it

#### Scenario: Stale page
- **WHEN** a pull request checks tasks in `openspec/changes/plan-objectives/tasks.md` without rebuilding the docs
- **THEN** the docs check fails because the generated roadmap is stale

#### Scenario: Offline Help
- **WHEN** the installed app is offline and the user opens Help, then About, then Roadmap
- **THEN** the roadmap of the version the app runs is shown from the bundled help

#### Scenario: Tables from the roadmap in detail
- **WHEN** `openspec/roadmap.md` has a "Milestones" section with a table naming `quiet-mode` under "Calm and simple", and `ROADMAP.md` has no tables
- **THEN** after the next docs build the roadmap page shows a "Calm and simple" table with `quiet-mode` and its status

## ADDED Requirements

### Requirement: Roadmap for people
`ROADMAP.md` SHALL be written for people deciding whether to use OpenTodo and for people who build on it, not as a list of changes. It SHALL hold, in this order: where OpenTodo is going; the principles that do not change; what people can count on (licence and price, their data, stability, what happens if the maintainer stops, who pays, accessibility, performance and languages); a weekly lane for bugs and small improvements with the numbers of the last 30 days and the date they were taken; a short range of at most five items; a medium range of at most seven; a long range of directions; how to build on OpenTodo; what was dropped or changed; the last releases; and how the roadmap works. It SHALL carry no dates for future work and SHALL say that its horizons are intents, not promises. Its short range, numbers and last releases SHALL be updated at every minor release. The change-by-change tables SHALL live in `openspec/roadmap.md`, which every open change SHALL be listed in, under an area or under "Not yet placed".

#### Scenario: Someone deciding whether to switch
- **WHEN** a person reads the first screen of `ROADMAP.md`
- **THEN** they read where OpenTodo is going and the principles, before any change name

#### Scenario: A sixth short-range item
- **WHEN** a pull request adds a sixth item to the short range
- **THEN** the review asks to move one item to the medium range first

#### Scenario: A new open change
- **WHEN** `/opsx:propose` creates a change
- **THEN** a row for it is added to `openspec/roadmap.md`, under its area or under "Not yet placed"
