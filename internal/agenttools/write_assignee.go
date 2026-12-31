package agenttools

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The assignee in create_tasks and update_tasks (OpenSpec change
// mcp-assignee): the member is named by account id, email or name and
// resolved against the task's scope only, so a person outside it can never
// be named. The resulting assignee_id op is checked again by the sync path
// (task-assignment D2), exactly as a REST or device write is.

// assigneeProp is the assignee property of both tools.
var assigneeProp = map[string]any{"type": []string{"string", "null"}, "maxLength": 320,
	"description": "Who the task is assigned to: a member of the task's shared project by account id, email or name, or me; in the Inbox or an unshared project only me. null unassigns."}

// assigneePatch sets patch.assignee_id from an assignee argument for a task in
// project pid ("" for none). null unassigns.
func (snap *snapshot) assigneePatch(p string, c Caller, v json.RawMessage, pid string, patch map[string]json.RawMessage) error {
	if string(v) == "null" {
		patch["assignee_id"] = nullRaw
		return nil
	}
	var who string
	if json.Unmarshal(v, &who) != nil || strings.TrimSpace(who) == "" {
		return argErr(p + "assignee: must be a member's account id, email or name, me, or null")
	}
	id, err := snap.assignee(p, c, pid, strings.TrimSpace(who))
	if err != nil {
		return err
	}
	patch["assignee_id"] = raw(id)
	return nil
}

// newAssignee sets a task's assignee and co-assignees when its item names them
// (create_tasks and update_tasks).
func (snap *snapshot) newAssignee(p string, c Caller, it args, pid string, patch map[string]json.RawMessage) error {
	if v, ok := it["assignee"]; ok {
		if err := snap.assigneePatch(p, c, v, pid, patch); err != nil {
			return err
		}
	}
	if v, ok := it["co_assignees"]; ok {
		return snap.coAssigneesPatch(p, c, v, pid, patch)
	}
	return nil
}

// coAssigneesProp is the co_assignees property of both tools (multiple-assignees).
var coAssigneesProp = map[string]any{"type": []string{"array", "null"}, "maxItems": opsync.MaxCoAssignees,
	"items":       map[string]any{"type": "string", "maxLength": 320},
	"description": "The other people the task is assigned to besides assignee, each named like assignee; the whole list. [] or null clears it."}

// coAssigneesPatch sets patch.co_assignees from a co_assignees argument for a
// task in project pid, each person resolved like the assignee and kept once.
func (snap *snapshot) coAssigneesPatch(p string, c Caller, v json.RawMessage, pid string, patch map[string]json.RawMessage) error {
	if string(v) == "null" {
		patch["co_assignees"] = json.RawMessage("[]")
		return nil
	}
	var names []string
	if json.Unmarshal(v, &names) != nil || len(names) > opsync.MaxCoAssignees {
		return argErr(fmt.Sprintf("%sco_assignees: a list of at most %d members (account id, email, name or me), or null", p, opsync.MaxCoAssignees))
	}
	ids := []string{}
	for _, who := range names {
		id, err := snap.assignee(p, c, pid, strings.TrimSpace(who))
		if err != nil {
			return err
		}
		if !slices.Contains(ids, id) {
			ids = append(ids, id)
		}
	}
	patch["co_assignees"] = opsync.JSONOf(ids)
	return nil
}

// assignee resolves who among the people the task can be assigned to: the
// project's current members in a shared project, the caller alone otherwise.
// An account id matches first, then "me" (so a member named Me is never
// picked for it), then an email, then a name (both ignoring case).
func (snap *snapshot) assignee(p string, c Caller, pid, who string) (string, error) {
	if snap.scopeKey(pid) == "personal" {
		if who == c.UserID || strings.EqualFold(who, "me") {
			return c.UserID, nil
		}
		return "", argErr(p + "assignee: a task in the Inbox or an unshared project can only be assigned to you (me)")
	}
	members := snap.memberRows[pid]
	for _, m := range members {
		if m.UserID == who {
			return m.UserID, nil
		}
	}
	if strings.EqualFold(who, "me") {
		if snap.members[pid][c.UserID] {
			return c.UserID, nil
		}
		return "", argErr(p + "assignee: you are not a member of the task's project")
	}
	for _, m := range members {
		if m.Email != "" && strings.EqualFold(m.Email, who) {
			return m.UserID, nil
		}
	}
	var named []string
	for _, m := range members {
		if m.Name != "" && strings.EqualFold(m.Name, who) {
			named = append(named, m.UserID)
		}
	}
	switch {
	case len(named) == 1:
		return named[0], nil
	case len(named) > 1:
		return "", argErr(p + "assignee: several members have that name; use their email or account id")
	}
	return "", argErr(p + "assignee: " + who + " is not a member of the task's project")
}
