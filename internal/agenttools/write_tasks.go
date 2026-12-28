package agenttools

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"strings"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Task write tools: create, update, complete and reopen, move, schedule and
// trash (see write.go).

// ---- create_tasks ----

func (r *Registry) planCreateTasks(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "items", "client_request_id"); err != nil {
		return Plan{}, err
	}
	list, err := a.items("items")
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
	var cs ChangeSet
	var out []map[string]any
	var refused []map[string]any
	chosen := map[string]bool{}
	var blockers []blockerEntry
	created := map[string]string{}
	var pending []pendingLocation
	for i, it := range list {
		p := fmt.Sprintf("items[%d].", i)
		if err := it.only(p, "title", "description", "project_id", "section_id", "parent_id", "priority", "due", "labels", "estimate_minutes", "recurrence", "fields", "origin_url", "origin", "id",
			"deadline", "start", "evening", "span", "day_part", "energy", "flow_mode", "sector", "blocked_by", "location", "workspace_id", "new", "assignee", "billable", "billing_text",
			"habit", "habit_tiny", "habit_anchor", "habit_target", "habit_period", "habit_amount", "habit_unit", "habit_step", "habit_ask", "reopen_subtasks"); err != nil {
			return Plan{}, err
		}
		title, _, err := it.contentText(c, "title", true, 500)
		if err != nil {
			return Plan{}, argErr(p + err.Error())
		}
		desc, _, err := it.contentText(c, "description", false, 20000)
		if err != nil {
			return Plan{}, argErr(p + err.Error())
		}
		id, err := it.chosenID(p)
		if err != nil {
			return Plan{}, err
		}
		if id == "" {
			id = entityID(seed, i)
		} else {
			if chosen[id] {
				return Plan{}, argErr(p + "id: each id may appear only once per call")
			}
			chosen[id] = true
		}
		patch := map[string]json.RawMessage{
			"title": raw(strings.TrimSpace(title)), "description": raw(desc), "project_id": nullRaw, "parent_id": nullRaw,
			"priority": raw(4), "due": nullRaw, "labels": raw([]string{}), "position": raw(now + int64(i)),
			"created_at": raw(now), "completed_at": nullRaw, "deleted_at": nullRaw,
		}
		pid, err := it.str("project_id")
		if err != nil {
			return Plan{}, argErr(p + err.Error())
		}
		if pid != "" {
			if _, ok := snap.projects[pid]; !ok {
				return Plan{}, notFound("project", []string{pid})
			}
			patch["project_id"] = raw(pid)
			if role := snap.role(pid); !opsync.CanWrite(role, "task", "title") {
				refused = append(refused, map[string]any{"item": i, "project_id": pid, "reason": "forbidden", "role": role})
			}
		}
		if sid, err := it.str("section_id"); err != nil {
			return Plan{}, argErr(p + err.Error())
		} else if sid != "" {
			if proj, ok := snap.sectionProject[sid]; !ok || proj != pid {
				return Plan{}, argErr(p + "section_id: no such section in that project")
			}
			patch["section_id"] = raw(sid)
		}
		if parent, err := it.str("parent_id"); err != nil {
			return Plan{}, argErr(p + err.Error())
		} else if parent != "" {
			pt := snap.task(parent)
			if pt == nil {
				return Plan{}, notFound("task", []string{parent})
			}
			// A subtask without project_id goes where its parent is (assistant-skills:
			// models often name only the parent).
			if pp := pt.String("project_id"); pid == "" && !it.present("project_id") && pp != "" {
				pid = pp
				patch["project_id"] = raw(pid)
				if role := snap.role(pid); !opsync.CanWrite(role, "task", "title") {
					refused = append(refused, map[string]any{"item": i, "project_id": pid, "reason": "forbidden", "role": role})
				}
			}
			if pt.String("project_id") != pid {
				return Plan{}, argErr(p + "parent_id: the parent task must be in the same project")
			}
			patch["parent_id"] = raw(parent)
		}
		if err := snap.copyPlainFields(it, pid, patch); err != nil {
			return Plan{}, argErr(p + err.Error())
		}
		if it.present("labels") {
			lids, err := snap.labelIDsFor(p, it["labels"], snap.newTaskWorkspace(pid, patch))
			if err != nil {
				return Plan{}, err
			}
			patch["labels"] = raw(lids)
		}
		if it.present("recurrence") {
			if patch["recurrence"], err = canonicalRecurrence(p, it["recurrence"]); err != nil {
				return Plan{}, err
			}
		}
		if v, has, err := originPatch(p, it, false); err != nil {
			return Plan{}, err
		} else if has {
			patch["origin"] = v
		}
		if it.present("fields") {
			fp, err := snap.fieldPatch(p, pid, it["fields"], c.Encrypted)
			if err != nil {
				return Plan{}, err
			}
			maps.Copy(patch, fp)
		}
		if err := firstErr(snap.planningPatch(p, it, c, patch), habitPatch(p, it, c, patch, nil, r.userDay(ctx, c.UserID)), snap.newAssignee(p, c, it, pid, patch)); err != nil {
			return Plan{}, err
		}
		compatibleRecurrence(patch, nil)
		if err := checkPatch(p, "task", id, patch); err != nil {
			return Plan{}, err
		}
		if wantsLookup(patch) {
			pending = append(pending, pendingLocation{i, patch})
		}
		created[id] = pid
		blockers = withBlockers(blockers, patch, p, id, pid)
		cs = append(cs, Change{Entity: "task", EntityID: id, Create: true, Patch: patch, opSeed: seed})
		out = append(out, map[string]any{"id": id, "status": "created"})
	}
	if len(refused) > 0 {
		return Plan{}, forbidden(refused)
	}
	cs, out = snap.reuseItems(c, list, cs, out)
	if err := r.checkBlockers(ctx, c, snap, blockers, created); err != nil {
		return Plan{}, err
	}
	if err := r.claimIDs(ctx, c, cs, chosen); err != nil {
		return Plan{}, err
	}
	located := r.locateAll(ctx, c, snap, pending)
	res := result("create_tasks", out, len(cs))
	res["ids"] = createdIDs(out)
	withLocated(res, located)
	return Plan{Result: res, Changes: cs, Count: len(cs)}, nil
}

// createdIDs lists the ids of the created tasks in order, for a caller that
// adds subtasks or links next.
func createdIDs(out []map[string]any) []string {
	ids := make([]string, 0, len(out))
	for _, it := range out {
		if id, ok := it["id"].(string); ok && id != "" {
			ids = append(ids, id)
		}
	}
	return ids
}

// ---- update_tasks ----

func (r *Registry) planUpdateTasks(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "updates"); err != nil {
		return Plan{}, err
	}
	list, err := a.items("updates")
	if err != nil {
		return Plan{}, err
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	var cs ChangeSet
	var out []map[string]any
	var missing []string
	var refused []map[string]any
	seen := map[string]bool{}
	var blockers []blockerEntry
	var pending []pendingLocation
	for i, it := range list {
		p := fmt.Sprintf("updates[%d].", i)
		if err := it.only(p, "id", "title", "description", "parent_id", "priority", "labels", "estimate_minutes", "recurrence", "fields", "origin_url", "origin",
			"deadline", "start", "evening", "span", "day_part", "energy", "flow_mode", "sector", "blocked_by", "location", "rotation", "assignee", "billable", "billing_text",
			"request_status", "habit", "habit_tiny", "habit_anchor", "habit_target", "habit_period", "habit_amount", "habit_unit", "habit_step", "habit_ask", "reopen_subtasks"); err != nil {
			return Plan{}, err
		}
		id, err := it.str("id")
		if err != nil || id == "" {
			return Plan{}, argErr(p + "id: the task id is required")
		}
		if seen[id] {
			return Plan{}, argErr(p + "id: each task may appear only once per call")
		}
		seen[id] = true
		if err := requestGuard(p, it, snap.task(id)); err != nil {
			return Plan{}, err
		}
		patch := map[string]json.RawMessage{}
		if v, has, err := it.contentText(c, "title", false, 500); err != nil {
			return Plan{}, argErr(p + err.Error())
		} else if has {
			if strings.TrimSpace(v) == "" {
				return Plan{}, argErr(p + "title: must not be empty")
			}
			patch["title"] = raw(strings.TrimSpace(v))
		}
		if v, has, err := it.contentText(c, "description", false, 20000); err != nil {
			return Plan{}, argErr(p + err.Error())
		} else if has {
			patch["description"] = raw(v)
		}
		if it.present("priority") {
			patch["priority"] = it["priority"]
		}
		for _, field := range []string{"parent_id", "estimate_minutes"} {
			if v, ok := it[field]; ok {
				patch[field] = v
			}
		}
		if it.present("labels") {
			lids, err := snap.labelIDsFor(p, it["labels"], snap.partition().Task(id))
			if err != nil {
				return Plan{}, err
			}
			patch["labels"] = raw(lids)
		}
		if v, ok := it["recurrence"]; ok {
			if patch["recurrence"], err = canonicalRecurrence(p, v); err != nil {
				return Plan{}, err
			}
		}
		if v, has, err := originPatch(p, it, true); err != nil {
			return Plan{}, err
		} else if has {
			patch["origin"] = v
		}
		if err := snap.planningPatch(p, it, c, patch); err != nil {
			return Plan{}, err
		}
		rotation, hasRotation := it["rotation"]
		_, hasAssignee := it["assignee"]
		_, hasCo := it["co_assignees"]
		hasHabit := it.present("habit") || it.present("habit_tiny") || it.present("habit_anchor") || it.present("habit_target") || it.present("habit_period") ||
			it.present("habit_amount") || it.present("habit_unit") || it.present("habit_step") || it.present("habit_ask")
		if len(patch) == 0 && !it.present("fields") && !hasRotation && !hasAssignee && !hasCo && !hasHabit {
			return Plan{}, argErr(p + "nothing to change: give at least one field besides id")
		}
		if err := checkPatch(p, "task", id, patch); err != nil {
			return Plan{}, err
		}
		t := snap.task(id)
		if t == nil {
			missing = append(missing, id)
			continue
		}
		if wantsLookup(patch) {
			pending = append(pending, pendingLocation{i, patch})
		}
		// Habit fields (habits-assistant): checked against the task's rule.
		if err := habitPatch(p, it, c, patch, t, r.userDay(ctx, c.UserID)); err != nil {
			return Plan{}, err
		}
		compatibleRecurrence(patch, t)
		// The assignee (mcp-assignee) and the other people assigned
		// (multiple-assignees), resolved among the task's project members.
		if err := snap.newAssignee(p, c, it, t.String("project_id"), patch); err != nil {
			return Plan{}, err
		}
		// The people who take turns (chore-rotation D6), checked against the task.
		if hasRotation {
			if err := snap.rotationPatch(p, rotation, t, patch); err != nil {
				return Plan{}, err
			}
		}
		// Custom field values (custom-fields D6): checked against the task's project.
		if it.present("fields") {
			fp, err := snap.fieldPatch(p, rawStr(t, "project_id"), it["fields"], c.Encrypted)
			if err != nil {
				return Plan{}, err
			}
			maps.Copy(patch, fp)
			if len(patch) == 0 {
				return Plan{}, argErr(p + "nothing to change: give at least one field besides id")
			}
			if err := checkPatch(p, "task", id, patch); err != nil {
				return Plan{}, err
			}
		}
		blockers = withBlockers(blockers, patch, p, id, t.String("project_id"))
		role := snap.role(t.String("project_id"))
		for f := range patch {
			if !opsync.CanWrite(role, "task", f) {
				refused = append(refused, map[string]any{"id": id, "reason": "forbidden", "role": role})
				break
			}
		}
		cs = append(cs, Change{Entity: "task", EntityID: id, Patch: patch, Base: base(t, patch)})
		out = append(out, map[string]any{"id": id, "status": "updated"})
	}
	if len(missing) > 0 {
		return Plan{}, notFound("task", missing)
	}
	if len(refused) > 0 {
		return Plan{}, forbidden(refused)
	}
	if err := r.checkTaskParents(ctx, snap, cs); err != nil {
		return Plan{}, err
	}
	if err := r.checkBlockers(ctx, c, snap, blockers, nil); err != nil {
		return Plan{}, err
	}
	located := r.locateAll(ctx, c, snap, pending)
	res := result("update_tasks", out, len(cs))
	withLocated(res, located)
	return Plan{Result: res, Changes: cs, Count: len(cs)}, nil
}

// Follow the parent links the whole batch leaves behind. Checking one edit
// at a time would miss cycles and reject valid changes in some orders.
func (r *Registry) checkTaskParents(ctx context.Context, snap *snapshot, cs ChangeSet) error {
	parents := map[string]string{}
	for i, ch := range cs {
		v, ok := ch.Patch["parent_id"]
		if !ok {
			continue
		}
		parent := opsync.StringOf(v)
		parents[ch.EntityID] = parent
		if opsync.IsNull(v) {
			continue
		}
		if strings.TrimSpace(parent) == "" {
			return argErr(fmt.Sprintf("updates[%d].parent_id: must be a task id or null", i))
		}
		t := snap.task(parent)
		if t == nil {
			return notFound("task", []string{parent})
		}
		if t.String("project_id") != snap.task(ch.EntityID).String("project_id") {
			return argErr(fmt.Sprintf("updates[%d].parent_id: the parent task must be in the same project", i))
		}
	}
	for id, parent := range parents {
		seen := map[string]bool{}
		for parent != "" && !seen[parent] {
			if parent == id {
				return argErr("parent_id: a task cannot be its own parent or a subtask of its descendants")
			}
			seen[parent] = true
			if next, changed := parents[parent]; changed {
				parent = next
				continue
			}
			t := snap.task(parent)
			if t == nil {
				// A trashed ancestor keeps its parent link and may be restored.
				var err error
				t, err = r.get(ctx, snap.userID, "task", parent)
				if err != nil {
					return err
				}
				if !t.Deleted() || snap.keptAway[t.String("project_id")] {
					break
				}
			}
			parent = t.String("parent_id")
		}
	}
	return nil
}

// ---- complete_tasks / reopen_tasks ----

func (r *Registry) planCompleteTasks(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "ids", "timezone", "wont_do"); err != nil {
		return Plan{}, err
	}
	list, err := a.idList("ids")
	if err != nil {
		return Plan{}, err
	}
	// Won't do is completed and skipped (OpenSpec change wont-do, D1).
	wontDo, err := a.boolean("wont_do")
	if err != nil {
		return Plan{}, err
	}
	today := r.userDay(ctx, c.UserID)
	if tz, err := a.str("timezone"); err != nil {
		return Plan{}, err
	} else if tz != "" {
		loc, err := parseZone(tz, "timezone")
		if err != nil {
			return Plan{}, err
		}
		today = r.today(loc)
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	tasks, err := snap.lookupTasks(list)
	if err != nil {
		return Plan{}, err
	}
	if err := snap.checkTaskRoles(tasks, "completed_at"); err != nil {
		return Plan{}, err
	}
	now := stamp()
	keep, err := r.sync.KeepsOpenSubtasks(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	auto, err := r.sync.CompletesParentWithLast(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	var completed []string // the tasks this batch completes, not rolled series
	var cs ChangeSet
	var out []map[string]any
	n := 0
	done := map[string]bool{}
	for _, t := range tasks {
		id := str(t, "id")
		if !isOpen(t) || done[id] {
			out = append(out, map[string]any{"id": id, "status": "already_completed"})
			continue
		}
		body := map[string]json.RawMessage{"completed_at": raw(now)}
		if wontDo {
			body["skipped"] = json.RawMessage("true")
		}
		// A recurring task records the occurrence and moves the series, through
		// the same rule as REST and CalDAV (recurring-tasks D5).
		recordID, record, ok, err := r.sync.RecurringCompletion(ctx, c.UserID, id, body, t, today)
		if err != nil {
			return Plan{}, err
		}
		cs = append(cs, Change{Entity: "task", EntityID: id, Patch: body, Base: base(t, body)})
		done[id] = true
		if !ok {
			completed = append(completed, id)
		}
		if !ok && !keep {
			// Its open subtasks complete with it, as on the web app, unless the user
			// keeps them (keep-open-subtasks D4).
			for _, d := range snap.openDescendants(id) {
				did := str(d, "id")
				if done[did] {
					continue
				}
				done[did] = true
				completed = append(completed, did)
				patch := map[string]json.RawMessage{"completed_at": raw(now)}
				if wontDo {
					patch["skipped"] = json.RawMessage("true")
				}
				cs = append(cs, Change{Entity: "task", EntityID: did, Patch: patch, Base: base(d, patch)})
			}
		}
		item := map[string]any{"id": id, "status": "completed"}
		if wontDo {
			item["status"] = "wont_do"
		}
		if ok {
			cs = append(cs, Change{Entity: "task", EntityID: recordID, Create: true, Patch: record})
			// A recurring checklist starts again (recurring-checklists D1).
			if t.Bool("reopen_subtasks") {
				byID := map[string]opsync.Entity{}
				for _, x := range snap.tasks {
					byID[x.String("id")] = x
				}
				for _, sid := range opsync.ReopenedSubtasks(id, snap.tasks) {
					patch := map[string]json.RawMessage{"completed_at": nullRaw}
					cs = append(cs, Change{Entity: "task", EntityID: sid, Patch: patch, Base: base(byID[sid], patch)})
				}
			}
			item["status"] = "occurrence_completed"
			if wontDo {
				item["status"] = "occurrence_skipped"
			}
			item["occurrence_id"] = recordID
			var d struct {
				Date string `json:"date"`
			}
			_ = json.Unmarshal(body["due"], &d)
			item["next_due"] = d.Date
		}
		out = append(out, item)
		n++
	}
	if auto {
		// A parent whose last open subtasks these were completes with them, in the
		// same batch, when the user chose so (user_prefs.complete_parent, #3731).
		for _, p := range snap.parentsFinished(completed) {
			pid := str(p, "id")
			patch := map[string]json.RawMessage{"completed_at": raw(now)}
			cs = append(cs, Change{Entity: "task", EntityID: pid, Patch: patch, Base: base(p, patch)})
			out = append(out, map[string]any{"id": pid, "status": "completed_with_last_subtask"})
		}
	}
	return Plan{Result: result("complete_tasks", out, n), Changes: cs, Count: n}, nil
}

func (r *Registry) planReopenTasks(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	return r.planSimple(ctx, c, a, overlay, "reopen_tasks", func(t opsync.Entity) (map[string]json.RawMessage, string) {
		if isOpen(t) {
			return nil, "already_open"
		}
		patch := map[string]json.RawMessage{"completed_at": nullRaw}
		// A skipped occurrence comes back open, no longer skipped.
		if string(t["skipped"]) == "true" {
			patch["skipped"] = json.RawMessage("false")
		}
		return patch, "reopened"
	}, "completed_at")
}

// planSimple plans a per-task patch over an id list.
func (r *Registry) planSimple(ctx context.Context, c Caller, a args, overlay ChangeSet, name string,
	fn func(t opsync.Entity) (map[string]json.RawMessage, string), fields ...string) (Plan, error) {
	if err := a.only("", "ids"); err != nil {
		return Plan{}, err
	}
	list, err := a.idList("ids")
	if err != nil {
		return Plan{}, err
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	tasks, err := snap.lookupTasks(list)
	if err != nil {
		return Plan{}, err
	}
	if err := snap.checkTaskRoles(tasks, fields...); err != nil {
		return Plan{}, err
	}
	var cs ChangeSet
	var out []map[string]any
	for _, t := range tasks {
		id := str(t, "id")
		patch, status := fn(t)
		out = append(out, map[string]any{"id": id, "status": status})
		if patch != nil {
			cs = append(cs, Change{Entity: "task", EntityID: id, Patch: patch, Base: base(t, patch)})
		}
	}
	return Plan{Result: result(name, out, len(cs)), Changes: cs, Count: len(cs)}, nil
}

// ---- move_tasks ----

func (r *Registry) planMoveTasks(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "ids", "project_id", "section_id"); err != nil {
		return Plan{}, err
	}
	list, err := a.idList("ids")
	if err != nil {
		return Plan{}, err
	}
	if _, ok := a["project_id"]; !ok {
		return Plan{}, argErr("project_id: is required (null moves to the inbox)")
	}
	pid, err := a.str("project_id")
	if err != nil {
		return Plan{}, err
	}
	sid, err := a.str("section_id")
	if err != nil {
		return Plan{}, err
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	if pid != "" {
		if _, ok := snap.projects[pid]; !ok {
			return Plan{}, notFound("project", []string{pid})
		}
	}
	if sid != "" {
		if proj, ok := snap.sectionProject[sid]; !ok || proj != pid {
			return Plan{}, argErr("section_id: no such section in the target project")
		}
	}
	tasks, err := snap.lookupTasks(list)
	if err != nil {
		return Plan{}, err
	}
	var refused []map[string]any
	moving := map[string]bool{}
	for _, t := range tasks {
		moving[str(t, "id")] = true
		from := t.String("project_id")
		if snap.scopeKey(from) != snap.scopeKey(pid) {
			refused = append(refused, map[string]any{"id": str(t, "id"), "reason": "scope_change"})
			continue
		}
		if role := snap.role(from); !opsync.CanWrite(role, "task", "project_id") {
			refused = append(refused, map[string]any{"id": str(t, "id"), "reason": "forbidden", "role": role})
		}
	}
	if len(refused) > 0 {
		code, msg := "forbidden", "your role in a shared project does not allow this change; nothing was changed"
		for _, it := range refused {
			if it["reason"] == "scope_change" {
				code, msg = "scope_change", "tasks cannot move between projects that are shared differently (or between a shared project and a personal one); nothing was changed"
			}
		}
		return Plan{}, &ToolError{Code: code, Message: msg, Data: map[string]any{"items": refused}}
	}
	target := nullRaw
	if pid != "" {
		target = raw(pid)
	}
	section := nullRaw
	if sid != "" {
		section = raw(sid)
	}
	var cs ChangeSet
	var out []map[string]any
	for _, t := range tasks {
		id := str(t, "id")
		patch := map[string]json.RawMessage{}
		if t.String("project_id") != pid {
			patch["project_id"] = target
		}
		if t.String("section_id") != sid {
			patch["section_id"] = section
		}
		// A subtask whose parent stays behind becomes a top-level task.
		if parent := t.String("parent_id"); parent != "" && !moving[parent] && patch["project_id"] != nil {
			patch["parent_id"] = nullRaw
		}
		// Leaving its project for the Inbox, the task keeps its workspace (#508).
		if pid == "" && patch["project_id"] != nil {
			if ws, ok := snap.keptWorkspace(id); ok && ws != t.String("workspace_id") {
				patch["workspace_id"] = nullRaw
				if ws != "" {
					patch["workspace_id"] = raw(ws)
				}
			}
		}
		if len(patch) == 0 {
			out = append(out, map[string]any{"id": id, "status": "unchanged"})
			continue
		}
		cs = append(cs, Change{Entity: "task", EntityID: id, Patch: patch, Base: base(t, patch)})
		out = append(out, map[string]any{"id": id, "status": "moved"})
	}
	return Plan{Result: result("move_tasks", out, len(cs)), Changes: cs, Count: len(cs)}, nil
}

// ---- schedule_tasks ----

func (r *Registry) planScheduleTasks(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "ids", "due"); err != nil {
		return Plan{}, err
	}
	list, err := a.idList("ids")
	if err != nil {
		return Plan{}, err
	}
	rawDue, ok := a["due"]
	if !ok {
		return Plan{}, argErr("due: is required (null removes the due date)")
	}
	var want *struct {
		Date string           `json:"date"`
		Time *json.RawMessage `json:"time"`
		TZ   *json.RawMessage `json:"tz"`
	}
	if string(rawDue) != "null" {
		var probe map[string]json.RawMessage
		if json.Unmarshal(rawDue, &probe) != nil {
			return Plan{}, argErr("due: must be null or {\"date\":\"YYYY-MM-DD\",\"time\":\"HH:MM\"?,\"tz\":\"Area/City\"?}")
		}
		for k := range probe {
			if k != "date" && k != "time" && k != "tz" {
				return Plan{}, argErr("due." + k + ": unknown argument")
			}
		}
		if json.Unmarshal(rawDue, &want) != nil || want.Date == "" {
			return Plan{}, argErr("due.date: is required (YYYY-MM-DD)")
		}
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	tasks, err := snap.lookupTasks(list)
	if err != nil {
		return Plan{}, err
	}
	if err := snap.checkTaskRoles(tasks, "due"); err != nil {
		return Plan{}, err
	}
	var cs ChangeSet
	var out []map[string]any
	for _, t := range tasks {
		id := str(t, "id")
		next := nullRaw
		if want != nil {
			d := due{Date: want.Date}
			cur := taskDue(t)
			// Keep the time of day and zone unless time is given (null clears it).
			if want.Time != nil {
				if string(*want.Time) != "null" {
					var s string
					if json.Unmarshal(*want.Time, &s) != nil {
						return Plan{}, argErr("due.time: must be HH:MM or null")
					}
					d.Time = &s
				}
			} else if cur != nil {
				d.Time = cur.Time
			}
			if want.TZ != nil {
				if string(*want.TZ) != "null" {
					var s string
					if json.Unmarshal(*want.TZ, &s) != nil {
						return Plan{}, argErr("due.tz: must be an IANA time zone or null")
					}
					d.TZ = &s
				}
			} else if cur != nil && d.Time != nil {
				d.TZ = cur.TZ
			}
			next = raw(d)
		}
		patch := map[string]json.RawMessage{"due": next}
		if err := checkPatch("", "task", id, patch); err != nil {
			return Plan{}, err
		}
		if opsync.SameJSON(t["due"], next) {
			out = append(out, map[string]any{"id": id, "status": "unchanged"})
			continue
		}
		cs = append(cs, Change{Entity: "task", EntityID: id, Patch: patch, Base: base(t, patch)})
		out = append(out, map[string]any{"id": id, "status": "scheduled"})
	}
	return Plan{Result: result("schedule_tasks", out, len(cs)), Changes: cs, Count: len(cs)}, nil
}

// ---- trash_tasks ----

func (r *Registry) planTrashTasks(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "ids"); err != nil {
		return Plan{}, err
	}
	list, err := a.idList("ids")
	if err != nil {
		return Plan{}, err
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	tasks, err := snap.lookupTasks(list)
	if err != nil {
		return Plan{}, err
	}
	// Only the token's own creations (design D6): an assistant can clean up
	// after itself but cannot empty someone's project.
	var foreign []string
	for _, t := range tasks {
		id := str(t, "id")
		if overlayCreated(overlay, id) {
			continue
		}
		dev, err := r.sync.CreatedBy(ctx, c.UserID, "task", id)
		if err != nil {
			return Plan{}, err
		}
		if dev != c.Device() {
			foreign = append(foreign, id)
		}
	}
	if len(foreign) > 0 {
		return Plan{}, &ToolError{Code: "not_permitted", Message: "trash_tasks accepts only tasks created with this same token; nothing was changed",
			Data: map[string]any{"ids": foreign}}
	}
	if err := snap.checkTaskRoles(tasks, "deleted_at"); err != nil {
		return Plan{}, err
	}
	now := stamp()
	var cs ChangeSet
	var out []map[string]any
	for _, t := range tasks {
		patch := map[string]json.RawMessage{"deleted_at": raw(now)}
		cs = append(cs, Change{Entity: "task", EntityID: str(t, "id"), Patch: patch, Base: base(t, patch)})
		out = append(out, map[string]any{"id": str(t, "id"), "status": "trashed"})
	}
	return Plan{Result: result("trash_tasks", out, len(cs)), Changes: cs, Count: len(cs)}, nil
}

func overlayCreated(cs ChangeSet, id string) bool {
	for _, ch := range cs {
		if ch.Create && ch.EntityID == id {
			return true
		}
	}
	return false
}

// newTaskWorkspace is the workspace a new task lands in: its project's, else
// the workspace_id of its patch, else the default workspace.
func (snap *snapshot) newTaskWorkspace(pid string, patch map[string]json.RawMessage) string {
	if pid != "" {
		return snap.partition().Project(pid)
	}
	if v, ok := patch["workspace_id"]; ok {
		return snap.valueWorkspace(v)
	}
	return snap.defaultWorkspace()
}

// copyPlainFields copies priority, due and the estimate as given, and the
// workspace of a task without a project (OpenSpec change workspaces).
func (snap *snapshot) copyPlainFields(it args, pid string, patch map[string]json.RawMessage) error {
	for _, f := range []string{"priority", "due", "estimate_minutes"} {
		if it.present(f) {
			patch[f] = it[f]
		}
	}
	v, has, err := snap.workspaceValue(it)
	if err != nil {
		return err
	}
	if has && pid == "" {
		patch["workspace_id"] = v
	}
	return nil
}
