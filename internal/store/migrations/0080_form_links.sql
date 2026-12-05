-- Request forms (OpenSpec change `desk-forms`, design D1, D4, D6): the public link of
-- a desk's form. Only a hash of the secret is stored. form_id and project_id
-- name op-log entities, so they have no foreign key. A link is active while
-- revoked_at is null; at most one active link per form, and creating a new one
-- revokes the old.
--
-- Server-side account data like public_links: never synced, never written to the
-- op log, not in the user export. Idempotent, so the migration is safe to re-run.
CREATE TABLE IF NOT EXISTS form_links (
  id           TEXT PRIMARY KEY,
  token_hash   TEXT NOT NULL UNIQUE,
  form_id      TEXT NOT NULL,
  project_id   TEXT NOT NULL,
  created_by   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   INTEGER NOT NULL,
  revoked_at   INTEGER,
  last_used_at INTEGER
);
CREATE INDEX IF NOT EXISTS form_links_form ON form_links(form_id);

-- A desk request's page (desk-forms D6): published by the server when a form
-- creates the request. It does not count toward the publisher's limit of active
-- task pages, since a desk takes many requests.
CREATE TABLE IF NOT EXISTS request_pages (
  page_id TEXT PRIMARY KEY REFERENCES task_pages(id) ON DELETE CASCADE
);
