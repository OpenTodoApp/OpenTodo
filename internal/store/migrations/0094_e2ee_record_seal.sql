-- The key record's seal (OpenSpec change e2ee-rollback, design D9): a MAC a
-- device makes under the account key over the record's version, derivation
-- parameters, wraps and the time its enablement began, so a device that holds
-- the key notices a record the server relabelled. Opaque to the server, stored
-- as sent, replaced with the record. A side table rather than a column on
-- encryption_keys, because SQLite cannot run ALTER TABLE ADD COLUMN
-- idempotently (see 0093).
CREATE TABLE IF NOT EXISTS encryption_key_seals (
  user_id TEXT PRIMARY KEY REFERENCES encryption_keys(user_id) ON DELETE CASCADE,
  seal    TEXT NOT NULL
);
