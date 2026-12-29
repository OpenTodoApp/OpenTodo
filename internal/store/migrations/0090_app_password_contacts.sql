-- App passwords for the user's people as an address book (OpenSpec change
-- people-on-phone, D1): one row per such password, written when it is created,
-- removed with it. No row is the default, calendars. A binary from before this
-- change ignores the table, so the password also gets a scope that covers no
-- list: from 1.3.0, the first that reads scopes, it reaches nothing there. An
-- older one would take it for a calendar password. Idempotent.

CREATE TABLE IF NOT EXISTS app_password_contacts (
  app_password_id TEXT PRIMARY KEY REFERENCES app_passwords(id) ON DELETE CASCADE
);
