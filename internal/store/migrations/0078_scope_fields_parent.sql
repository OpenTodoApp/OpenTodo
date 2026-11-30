-- Emptying a large Trash (#2347): purging a task purges its deleted subtasks,
-- found by their parent_id, and its attachments and time entries, found by
-- their task_id. Without these indexes each lookup scans every task field (or
-- every time entry field) of the scope, so emptying a Trash of thousands of
-- tasks grew with the square of their number. Each partial index holds one
-- entry per row with that field, with the entity id. Idempotent, safe to re-run
-- after renumbering.
CREATE INDEX IF NOT EXISTS scope_fields_parent ON scope_fields(scope_id, entity, value, entity_id) WHERE field = 'parent_id';
CREATE INDEX IF NOT EXISTS scope_fields_task ON scope_fields(scope_id, entity, value, entity_id) WHERE field = 'task_id';
