package agenttools

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Project member management tools: batch add, role change and removal over
// registered accounts, beside the read-only list_members. Membership is server
// state, never an op, so the tools call the server's member editor (the REST
// routes' own checks) instead of planning a ChangeSet. Every call still passes
// the write gate, the shared token limits and the agent.write audit.

// MemberRequest names one registered account to add, change or remove: by
// account id, email or exact name. A request from `user_ids` carries the string
// in UserID, which the editor resolves as id, email or name.
type MemberRequest struct {
	UserID string
	Email  string
	Name   string
	Role   string
}

// MemberOutcome is one person's result in a batch.
type MemberOutcome struct {
	OK           bool   `json:"ok"`
	UserID       string `json:"user_id,omitempty"`
	Name         string `json:"name,omitempty"`
	Email        string `json:"email,omitempty"`
	Role         string `json:"role,omitempty"`
	PreviousRole string `json:"previous_role,omitempty"`
	Status       string `json:"status,omitempty"`
	Error        string `json:"error,omitempty"`
	Message      string `json:"message,omitempty"`
	Input        string `json:"input,omitempty"`
	// Subprojects is what a change that included the sub-projects did.
	Subprojects *opsync.Subprojects `json:"subprojects,omitempty"`
}

// MemberEditor performs project membership changes for the member tools. The
// HTTP server installs it; nil makes the tools answer unavailable.
type MemberEditor interface {
	AddMembers(ctx context.Context, c Caller, projectID string, reqs []MemberRequest, subprojects bool) ([]MemberOutcome, error)
	UpdateMembers(ctx context.Context, c Caller, projectID string, reqs []MemberRequest) ([]MemberOutcome, error)
	RemoveMembers(ctx context.Context, c Caller, projectID string, reqs []MemberRequest, subprojects bool) ([]MemberOutcome, error)
}

// SetMemberEditor installs the member tools' editor.
func (r *Registry) SetMemberEditor(e MemberEditor) { r.memberEditor = e }

func memberRoleProp() map[string]any {
	return map[string]any{"type": "string", "enum": []string{opsync.RoleViewer, opsync.RoleEditor, opsync.RoleAdmin},
		"description": "Project role: viewer, editor or admin (ownership moves only by transfer)."}
}

func memberRefProps() map[string]any {
	return map[string]any{
		"user_id": map[string]any{"type": "string", "description": "Account id (also accepts an email or exact name)."},
		"email":   map[string]any{"type": "string", "description": "Email of a registered account."},
		"name":    map[string]any{"type": "string", "description": "Exact name (ignoring case) of a registered account."},
		"role":    memberRoleProp(),
	}
}

func init() {
	register(tool{def: func(Caller) Definition {
		return writeDef("add_project_members", "Add project members",
			fmt.Sprintf("Add up to %d registered accounts to a project in one call, each with a project role (viewer, editor or admin). Name each person by account id, email or exact name: with user_ids, each string is resolved as an id, then email, then name, and the call's role applies to all; with members, each object names one person and may give its own role. Needs the project's owner or admin role; an admin may add viewers and editors only. Returns one result per person with ok and error (a failed person does not stop the others). With subprojects true, the people are also added to the project's sub-projects under the same rules as the app.", PerCall),
			object([]string{"project_id"}, map[string]any{
				"project_id": map[string]any{"type": "string", "description": "Project id (see list_projects)."},
				"role":       memberRoleProp(),
				"user_ids":   memberUsersProp("Account ids, emails or names of registered accounts to add with role."),
				"members": map[string]any{"type": "array", "minItems": 1, "maxItems": PerCall,
					"description": "People to add, each with exactly one of user_id, email or name, and a role (or the top-level role).",
					"items":       object(nil, memberRefProps())},
				"subprojects": map[string]any{"type": "boolean", "description": "Also add them to the project's sub-projects where you may grant the role."},
			}), false, false, nil, false)
	}, plan: (*Registry).planAddProjectMembers})

	register(tool{def: func(Caller) Definition {
		return writeDef("update_project_members", "Change project member roles",
			fmt.Sprintf("Change the project role of up to %d members in one call, each to viewer, editor or admin. Name each person by account id, email or exact name: with user_ids, each string is resolved as an id, then email, then name, and the call's role applies to all; with members, each object names one person and may give its own role. Needs the project's owner or admin role; an admin may change viewers and editors only, the owner cannot be changed (ownership moves only by transfer). Returns one result per person with ok and error (a failed person does not stop the others).", PerCall),
			object([]string{"project_id"}, map[string]any{
				"project_id": map[string]any{"type": "string", "description": "Project id (see list_projects)."},
				"role":       memberRoleProp(),
				"user_ids":   memberUsersProp("Account ids, emails or names of registered accounts whose role changes to role."),
				"members": map[string]any{"type": "array", "minItems": 1, "maxItems": PerCall,
					"description": "People whose role changes, each with exactly one of user_id, email or name, and a role (or the top-level role).",
					"items":       object(nil, memberRefProps())},
			}), true, true, nil, false)
	}, plan: (*Registry).planUpdateProjectMembers})

	register(tool{def: func(Caller) Definition {
		return writeDef("remove_project_members", "Remove project members",
			fmt.Sprintf("Remove up to %d members from a project in one call, by account id, email or exact name (or me to leave). Needs the project's owner or admin role; an admin may remove viewers and editors only; you may always remove yourself unless you are the owner (transfer ownership first). Returns one result per person with ok and error (a failed person does not stop the others). With subprojects true, their direct grants on the project's sub-projects are removed too, under the same rules as the app.", PerCall),
			object([]string{"project_id", "user_ids"}, map[string]any{
				"project_id":  map[string]any{"type": "string", "description": "Project id (see list_projects)."},
				"user_ids":    memberUsersProp("Account ids, emails or names of registered accounts to remove; me removes you."),
				"subprojects": map[string]any{"type": "boolean", "description": "Also remove their direct grants from the project's sub-projects."},
			}), true, true, nil, false)
	}, plan: (*Registry).planRemoveProjectMembers})
}

func memberUsersProp(desc string) map[string]any {
	return map[string]any{"type": "array", "minItems": 1, "maxItems": PerCall, "items": map[string]any{"type": "string"}, "description": desc}
}

func memberStringList(name string, raw json.RawMessage) ([]string, error) {
	var list []string
	if json.Unmarshal(raw, &list) != nil {
		return nil, argErr(name + ": must be an array of strings")
	}
	if len(list) == 0 {
		return nil, argErr(name + ": must not be empty")
	}
	if len(list) > PerCall {
		return nil, argErr(fmt.Sprintf("%s: at most %d people per call (got %d); split the work into several calls", name, PerCall, len(list)))
	}
	out := make([]string, 0, len(list))
	seen := map[string]bool{}
	for i, s := range list {
		s = strings.TrimSpace(s)
		if s == "" || len([]rune(s)) > 320 {
			return nil, argErr(fmt.Sprintf("%s[%d]: must be a non-empty account id, email or name", name, i))
		}
		key := strings.ToLower(s)
		if !seen[key] {
			seen[key] = true
			out = append(out, s)
		}
	}
	return out, nil
}

func validToolMemberRole(role string) bool {
	return role == opsync.RoleViewer || role == opsync.RoleEditor || role == opsync.RoleAdmin
}

// memberRequests reads the batch arguments shared by add and update: `user_ids`
// with the top-level `role`, `members` objects with their own `role` (or the
// top-level one), or both.
func memberRequests(a args, allowSubprojects bool) (projectID string, reqs []MemberRequest, subprojects bool, err error) {
	allowed := []string{"project_id", "role", "user_ids", "members"}
	if allowSubprojects {
		allowed = append(allowed, "subprojects")
	}
	if err := a.only("", allowed...); err != nil {
		return "", nil, false, err
	}
	if projectID, err = a.str("project_id"); err != nil {
		return "", nil, false, err
	}
	if projectID == "" {
		return "", nil, false, argErr("project_id: a project id is required (see list_projects)")
	}
	defaultRole, err := a.str("role")
	if err != nil {
		return "", nil, false, err
	}
	if defaultRole != "" && !validToolMemberRole(defaultRole) {
		return "", nil, false, argErr("role: must be viewer, editor or admin")
	}
	if allowSubprojects {
		if subprojects, err = a.boolean("subprojects"); err != nil {
			return "", nil, false, err
		}
	}
	if a.present("user_ids") {
		ids, err := memberStringList("user_ids", a["user_ids"])
		if err != nil {
			return "", nil, false, err
		}
		role := defaultRole
		if role == "" {
			return "", nil, false, argErr("role: is required with user_ids (viewer, editor or admin)")
		}
		for _, id := range ids {
			reqs = append(reqs, MemberRequest{UserID: id, Role: role})
		}
	}
	if a.present("members") {
		items, err := a.items("members")
		if err != nil {
			return "", nil, false, err
		}
		for i, it := range items {
			if err := it.only(fmt.Sprintf("members[%d].", i), "user_id", "email", "name", "role"); err != nil {
				return "", nil, false, err
			}
			var r MemberRequest
			for field, dst := range map[string]*string{"user_id": &r.UserID, "email": &r.Email, "name": &r.Name} {
				v, err := it.str(field)
				if err != nil {
					return "", nil, false, err
				}
				*dst = v
			}
			given := 0
			for _, v := range []string{r.UserID, r.Email, r.Name} {
				if v != "" {
					given++
				}
			}
			if given != 1 {
				return "", nil, false, argErr(fmt.Sprintf("members[%d]: give exactly one of user_id, email or name", i))
			}
			role, err := it.str("role")
			if err != nil {
				return "", nil, false, err
			}
			if role == "" {
				role = defaultRole
			}
			if role == "" {
				return "", nil, false, argErr(fmt.Sprintf("members[%d].role: a role is required (viewer, editor or admin)", i))
			}
			if !validToolMemberRole(role) {
				return "", nil, false, argErr(fmt.Sprintf("members[%d].role: must be viewer, editor or admin", i))
			}
			r.Role = role
			reqs = append(reqs, r)
		}
	}
	if len(reqs) == 0 {
		return "", nil, false, argErr("user_ids or members: name at least one person")
	}
	if len(reqs) > PerCall {
		return "", nil, false, argErr(fmt.Sprintf("%s: at most %d people per call (got %d); split the work into several calls", "members", PerCall, len(reqs)))
	}
	return projectID, reqs, subprojects, nil
}

func (r *Registry) planAddProjectMembers(_ context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	projectID, reqs, subprojects, err := memberRequests(a, true)
	if err != nil {
		return Plan{}, err
	}
	if r.memberEditor == nil {
		return Plan{}, toolErr("unavailable", "project member management is not available on this server")
	}
	return memberPlan(projectID, reqs, func(ctx context.Context) ([]MemberOutcome, error) {
		return r.memberEditor.AddMembers(ctx, c, projectID, reqs, subprojects)
	}), nil
}

func (r *Registry) planUpdateProjectMembers(_ context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	projectID, reqs, _, err := memberRequests(a, false)
	if err != nil {
		return Plan{}, err
	}
	if r.memberEditor == nil {
		return Plan{}, toolErr("unavailable", "project member management is not available on this server")
	}
	return memberPlan(projectID, reqs, func(ctx context.Context) ([]MemberOutcome, error) {
		return r.memberEditor.UpdateMembers(ctx, c, projectID, reqs)
	}), nil
}

func (r *Registry) planRemoveProjectMembers(_ context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "project_id", "user_ids", "subprojects"); err != nil {
		return Plan{}, err
	}
	projectID, err := a.str("project_id")
	if err != nil {
		return Plan{}, err
	}
	if projectID == "" {
		return Plan{}, argErr("project_id: a project id is required (see list_projects)")
	}
	if !a.present("user_ids") {
		return Plan{}, argErr("user_ids: is required")
	}
	ids, err := memberStringList("user_ids", a["user_ids"])
	if err != nil {
		return Plan{}, err
	}
	subprojects, err := a.boolean("subprojects")
	if err != nil {
		return Plan{}, err
	}
	reqs := make([]MemberRequest, 0, len(ids))
	for _, id := range ids {
		reqs = append(reqs, MemberRequest{UserID: id})
	}
	if r.memberEditor == nil {
		return Plan{}, toolErr("unavailable", "project member management is not available on this server")
	}
	return memberPlan(projectID, reqs, func(ctx context.Context) ([]MemberOutcome, error) {
		return r.memberEditor.RemoveMembers(ctx, c, projectID, reqs, subprojects)
	}), nil
}

// memberPlan runs a member editor call inside the write pipeline. A single
// person's failure answers a tool error, like the single REST route; a batch
// answers its per-person results, with `changed` counting the successes that
// changed membership.
func memberPlan(projectID string, reqs []MemberRequest, run func(context.Context) ([]MemberOutcome, error)) Plan {
	return Plan{Result: map[string]any{}, Count: len(reqs), execWrites: true, exec: func(ctx context.Context, _ int) (map[string]any, int, error) {
		out, err := run(ctx)
		if err != nil {
			return nil, 0, err
		}
		if len(out) == 1 && !out[0].OK {
			o := out[0]
			code := o.Error
			if code == "" {
				code = "failed"
			}
			return nil, 0, &ToolError{Code: code, Message: o.Message, Data: map[string]any{
				"project_id": projectID, "user_id": o.UserID, "name": o.Name, "email": o.Email, "role": o.Role}}
		}
		changed := 0
		for _, o := range out {
			if o.OK && o.Status != "unchanged" {
				changed++
			}
		}
		return map[string]any{"project_id": projectID, "results": out, "changed": changed}, changed, nil
	}}
}
