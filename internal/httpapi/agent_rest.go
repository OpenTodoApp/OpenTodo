package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"net/http"
	"strconv"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/auth"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Agent content routes (OpenSpec change `agent-ready-cli`, design D8).
//
// An `agent` token may write through REST on a fixed list of routes only, and
// there its request never reaches the regular handler: requireAuth hands it to
// handleAgentWrite, which translates the body into calls of the agent tool
// registry (internal/agenttools) and runs them as one write call. So the two
// switches, the shared per-token limits, validation, the E2EE refusal, mention
// suppression, `agent.write` audit and attribution (device agent:<token-id>)
// are exactly those of the MCP write tools. Every other write route, and every
// field without a matching tool, is refused with 403 insufficient_scope (fail
// closed: agentRoute decides by the matched mux pattern, so a new route is
// refused until it is added here on purpose).

const (
	agentCreateTask    = "create_task"
	agentCreateProject = "create_project"
	agentCreateLabel   = "create_label"
	agentPatchTask     = "patch_task"
	agentPatchProject  = "patch_project"
	agentDeleteTask    = "delete_task"
	agentCreateComment = "create_comment"
	// OpenSpec change agent-tools-complete (design D1, D7).
	agentCreateSection  = "create_section"
	agentPatchSection   = "patch_section"
	agentPatchLabel     = "patch_label"
	agentCreateReminder = "create_reminder"
	agentPatchReminder  = "patch_reminder"
	agentDeleteReminder = "delete_reminder"
	agentStartTime      = "start_time"
	agentStopTime       = "stop_time"
	agentPatchTime      = "patch_time"
	// OpenSpec change habits-assistant (design D3).
	agentLogHabit = "log_habit"
	// Project member management.
	agentAddProjectMember    = "add_project_members"
	agentUpdateProjectMember = "update_project_members"
	agentRemoveProjectMember = "remove_project_members"
)

// agentRoute names the agent content route a request matched, or "".
func agentRoute(r *http.Request) string {
	switch r.Pattern {
	case "POST /api/v1/{collection}":
		switch r.PathValue("collection") {
		case "tasks":
			return agentCreateTask
		case "projects":
			return agentCreateProject
		case "labels":
			return agentCreateLabel
		case "sections":
			return agentCreateSection
		case "reminders":
			return agentCreateReminder
		}
	case "PATCH /api/v1/{collection}/{id}":
		switch r.PathValue("collection") {
		case "tasks":
			return agentPatchTask
		case "projects":
			return agentPatchProject
		case "sections":
			return agentPatchSection
		case "labels":
			return agentPatchLabel
		case "reminders":
			return agentPatchReminder
		}
	case "DELETE /api/v1/{collection}/{id}":
		switch r.PathValue("collection") {
		case "tasks":
			return agentDeleteTask
		case "reminders":
			return agentDeleteReminder
		}
	case "POST /api/v1/tasks/{id}/comments":
		return agentCreateComment
	case "POST /api/v1/time-entries":
		return agentStartTime
	case "POST /api/v1/time-entries/stop":
		return agentStopTime
	case "PATCH /api/v1/time-entries/{id}":
		return agentPatchTime
	case "POST /api/v1/habits/{id}/log":
		return agentLogHabit
	case "POST /api/v1/projects/{id}/members":
		return agentAddProjectMember
	case "PATCH /api/v1/projects/{id}/members/{userId}":
		return agentUpdateProjectMember
	case "DELETE /api/v1/projects/{id}/members/{userId}":
		return agentRemoveProjectMember
	}
	return ""
}

// agentMemberRoute reports whether route is one of the project member routes
// translated to a member tool call.
func agentMemberRoute(route string) bool {
	switch route {
	case agentAddProjectMember, agentUpdateProjectMember, agentRemoveProjectMember:
		return true
	}
	return false
}

// agentKeyedRoutes are the create routes that honour an Idempotency-Key, with
// the entity each creates.
var agentKeyedRoutes = map[string]string{agentCreateTask: "task", agentCreateProject: "project", agentCreateLabel: "label",
	agentCreateSection: "section", agentCreateReminder: "reminder", agentStartTime: "time_entry"}

// agentMaxBody caps an agent write body like an MCP request.
const agentMaxBody = 1 << 20

func (s *Server) handleAgentWrite(w http.ResponseWriter, r *http.Request, u *auth.User, tok auth.TokenInfo) {
	route := agentRoute(r)
	ctx := r.Context()
	caller, err := s.agentCaller(ctx, u, tok)
	if err != nil {
		s.internal(w, err)
		return
	}
	if caller.IsAgentAccount && route != agentCreateTask && route != agentPatchTask && route != agentDeleteTask && route != agentCreateComment {
		writeError(w, http.StatusForbidden, "forbidden", "agent accounts can only write tasks and comments")
		return
	}
	body := map[string]json.RawMessage{}
	// Stopping takes no body (the regular route reads none either).
	if r.Method != http.MethodDelete && route != agentStopTime {
		if err := readJSONLimit(r, &body, agentMaxBody); err != nil {
			badBody(w, err)
			return
		}
		if body == nil {
			body = map[string]json.RawMessage{}
		}
		delete(body, "id")
		if route == agentCreateProject || route == agentPatchProject {
			stripAnnotations("project", body)
		}
	}
	key, keyed := "", false
	if _, ok := agentKeyedRoutes[route]; ok {
		var handled bool
		if key, keyed, handled = idempotencyKey(w, r); handled {
			return
		}
	}
	// The same answer as a full token's write (task-energy D7).
	if (route == agentCreateTask || route == agentPatchTask) && !taskBodyOK(w, body) {
		return
	}
	id := r.PathValue("id")
	var calls []agenttools.ToolCall
	var refusal string
	switch route {
	case agentCreateTask:
		calls, refusal = agentCreateTaskCalls(body)
	case agentCreateProject:
		calls, refusal = agentSimpleCall("create_project", "project", body, map[string]bool{"name": true, "color": true, "parent_id": true}, map[string]string{"archived": "false"}, nil)
	case agentCreateLabel:
		calls, refusal = agentSimpleCall("create_label", "label", body, map[string]bool{"name": true, "color": true, "workspace_id": true}, nil, nil)
	case agentCreateComment:
		// mentions are accepted and dropped: assistant comments notify nobody.
		delete(body, "mentions")
		calls, refusal = agentSimpleCall("add_comment", "comment", body, map[string]bool{"body": true, "parent_id": true}, nil, map[string]any{"task_id": id})
	case agentPatchProject:
		var invalid string
		calls, refusal, invalid = agentPatchProjectCalls(id, body)
		if invalid != "" {
			writeError(w, http.StatusBadRequest, "invalid_input", invalid)
			return
		}
	case agentCreateSection, agentPatchSection, agentPatchLabel, agentCreateReminder, agentPatchReminder, agentDeleteReminder,
		agentStartTime, agentStopTime, agentPatchTime:
		var invalid string
		calls, refusal, invalid = agentMoreCalls(route, id, body)
		if invalid != "" {
			writeError(w, http.StatusBadRequest, "invalid_input", invalid)
			return
		}
	case agentDeleteTask:
		calls = []agenttools.ToolCall{{Name: "trash_tasks", Args: mustJSON(map[string]any{"ids": []string{id}})}}
	case agentLogHabit:
		calls = agentLogHabitCalls(id, body)
	case agentAddProjectMember:
		calls, refusal = agentAddProjectMemberCalls(id, body)
	case agentUpdateProjectMember:
		calls, refusal = agentUpdateProjectMemberCalls(id, r.PathValue("userId"), body)
	case agentRemoveProjectMember:
		var invalid string
		calls, invalid = agentRemoveProjectMemberCalls(id, r.PathValue("userId"), r)
		if invalid != "" {
			writeError(w, http.StatusBadRequest, "invalid_input", invalid)
			return
		}
	case agentPatchTask:
		var existing opsync.Entity
		if existing, err = s.sync.Get(ctx, u.ID, "task", id); err != nil {
			s.internal(w, err)
			return
		}
		calls, refusal = agentPatchTaskCalls(id, body, existing)
	}
	if refusal != "" {
		writeError(w, http.StatusForbidden, "insufficient_scope", refusal)
		return
	}
	if len(calls) == 0 {
		writeError(w, http.StatusBadRequest, "bad_request", "no fields to update")
		return
	}
	if keyed {
		// Each create route maps to exactly one create tool call.
		var args map[string]any
		_ = json.Unmarshal(calls[0].Args, &args)
		collection := r.PathValue("collection")
		if route == agentStartTime {
			collection = "time-entries"
		}
		args["client_request_id"] = s.agentRequestID(collection, key)
		calls[0].Args = mustJSON(args)
		// A time entry's tool answers a replay itself (status "exists").
		if caller.CanWrite() && route != agentStartTime {
			if done := s.agentReplay(w, r, caller, route, calls); done {
				return
			}
		}
	}
	if agentMemberRoute(route) {
		// Member tools apply server state directly (not a ChangeSet), so each
		// runs through Call rather than CallAll; the same gate, limits and audit
		// apply.
		res, err := s.agentTools.Call(ctx, caller, calls[0].Name, calls[0].Args)
		if err != nil {
			s.writeAgentError(w, err)
			return
		}
		s.writeAgentMemberResult(w, r, route, res)
		return
	}
	results, err := s.agentTools.CallAll(ctx, caller, calls)
	if err != nil {
		s.writeAgentError(w, err)
		return
	}
	if route == agentLogHabit {
		s.writeHabit(w, r, http.StatusOK)
		return
	}
	s.writeAgentResult(w, r, route, id, results)
}

// agentReplay answers a keyed create that was already applied (200, replayed)
// or reused for other content (409). It reports false for a fresh create.
func (s *Server) agentReplay(w http.ResponseWriter, r *http.Request, c agenttools.Caller, route string, calls []agenttools.ToolCall) bool {
	ctx := r.Context()
	entity := agentKeyedRoutes[route]
	var args map[string]json.RawMessage
	_ = json.Unmarshal(calls[0].Args, &args)
	var crid string
	_ = json.Unmarshal(args["client_request_id"], &crid)
	target := agenttools.KeyedChange(c, crid, entity, 0)
	plans, err := s.agentTools.PlanAll(ctx, c, calls)
	if err != nil {
		// Planning errors are reported by the real call (and audited there).
		return false
	}
	planned := map[string]json.RawMessage{}
	for _, ch := range plans[0].Changes {
		if ch.Create && ch.EntityID == target.EntityID {
			planned = ch.Patch
		}
	}
	if len(planned) == 0 {
		// The planner found an existing label with that name. It is a replay
		// when this key created it, a conflict when this key created another.
		resID := firstResultID(plans[0].Result)
		stored, err := s.storedOpValues(ctx, c.UserID, []string{target.OpID("name")})
		if err != nil {
			s.internal(w, err)
			return true
		}
		if len(stored) == 0 {
			// Not created by this key: an ordinary existing label.
			return false
		}
		var want, had string
		_ = json.Unmarshal(args["name"], &want)
		_ = json.Unmarshal(stored[target.OpID("name")], &had)
		if resID == target.EntityID && strings.EqualFold(strings.TrimSpace(want), had) {
			s.writeReplay(w, r, entity, resID)
			return true
		}
		writeIdempotencyConflict(w, "")
		return true
	}
	state, err := s.replayState(ctx, c.UserID, entity, target.EntityID, planned, target.OpID)
	if err != nil {
		s.internal(w, err)
		return true
	}
	switch state {
	case replayMatch:
		s.writeReplay(w, r, entity, target.EntityID)
		return true
	case replayConflict:
		writeIdempotencyConflict(w, "")
		return true
	}
	return false
}

func (s *Server) writeAgentResult(w http.ResponseWriter, r *http.Request, route, id string, results []map[string]any) {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	switch route {
	case agentDeleteTask, agentDeleteReminder:
		w.WriteHeader(http.StatusNoContent)
		return
	case agentPatchTask, agentPatchProject, agentPatchSection, agentPatchLabel, agentPatchReminder:
		entity := map[string]string{agentPatchTask: "task", agentPatchProject: "project", agentPatchSection: "section", agentPatchLabel: "label", agentPatchReminder: "reminder"}[route]
		s.writeAgentEntity(w, r, uid, entity, id, http.StatusOK)
		return
	}
	newID := firstResultID(results[0])
	status := http.StatusCreated
	if firstResultStatus(results[0]) == "exists" {
		// create_label returns an existing label of the same name; a time entry
		// tool answers a replayed Idempotency-Key.
		status = http.StatusOK
		if route == agentStartTime {
			w.Header().Set(ReplayedHeader, "true")
		}
	}
	switch route {
	case agentStartTime, agentStopTime, agentPatchTime:
		if route == agentStopTime {
			status = http.StatusOK
		}
		if route == agentPatchTime {
			newID, status = id, http.StatusOK
		}
		s.writeTimeEntry(w, r, newID, nil, status)
		return
	}
	entity := map[string]string{agentCreateTask: "task", agentCreateProject: "project", agentCreateLabel: "label", agentCreateComment: "comment",
		agentCreateSection: "section", agentCreateReminder: "reminder"}[route]
	s.writeAgentEntity(w, r, uid, entity, newID, status)
}

func agentAddProjectMemberCalls(id string, body map[string]json.RawMessage) ([]agenttools.ToolCall, string) {
	item := map[string]any{}
	for k, v := range body {
		switch k {
		case "email", "userId", "role", "subprojects":
		default:
			return nil, refusedField("project member", k)
		}
		if string(v) == "null" {
			continue
		}
		switch k {
		case "email":
			item["email"] = v
		case "userId":
			item["user_id"] = v
		case "role":
			item["role"] = v
		case "subprojects":
			item["subprojects"] = v
		}
	}
	if _, ok := item["user_id"]; ok {
		delete(item, "email") // REST prefers userId when both are sent
	}
	args := map[string]any{"project_id": id, "members": []any{item}}
	if v, ok := item["subprojects"]; ok {
		args["subprojects"] = v
		delete(item, "subprojects")
	}
	return []agenttools.ToolCall{{Name: agentAddProjectMember, Args: mustJSON(args)}}, ""
}

func agentUpdateProjectMemberCalls(id, userID string, body map[string]json.RawMessage) ([]agenttools.ToolCall, string) {
	item := map[string]any{"user_id": userID}
	for k, v := range body {
		if k != "role" {
			return nil, refusedField("project member", k)
		}
		if string(v) != "null" {
			item["role"] = v
		}
	}
	return []agenttools.ToolCall{{Name: agentUpdateProjectMember, Args: mustJSON(map[string]any{"project_id": id, "members": []any{item}})}}, ""
}

func agentRemoveProjectMemberCalls(id, userID string, r *http.Request) ([]agenttools.ToolCall, string) {
	args := map[string]any{"project_id": id, "user_ids": []string{userID}}
	if v := r.URL.Query().Get("subprojects"); v != "" {
		on, err := strconv.ParseBool(v)
		if err != nil {
			return nil, "subprojects must be true or false"
		}
		args["subprojects"] = on
	}
	return []agenttools.ToolCall{{Name: agentRemoveProjectMember, Args: mustJSON(args)}}, ""
}

// writeAgentMemberResult answers an agent REST member route like the matching
// REST route: the fresh membership view (201 add, 200 role change), or 204 for
// a removal without sub-projects (200 {subprojects} with them).
func (s *Server) writeAgentMemberResult(w http.ResponseWriter, r *http.Request, route string, res map[string]any) {
	outcomes, _ := res["results"].([]agenttools.MemberOutcome)
	if len(outcomes) != 1 || !outcomes[0].OK {
		writeError(w, http.StatusInternalServerError, "internal", "member change returned no result")
		return
	}
	o := outcomes[0]
	ctx := r.Context()
	actor := userFrom(ctx).ID
	projectID := r.PathValue("id")
	if route == agentRemoveProjectMember {
		if o.Subprojects != nil {
			writeJSON(w, http.StatusOK, subprojectsAnswer{o.Subprojects})
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	m, err := s.sync.ProjectMembers(ctx, actor, projectID)
	if err != nil {
		s.memberError(w, err)
		return
	}
	v, err := s.projectMembersView(ctx, m)
	if err != nil {
		s.internal(w, err)
		return
	}
	v.Subprojects = o.Subprojects
	status := http.StatusOK
	if route == agentAddProjectMember {
		status = http.StatusCreated
	}
	writeJSON(w, status, v)
}

func (s *Server) writeAgentEntity(w http.ResponseWriter, r *http.Request, uid, entity, id string, status int) {
	e, err := s.sync.Get(r.Context(), uid, entity, id)
	if err != nil {
		s.internal(w, err)
		return
	}
	if e == nil {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	if err := s.annotateProjects(r.Context(), entity, e); err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, status, e)
}

func firstResultID(res map[string]any) string {
	if items, ok := res["results"].([]map[string]any); ok && len(items) > 0 {
		id, _ := items[0]["id"].(string)
		return id
	}
	return ""
}

func firstResultStatus(res map[string]any) string {
	if items, ok := res["results"].([]map[string]any); ok && len(items) > 0 {
		st, _ := items[0]["status"].(string)
		return st
	}
	return ""
}

// agentSimpleCall maps a body onto one tool's arguments: allowed fields pass
// through (null dropped), tolerated fields must hold their default, anything
// else is refused. fixed arguments come from the path.
func agentSimpleCall(tool, entity string, body map[string]json.RawMessage, allowed map[string]bool, tolerated map[string]string, fixed map[string]any) ([]agenttools.ToolCall, string) {
	args := map[string]any{}
	maps.Copy(args, fixed)
	for k, v := range body {
		switch {
		case allowed[k]:
			if string(v) != "null" {
				args[k] = v
			}
		case tolerated[k] != "" && opsync.SameJSON(v, json.RawMessage(tolerated[k])):
		default:
			return nil, refusedField(entity, k)
		}
	}
	return []agenttools.ToolCall{{Name: tool, Args: mustJSON(args)}}, ""
}

func refusedField(entity, field string) string {
	return fmt.Sprintf("%s.%s cannot be set with an agent token (see docs/api.md#agent-tokens)", entity, field)
}

// taskCreateFields are the task fields create_tasks accepts.
var taskCreateFields = map[string]bool{"title": true, "description": true, "project_id": true, "section_id": true, "parent_id": true,
	"priority": true, "due": true, "labels": true, "estimate_minutes": true, "recurrence": true,
	// The task's origin object (OpenSpec change task-origin), validated by the
	// planner exactly as the sync path validates it.
	"origin": true,
	// Planning fields (OpenSpec change agent-planning-fields, design D5).
	"deadline": true, "start": true, "evening": true, "span": true, "day_part": true, "blocked_by": true, "location": true,
	// The task's energy (OpenSpec change task-energy).
	"energy": true,
	// The task's time sector (OpenSpec change time-sectors).
	"sector": true,
	// How the task's subtasks flow (OpenSpec change subtask-flow).
	"flow_mode": true,
	// Billing (OpenSpec change billable-tasks, design D9).
	"billable": true, "billing_text": true,
	// Custom field values keyed by field id (agent-tools-complete D7).
	"fields": true}

func agentCreateTaskCalls(body map[string]json.RawMessage) ([]agenttools.ToolCall, string) {
	item := map[string]json.RawMessage{}
	for k, v := range body {
		switch {
		case taskCreateFields[k]:
			if string(v) != "null" {
				item[k] = v
			}
		case (k == "completed_at" || k == "completed_by" || k == "created_by" || k == "deleted_at" || k == "assignee_id") && string(v) == "null":
			// Defaults of a new task: nothing to set.
		default:
			return nil, refusedField("task", k)
		}
	}
	return []agenttools.ToolCall{{Name: "create_tasks", Args: mustJSON(map[string]any{"items": []any{item}})}}, ""
}

// agentPatchTaskCalls splits a task PATCH into the matching tools: field edits
// (update_tasks), project and section (move_tasks), due (schedule_tasks, which
// replaces the whole due as REST does), completion (complete_tasks or
// reopen_tasks) and the Trash (trash_tasks, own creations only). Other fields
// (assignee_id, parent_id, position, restoring from the Trash) are refused on
// this route; MCP's update_tasks takes the assignee as assignee.
func agentPatchTaskCalls(id string, body map[string]json.RawMessage, existing opsync.Entity) ([]agenttools.ToolCall, string) {
	update := map[string]json.RawMessage{}
	var calls []agenttools.ToolCall
	var move map[string]any
	for k, v := range body {
		switch k {
		case "title", "description", "priority", "labels", "estimate_minutes", "recurrence", "origin",
			"deadline", "start", "evening", "span", "day_part", "blocked_by", "location", "energy", "sector", "flow_mode", "billable", "billing_text", "fields":
			update[k] = v
		case "project_id", "section_id":
			if move == nil {
				move = map[string]any{}
			}
			move[k] = v
		case "due", "completed_at", "deleted_at":
		default:
			return nil, refusedField("task", k)
		}
	}
	if v, ok := body["deleted_at"]; ok && string(v) == "null" {
		return nil, "task.deleted_at: an agent token cannot restore tasks from the Trash"
	}
	if len(update) > 0 {
		update["id"] = mustJSON(id)
		calls = append(calls, agenttools.ToolCall{Name: "update_tasks", Args: mustJSON(map[string]any{"updates": []any{update}})})
	}
	if move != nil {
		cur := func(f string) any {
			if existing == nil {
				return nil
			}
			if v, ok := existing[f]; ok {
				return v
			}
			return nil
		}
		if _, ok := move["project_id"]; !ok {
			move["project_id"] = cur("project_id")
		}
		if _, ok := move["section_id"]; !ok {
			if p, _ := json.Marshal(move["project_id"]); opsync.SameJSON(p, mustJSON(cur("project_id"))) {
				move["section_id"] = cur("section_id")
			}
		}
		move["ids"] = []string{id}
		calls = append(calls, agenttools.ToolCall{Name: "move_tasks", Args: mustJSON(move)})
	}
	if v, ok := body["due"]; ok {
		due := json.RawMessage("null")
		if string(v) != "null" {
			// REST replaces the due: a missing time or zone clears it.
			var d map[string]json.RawMessage
			if json.Unmarshal(v, &d) != nil {
				return []agenttools.ToolCall{{Name: "schedule_tasks", Args: mustJSON(map[string]any{"ids": []string{id}, "due": v})}}, ""
			}
			for _, f := range []string{"time", "tz"} {
				if _, ok := d[f]; !ok {
					d[f] = json.RawMessage("null")
				}
			}
			due = mustJSON(d)
		}
		calls = append(calls, agenttools.ToolCall{Name: "schedule_tasks", Args: mustJSON(map[string]any{"ids": []string{id}, "due": due})})
	}
	if v, ok := body["completed_at"]; ok {
		name := "complete_tasks"
		if string(v) == "null" {
			name = "reopen_tasks"
		}
		calls = append(calls, agenttools.ToolCall{Name: name, Args: mustJSON(map[string]any{"ids": []string{id}})})
	}
	if v, ok := body["deleted_at"]; ok && string(v) != "null" {
		calls = append(calls, agenttools.ToolCall{Name: "trash_tasks", Args: mustJSON(map[string]any{"ids": []string{id}})})
	}
	return calls, ""
}

// writeAgentError maps registry errors onto the REST error envelope; the
// tool error's code is kept so clients see the same reasons as on MCP.
func (s *Server) writeAgentError(w http.ResponseWriter, err error) {
	var ae *agenttools.ArgError
	var te *agenttools.ToolError
	switch {
	case errors.As(err, &ae):
		writeError(w, http.StatusBadRequest, "invalid_input", ae.Msg)
	case errors.As(err, &te):
		status := http.StatusBadRequest
		code := te.Code
		switch te.Code {
		case agenttools.DeniedByOwner, agenttools.DeniedByUser, "forbidden", "not_permitted":
			status = http.StatusForbidden
		case agenttools.DeniedByScope:
			status, code = http.StatusForbidden, "insufficient_scope"
		case "not_found", "user_not_found":
			status = http.StatusNotFound
		case "already_member", "owner_must_transfer", "not_in_workspace", "project_id_conflict":
			status = http.StatusConflict
		case "encryption_enabled", "timer_running", "conflict", opsync.ReasonSeriesDateTaken:
			status = http.StatusConflict
		case "rate_limited", "write_limit":
			status = http.StatusTooManyRequests
			if n, ok := te.Data["retry_after_seconds"].(int); ok {
				w.Header().Set("Retry-After", strconv.Itoa(n))
			}
		}
		writeErrorWith(w, status, code, te.Message, te.Data)
	default:
		s.internal(w, err)
	}
}
