package httpapi

import (
	"context"
	"net/http"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/flow"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/urgency"
)

// Only narrow the reach after checking the requested workspace against the
// caller's own visible list. This includes Inbox and inherited placement.
func (s *Server) taskWorkspace(w http.ResponseWriter, r *http.Request) (*http.Request, bool) {
	ids := r.URL.Query()["workspace_id"]
	if len(ids) != 1 || strings.TrimSpace(ids[0]) == "" {
		writeError(w, http.StatusBadRequest, "invalid_input", "give one workspace_id")
		return nil, false
	}
	visible, err := s.sync.Workspaces(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return nil, false
	}
	if !slices.ContainsFunc(visible, func(ws opsync.Workspace) bool { return ws.ID == ids[0] }) {
		writeError(w, http.StatusNotFound, "not_found", "workspace not found")
		return nil, false
	}
	return r.WithContext(opsync.WithReach(r.Context(), ids)), true
}

type taskState struct {
	WorkspaceID       string `json:"workspace_id"`
	Available         bool   `json:"available"`
	Blocked           bool   `json:"blocked"`
	WaitingInSequence bool   `json:"waiting_in_sequence"`
	Blocks            int    `json:"blocks"`
}

// Compute over all visible dependencies and siblings. Only return state
// for rows that passed the list's project and completion filters.
func (s *Server) addTaskState(ctx context.Context, result map[string]any, rows []opsync.Entity, filtered bool) error {
	uid := userFrom(ctx).ID
	all := rows
	var err error
	if filtered {
		all, err = s.sync.List(ctx, uid, "task", true)
		if err != nil {
			return err
		}
	}
	projects, err := s.sync.List(ctx, uid, "project", true)
	if err != nil {
		return err
	}
	sections, err := s.sync.List(ctx, uid, "section", false)
	if err != nil {
		return err
	}
	workspaces, err := s.sync.Workspaces(ctx, uid)
	if err != nil {
		return err
	}
	today, err := s.userToday(ctx, uid)
	if err != nil {
		return err
	}
	part := opsync.NewPartition(workspaces, projects, all)
	in := flow.Input{Today: today}
	for _, p := range projects {
		if !p.Deleted() {
			in.Projects = append(in.Projects, flow.ProjectOf(p))
		}
	}
	for _, section := range sections {
		in.Sections = append(in.Sections, flow.SectionOf(section))
	}
	deps := make([]urgency.Task, 0, len(all))
	for _, t := range all {
		item := flow.TaskOf(t)
		in.Tasks = append(in.Tasks, item)
		deps = append(deps, urgency.Task{ID: item.ID, Completed: item.Completed, Deleted: item.Deleted, BlockedBy: item.BlockedBy})
	}
	states, graph := flow.Compute(in), urgency.NewGraph(deps)
	byID := make(map[string]taskState, len(rows))
	for _, row := range rows {
		byID[row.String("id")] = taskState{}
	}
	for _, task := range deps {
		id := task.ID
		if _, ok := byID[id]; !ok {
			continue
		}
		byID[id] = taskState{
			WorkspaceID:       part.Task(id),
			Available:         states.Available(id),
			Blocked:           graph.Blocked(task),
			WaitingInSequence: states.Waits(id),
			Blocks:            graph.Blocks(id),
		}
	}
	result["task_state"] = byID
	return nil
}
