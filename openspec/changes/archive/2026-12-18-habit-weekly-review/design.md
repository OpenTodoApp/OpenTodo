# Design: Habit series in the weekly review

## Decisions

### D1: Filter in `reviewSteps`, not in `countedTasks`
- `countedTasks` is Statistics' selection and must keep counting habit completions for stats. Filtering only the review's task lists (`counted` input to inbox/overdue/ahead, plus the someday filter) keeps stats untouched.
- The project walk and waiting counts are project-level and untouched.

### D2: Exclusion alone
- Habits stay visible through the review's existing Habits section; no new strip is added to the task steps.

## Data model & size impact
- No schema or sync change; no new dependencies; negligible bundle delta.
