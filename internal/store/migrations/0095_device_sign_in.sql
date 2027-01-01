-- device-sign-in (OpenSpec change device-sign-in, design D3): a device without
-- a keyboard shows a code, a person approves it on their phone, and the device
-- holds a grant of its own. Server state outside the op log, like the app
-- sign-in tables it follows; no refresh token is stored in the clear.
--
-- The grants have tables of their own rather than a scope column on
-- app_sign_in_grant: a server downgraded to a version without this change
-- would refresh such a grant as an app's, which acts as `full`, and turn a
-- `read` device or one limited to workspaces into full access. Without the
-- tables it does not know the refresh token and refuses it.
--
-- Idempotent.

-- device_sign_in_grant is one signed-in device. The refresh token rotates on
-- every use; token_id names the api_tokens row of the current access token.
-- Revoking a grant deletes its row, so every token of it is unknown from then on.
CREATE TABLE IF NOT EXISTS device_sign_in_grant (
  id                 TEXT PRIMARY KEY,
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device             TEXT NOT NULL DEFAULT '',
  scope              TEXT NOT NULL,
  refresh_hash       TEXT NOT NULL UNIQUE,
  token_id           TEXT NOT NULL DEFAULT '',
  refresh_expires_at INTEGER NOT NULL,
  created_at         INTEGER NOT NULL,
  last_used_at       INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS device_sign_in_grant_user ON device_sign_in_grant(user_id);

-- The refresh tokens a grant already exchanged: one coming back revokes the
-- grant (reuse detection, RFC 6819 §5.2.2.3).
CREATE TABLE IF NOT EXISTS device_sign_in_refresh_used (
  refresh_hash TEXT PRIMARY KEY,
  grant_id     TEXT NOT NULL REFERENCES device_sign_in_grant(id) ON DELETE CASCADE,
  used_at      INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS device_sign_in_refresh_used_grant ON device_sign_in_refresh_used(grant_id);

-- The workspaces a device was limited to on the confirmation, given to every
-- access token the grant mints. No rows means every workspace.
CREATE TABLE IF NOT EXISTS device_sign_in_grant_workspaces (
  grant_id     TEXT NOT NULL REFERENCES device_sign_in_grant(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL,
  PRIMARY KEY (grant_id, workspace_id)
);

-- The ending counter of an account (design D5): signing out everywhere, a
-- password change or reset and deactivation each add one. An approval that no
-- device has collected yet lives in memory, out of reach of those
-- transactions; it keeps the counter it was given and a grant is created only
-- while the counter still has that value, so an ending stops it too. A counter,
-- not a time, so a clock that steps back cannot open a gap.
CREATE TABLE IF NOT EXISTS device_sign_in_ended (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  n       INTEGER NOT NULL
);
