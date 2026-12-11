-- The colour a person chose for a calendar of a calendar sync connection
-- (GitHub issue #2180). It wins over the provider's colour on every cycle;
-- deleting the row goes back to the provider's. Server data, never an op.
CREATE TABLE IF NOT EXISTS calsync_calendar_colors (
  connection_id TEXT NOT NULL REFERENCES calsync_connections(id) ON DELETE CASCADE,
  calendar_url  TEXT NOT NULL,
  color         TEXT NOT NULL,
  PRIMARY KEY (connection_id, calendar_url)
);
