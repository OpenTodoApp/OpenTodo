-- Emptying a large Trash (#2347): purging a task purges its deleted subtasks,
-- found by their parent_id. Without an index each lookup scans every task field
-- of the scope, so emptying a Trash of thousands of tasks grew with the square
-- of their number. This partial index holds one entry per task that has a
-- parent_id value, with the entity id. Idempotent, safe to re-run after renumbering.
CREATE INDEX IF NOT EXISTS scope_fields_parent ON scope_fields(scope_id, entity, value, entity_id) WHERE field = 'parent_id';
