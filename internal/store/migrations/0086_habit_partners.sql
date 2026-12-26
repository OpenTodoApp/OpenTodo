-- Habit partners (OpenSpec change `habit-partners`, design D1-D2): who may see
-- one of a person's habits, and the cheers between the two. Server-side
-- account state like project_members: never synced, never written to the op
-- log. Idempotent, so the migration is safe to re-run.
--
-- owner_id invited; task_id is the owner's habit. partner_id is NULL for an
-- address without an account: nobody can answer that invitation.
-- partner_task_id is the partner's own habit in a `together` partnership.
-- since is the date it was accepted, on the partner's day.
CREATE TABLE IF NOT EXISTS habit_partners (
  id              TEXT PRIMARY KEY,
  owner_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id         TEXT NOT NULL,
  partner_id      TEXT REFERENCES users(id) ON DELETE CASCADE,
  partner_task_id TEXT NOT NULL DEFAULT '',
  email           TEXT NOT NULL,
  mode            TEXT NOT NULL CHECK (mode IN ('watch', 'together')),
  created_at      INTEGER NOT NULL,
  expires_at      INTEGER NOT NULL,
  accepted_at     INTEGER,
  declined_at     INTEGER,
  since           TEXT NOT NULL DEFAULT '',
  UNIQUE (owner_id, task_id, email)
);
CREATE INDEX IF NOT EXISTS habit_partners_partner ON habit_partners(partner_id);

-- A cheer, a wave (one per doer's day) or a sealed note, which opens when the
-- receiver's kept days reach opens_at.
CREATE TABLE IF NOT EXISTS habit_cheers (
  id             TEXT PRIMARY KEY,
  partnership_id TEXT NOT NULL REFERENCES habit_partners(id) ON DELETE CASCADE,
  from_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('cheer', 'wave', 'sealed')),
  text           TEXT NOT NULL DEFAULT '',
  day            TEXT NOT NULL,
  opens_at       INTEGER,
  opened_at      INTEGER,
  thanked_at     INTEGER,
  created_at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS habit_cheers_partnership ON habit_cheers(partnership_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS habit_cheers_one_wave ON habit_cheers(partnership_id, from_id, day) WHERE kind = 'wave';
