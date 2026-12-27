-- people (design D8): "Let AI apps see my people", off by default. Beside
-- allow_writes: account state, never synced, exported or changed by an assistant.
ALTER TABLE user_agent_access ADD COLUMN allow_people INTEGER NOT NULL DEFAULT 0;
