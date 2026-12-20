## ADDED Requirements

### Requirement: Design guide in the workbench
The workbench SHALL have a Guide section, listed after the Introduction, that shows the design system, the interface guide, the patterns and the design decisions. Each Guide page SHALL render its Markdown page from `docs/`, so the text has one source. The patterns page SHALL say, for each recurring choice, which pattern to use, and SHALL show a live example drawn with the shared primitives. The decisions page SHALL list the design decisions taken for the app, newest first, each with its date and where it came from.

#### Scenario: Reading the patterns
- **WHEN** a contributor opens Guide → Patterns in the workbench
- **THEN** the page shows the text of `docs/design-patterns.md` and, under it, a live example of the settings rows and of the controls for a setting

#### Scenario: One source for the guide
- **WHEN** a contributor edits `docs/design-decisions.md` and reloads the workbench
- **THEN** Guide → Decisions shows the edited text, with no second copy to update

### Requirement: Design proposals before code
A change that adds a screen or a pattern, or changes a screen's layout, SHALL first show its design as stories under Proposals in the workbench, one story per alternative, drawn with the shared primitives and fixture data. A proposal story SHALL be checked by the accessibility gate and SHALL NOT have a visual baseline. The repository SHALL offer one command that photographs a change's proposal stories at 1280 and 390 px in light and dark.

#### Scenario: A proposal without the tag
- **WHEN** a contributor adds a story under `web/src/proposals/` whose meta lacks the `no-visual` tag
- **THEN** `npm test` fails and names the file

#### Scenario: Shots for review
- **WHEN** a contributor runs `make proposal-shots NAME=features-one-list`
- **THEN** a PNG for each story of that proposal at 1280 and 390 px, light and dark, is written under `shots/proposals/features-one-list/`

#### Scenario: Proposal with an unnamed control
- **WHEN** a proposal story renders an icon-only button without an accessible name
- **THEN** the accessibility gate fails and names the story

### Requirement: Published workbench
The workbench built from `main` SHALL be published as a static site, so the guide and the proposals can be read without a checkout. Publishing SHALL NOT change the app, the server or any release artifact.

#### Scenario: A guide edit reaches the site
- **WHEN** a pull request that changes `docs/design-patterns.md` merges into `main`
- **THEN** the published workbench shows the new text once the publish workflow has run
