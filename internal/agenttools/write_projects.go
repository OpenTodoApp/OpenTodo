package agenttools

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// Project, label and comment write tools (see write.go).

// ---- create_project / create_label ----

func (r *Registry) planCreateProject(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "name", "color", "icon", "parent_id", "workspace_id", "flow_mode", "client_request_id", "id"); err != nil {
		return Plan{}, err
	}
	name, _, err := a.contentText(c, "name", true, 200)
	if err != nil {
		return Plan{}, err
	}
	color, err := a.color("#64748b")
	if err != nil {
		return Plan{}, err
	}
	seed, err := a.requestID(c)
	if err != nil {
		return Plan{}, err
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	now := stamp()
	id, err := a.chosenID("")
	if err != nil {
		return Plan{}, err
	}
	chosen := map[string]bool{id: id != ""}
	if id == "" {
		id = entityID(seed, 0)
	}
	patch := map[string]json.RawMessage{"name": raw(strings.TrimSpace(name)), "color": color, "position": raw(now),
		"archived": raw(false), "parent_id": nullRaw, "created_at": raw(now), "deleted_at": nullRaw}
	if v, has, err := a.icon(""); err != nil {
		return Plan{}, err
	} else if has {
		patch["icon"] = v
	}
	if v, has, err := a.flowMode("", "project"); err != nil {
		return Plan{}, err
	} else if has {
		patch["flow_mode"] = v
	}
	if parent, err := a.str("parent_id"); err != nil {
		return Plan{}, err
	} else if parent != "" {
		if _, ok := snap.projects[parent]; !ok {
			return Plan{}, notFound("project", []string{parent})
		}
		patch["parent_id"] = raw(parent)
	}
	if v, has, err := snap.workspaceValue(a); err != nil {
		return Plan{}, err
	} else if has {
		patch["workspace_id"] = v
	}
	if err := checkPatch("", "project", id, patch); err != nil {
		return Plan{}, err
	}
	cs := ChangeSet{{Entity: "project", EntityID: id, Create: true, Patch: patch, opSeed: seed}}
	if err := r.claimIDs(ctx, c, cs, chosen); err != nil {
		return Plan{}, err
	}
	return Plan{Result: result("create_project", []map[string]any{{"id": id, "status": "created"}}, 1), Changes: cs, Count: 1}, nil
}

func (r *Registry) planCreateLabel(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "name", "color", "icon", "workspace_id", "client_request_id", "id"); err != nil {
		return Plan{}, err
	}
	icon, hasIcon, err := a.icon("")
	if err != nil {
		return Plan{}, err
	}
	name, _, err := a.contentText(c, "name", true, 100)
	if err != nil {
		return Plan{}, err
	}
	name = strings.TrimSpace(name)
	color, err := a.color("#64748b")
	if err != nil {
		return Plan{}, err
	}
	seed, err := a.requestID(c)
	if err != nil {
		return Plan{}, err
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	id, err := a.chosenID("")
	if err != nil {
		return Plan{}, err
	}
	chosen := map[string]bool{id: id != ""}
	if id == "" {
		id = entityID(seed, 0)
	}
	// The label's workspace (issue 1222): workspace_id by id or name, the
	// default workspace without it. A label of the same name counts only in
	// that workspace.
	wsValue, hasWS, err := snap.workspaceValue(a)
	if err != nil {
		return Plan{}, err
	}
	ws := snap.defaultWorkspace()
	if hasWS {
		ws = snap.valueWorkspace(wsValue)
	}
	for _, l := range snap.labelList {
		lid := str(l, "id")
		if lid == id || (strings.EqualFold(plainOrEmpty(l, "name"), name) && snap.labelWorkspace(l) == ws) {
			return Plan{Result: result("create_label", []map[string]any{{"id": lid, "status": "exists"}}, 0)}, nil
		}
	}
	now := stamp()
	patch := map[string]json.RawMessage{"name": raw(name), "color": color, "position": raw(now), "created_at": raw(now), "deleted_at": nullRaw}
	if hasWS {
		patch["workspace_id"] = wsValue
	}
	if hasIcon {
		patch["icon"] = icon
	}
	if err := checkPatch("", "label", id, patch); err != nil {
		return Plan{}, err
	}
	cs := ChangeSet{{Entity: "label", EntityID: id, Create: true, Patch: patch, opSeed: seed}}
	if err := r.claimIDs(ctx, c, cs, chosen); err != nil {
		return Plan{}, err
	}
	return Plan{Result: result("create_label", []map[string]any{{"id": id, "status": "created"}}, 1), Changes: cs, Count: 1}, nil
}

// ---- add_comment ----

func (r *Registry) planAddComment(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "task_id", "body", "parent_id", "id"); err != nil {
		return Plan{}, err
	}
	taskID, err := a.str("task_id")
	if err != nil || taskID == "" {
		return Plan{}, argErr("task_id: the task id is required")
	}
	body, _, err := a.contentText(c, "body", true, 10000)
	if err != nil {
		return Plan{}, err
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	if snap.task(taskID) == nil {
		return Plan{}, notFound("task", []string{taskID})
	}
	parent := nullRaw
	if pid, err := a.str("parent_id"); err != nil {
		return Plan{}, err
	} else if pid != "" {
		pc, err := r.get(ctx, c.UserID, "comment", pid)
		if err != nil {
			return Plan{}, err
		}
		if pc == nil || pc.Deleted() || pc.String("task_id") != taskID {
			return Plan{}, argErr("parent_id: must be a comment on the same task")
		}
		parent = raw(pid)
	}
	// An id chosen by the caller lets ot mcp --decrypt bind the body's
	// ciphertext to this comment (mcp-projects D4).
	id, err := a.chosenID("")
	if err != nil {
		return Plan{}, err
	}
	chosen := map[string]bool{id: id != ""}
	if id == "" {
		id = ids.New()
	}
	now := stamp()
	// mentions stays empty: assistant comments never notify (design D9.3).
	patch := map[string]json.RawMessage{
		"task_id": raw(taskID), "author_id": raw(c.UserID), "body": raw(body), "parent_id": parent,
		"mentions": raw([]string{}), "created_at": raw(now), "edited_at": nullRaw, "deleted_at": nullRaw,
	}
	if err := checkPatch("", "comment", id, patch); err != nil {
		return Plan{}, err
	}
	cs := ChangeSet{{Entity: "comment", EntityID: id, Create: true, Patch: patch}}
	if err := r.claimIDs(ctx, c, cs, chosen); err != nil {
		return Plan{}, err
	}
	return Plan{Result: result("add_comment", []map[string]any{{"id": id, "status": "created", "task_id": taskID}}, 1), Changes: cs, Count: 1}, nil
}
