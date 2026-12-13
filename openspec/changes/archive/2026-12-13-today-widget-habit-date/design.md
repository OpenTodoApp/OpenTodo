## Context

The Today publisher compares local due dates for all rows. For a target habit the stored date can be an earlier series anchor.

## Decisions

Use the existing target predicate only for open habits. Keep the due value as the occurrence identifier for completion. Suppress the earlier date and overdue flag together, so row grouping, accessibility and locked counts agree.

## Risks / Trade-offs

The stored date still determines list membership. A timed habit retains its time. No schema, op, dependency, data migration or server API changes.
