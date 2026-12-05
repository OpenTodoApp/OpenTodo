## Why

Back from a project opened in the Weekly review's project walk returned to the first unfinished step, not the Projects step (#2257): the step lived only in the screen's state, while the address stayed `/review`.

## What Changes

- The address follows the review's current step (`/review/projects`), replacing the history entry, so steps add no Back stops.
- A step's address change keeps the step's own focus rule (focus on its title) instead of the page-change rule.

## Capabilities

### Modified Capabilities
- `weekly-review`: the Review screen requirement says the address follows the step.

## Impact

`web/src/app/review/ReviewView.tsx`, `web/src/app/Shell.tsx`. No server or op change. Based on the idea in #2273 by theluckystrike.
