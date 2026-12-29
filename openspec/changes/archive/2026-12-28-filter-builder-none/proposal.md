## Why

The filter builder's Project condition lists only projects, so a person looking for
tasks without a project concludes it cannot be done (#3913). The option exists, under
State, far from where it is looked for. The same holds for no due date, no deadline,
no start date, no section and no labels; only Assignee already offers its empty case
(Unassigned) in its own picker.

## What Changes

- The Project, Section and Label pickers of the condition dialog start with "No
  project", "No section" and "No labels".
- Due date, Deadline and Start date start their When list with "No due date", "No
  deadline" and "No start date", which hides the comparison.
- Each writes the State list's keyword, so the query language and saved views do not
  change; a query holding one of them opens in its own condition.

Out of scope: removing these keywords from the State list (kept, so nothing moves for
people who found them there), the grammar, the server. Advances no ROADMAP.md item
(an enhancement of the existing builder).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `filter-queries`: new requirement "Empty values in the condition builder".

## Impact

`web/src/app/filter/ConditionEditor.tsx` and its test. No new string, no data, no op,
no route. Works offline as the builder always has.
