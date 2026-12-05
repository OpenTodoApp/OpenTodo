-- Request forms (OpenSpec change `desk-forms`, design D5, D8).
--
-- form_pending: a submission of a form with email confirmation, kept until its
-- requester opens the link mailed to them, at most 24 hours. Only a hash of the
-- confirmation secret is stored. payload is the validated submission (the
-- requester, the task fields, the language and the files already stored under
-- <data>/attachments); bytes is the size of those files, counted against the
-- link creator's attachment quota while the row waits. claimed_at marks a
-- confirmation being turned into a request, so a link opened twice at once
-- creates one request. form_id and link_id name an op-log entity and a
-- form_links row, so they have no foreign key.
--
-- request_page_mail: what the request emails need about a request's page (D8):
-- its secret, to carry the page link in the reply and resolved messages, and
-- the requester's language. Deleted with the page's revocation.
--
-- Server-side data like form_links: never synced, never written to the op
-- log, not in the user export. Idempotent, so the migration is safe to re-run.
CREATE TABLE IF NOT EXISTS form_pending (
  id          TEXT PRIMARY KEY,
  token_hash  TEXT NOT NULL UNIQUE,
  link_id     TEXT NOT NULL,
  form_id     TEXT NOT NULL,
  created_by  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payload     TEXT NOT NULL,
  bytes       INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  claimed_at  INTEGER
);
CREATE INDEX IF NOT EXISTS form_pending_expires ON form_pending(expires_at);
CREATE INDEX IF NOT EXISTS form_pending_creator ON form_pending(created_by);

CREATE TABLE IF NOT EXISTS request_page_mail (
  page_id TEXT PRIMARY KEY REFERENCES task_pages(id) ON DELETE CASCADE,
  secret  TEXT NOT NULL,
  lang    TEXT NOT NULL DEFAULT 'en'
);
