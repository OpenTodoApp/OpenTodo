-- Agent access to all projects of a workspace (OpenSpec change
-- agent-project-access). Server access state like membership: never an op,
-- never synced, not in the export.
--
-- agent_workspace_access: the owner's switch "Access all projects in this
-- workspace", per agent account and workspace (a row means it is on).
CREATE TABLE IF NOT EXISTS agent_workspace_access (
  agent_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL,
  updated_at   INTEGER NOT NULL,
  PRIMARY KEY (agent_id, workspace_id)
);
-- agent_project_leave_outs: a project the agent stays out of although the
-- switch is on, set by its owner or by an owner or admin of the project.
CREATE TABLE IF NOT EXISTS agent_project_leave_outs (
  agent_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  set_by     TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (agent_id, project_id)
);
-- agent_project_grants: the projects the switch reaches now, kept by the
-- server. project_members is recomputed from them like from group grants,
-- with via = 'workspace-access', so switching off removes only these.
CREATE TABLE IF NOT EXISTS agent_project_grants (
  project_id TEXT NOT NULL,
  agent_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, agent_id)
);
CREATE INDEX IF NOT EXISTS agent_project_grants_agent ON agent_project_grants(agent_id);
