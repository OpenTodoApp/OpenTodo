package sync

// The workspace partition rules (OpenSpec change workspaces, design D2, D4 and
// D15), shared with web/src/lib/workspaces.ts through
// testdata/workspaces_fixture.json: where an entity belongs is decided on read,
// never written, so the server (CalDAV, MCP, the CLI, the export) and every
// device agree without an extra op.

// PartitionProject is what the partition needs of a project.
type PartitionProject struct {
	WorkspaceID string
	ParentID    string
}

// PartitionTask is what the partition needs of a task.
type PartitionTask struct {
	WorkspaceID string
	ProjectID   string
	ParentID    string
}

// Partition places entities in one account's workspaces.
type Partition struct {
	// Default is the account's default workspace id.
	Default string
	// Known holds the ids of the workspaces the account belongs to.
	Known    map[string]bool
	Projects map[string]PartitionProject
	Tasks    map[string]PartitionTask
	// Notes places the comments on a note's passages (agent-note-comments):
	// a note follows its project, else its own workspace. Filled by the
	// server's reach only; nil elsewhere.
	Notes map[string]PartitionNote
}

// PartitionNote is what the partition needs of a standalone note.
type PartitionNote struct {
	WorkspaceID string
	ProjectID   string
}

// Note returns the workspace of a standalone note, "" for a note the
// partition does not hold, so what is on it is in no reach.
func (p *Partition) Note(id string) string {
	n, ok := p.Notes[id]
	if !ok {
		return ""
	}
	if n.ProjectID != "" {
		return p.Project(n.ProjectID)
	}
	return p.known(n.WorkspaceID)
}

// maxDepth bounds parent chains so a cycle cannot loop.
const maxDepth = 64

// known maps an empty, unknown or foreign workspace id onto the default: a
// project shared from another account's workspace the user is not in, or a
// workspace this device has not received, reads as the default workspace.
func (p *Partition) known(id string) string {
	if id != "" && p.Known[id] {
		return id
	}
	return p.Default
}

// Project returns the workspace of a project: its root ancestor's own value
// (sub-projects follow their parent; a missing parent ends the chain).
func (p *Partition) Project(id string) string {
	cur, ok := p.Projects[id]
	if !ok {
		return p.Default
	}
	for i := 0; i < maxDepth && cur.ParentID != ""; i++ {
		parent, ok := p.Projects[cur.ParentID]
		if !ok {
			break
		}
		cur = parent
	}
	return p.known(cur.WorkspaceID)
}

// Task returns the workspace of a task: its project's when the project is
// known, else its parent task's, else its own value.
func (p *Partition) Task(id string) string {
	cur, ok := p.Tasks[id]
	if !ok {
		return p.Default
	}
	for range maxDepth {
		if _, ok := p.Projects[cur.ProjectID]; cur.ProjectID != "" && ok {
			return p.Project(cur.ProjectID)
		}
		parent, ok := p.Tasks[cur.ParentID]
		if cur.ParentID == "" || !ok {
			break
		}
		cur = parent
	}
	return p.known(cur.WorkspaceID)
}

// Own returns the workspace of a label or a view: its own value.
func (p *Partition) Own(workspaceID string) string { return p.known(workspaceID) }

// NewPartition places the supplied projects and tasks in the caller's workspaces.
func NewPartition(ws []Workspace, projects, tasks []Entity) *Partition {
	p := &Partition{Known: map[string]bool{}, Projects: map[string]PartitionProject{}, Tasks: map[string]PartitionTask{}}
	for _, w := range ws {
		p.Known[w.ID] = true
		if w.Default {
			p.Default = w.ID
		}
	}
	for _, e := range projects {
		p.Projects[e.String("id")] = PartitionProject{WorkspaceID: e.String("workspace_id"), ParentID: e.String("parent_id")}
	}
	for _, e := range tasks {
		p.Tasks[e.String("id")] = PartitionTask{WorkspaceID: e.String("workspace_id"), ProjectID: e.String("project_id"), ParentID: e.String("parent_id")}
	}
	return p
}
