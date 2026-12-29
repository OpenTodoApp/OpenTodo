-- A calendar sync connection that writes tasks into no calendar and only shows
-- the account's calendars (OpenSpec change calsync-read-only). A row means
-- read-only. A side table, so calsync_connections keeps its exact columns: an
-- older binary sees the empty target, takes the connection for one that has
-- not chosen a calendar yet and contacts nothing. Server configuration, never
-- an op, not in the export.
CREATE TABLE IF NOT EXISTS calsync_read_only (
  connection_id TEXT PRIMARY KEY REFERENCES calsync_connections(id) ON DELETE CASCADE
);
