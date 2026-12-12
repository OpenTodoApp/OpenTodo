package agenttools

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/ruleval"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Routines for agents (OpenSpec change routines-engine, design D11): read
// tools and resources, and write tools behind the write gate. A definition is
// written as ops with the agent's device; a run is the engine's, with device
// rule:<rule-id> and source mcp. No tool turns on applying AI results without
// asking (routines-ai-step): the tools take only the fields listed.

// Routines is what the routine tools need from the rules engine and the REST
// checks; the server installs it with SetRoutines.
type Routines interface {
	// Check validates a rule body as POST/PATCH /api/v1/rules does and returns
	// the warnings for steps that are not available.
	Check(ctx context.Context, userID string, body map[string]json.RawMessage, existing opsync.Entity) ([]ruleval.StepWarning, error)
	// Runs lists a routine's runs, newest first (outcome "" for all).
	Runs(ctx context.Context, userID, ruleID, outcome string, limit int) (any, error)
	// Run is one run with its steps; ok false for another user's or none.
	Run(ctx context.Context, userID, ruleID, runID string) (any, bool, error)
	// RunNow runs a routine (source mcp) and returns the answer and the writes.
	// A run that planned more than maxWrites entities (0: no cap) writes
	// nothing and fails with the agent's daily limit as its reason.
	RunNow(ctx context.Context, userID, ruleID, taskID, noteID string, test bool, maxWrites int) (map[string]any, int, error)
	// State is the server's pause and the last run time per routine.
	State(ctx context.Context, userID string) (paused map[string]string, lastRun map[string]int64)
	// RunAs names the person each shared routine runs as (routines-shared D4):
	// id and display name, by routine id.
	RunAs(ctx context.Context, userID string, ids []string) map[string]map[string]string
}

// SetRoutines installs the routine tools' engine.
func (r *Registry) SetRoutines(rt Routines) { r.routines = rt }

var routineProp = map[string]any{"type": "string", "description": "The routine's id (see list_routines) or its exact name."}

func routinesOff() *ToolError {
	return toolErr("unavailable", "routines are not available on this server")
}

// routineRows lists the user's live routines, without those of a project kept
// away from AI assistants (agent-project-exclusion).
func (r *Registry) routineRows(ctx context.Context, userID string) ([]opsync.Entity, error) {
	rows, err := r.list(ctx, userID, "rule", false)
	if err != nil {
		return nil, err
	}
	kept, err := r.userKeptAway(ctx, userID)
	if err != nil || len(kept) == 0 {
		return rows, err
	}
	live := rows[:0]
	for _, row := range rows {
		if !kept[row.String("project_id")] {
			live = append(live, row)
		}
	}
	return live, nil
}

// userKeptAway is the user's projects kept away from AI assistants.
func (r *Registry) userKeptAway(ctx context.Context, userID string) (map[string]bool, error) {
	projects, err := r.list(ctx, userID, "project", false)
	if err != nil {
		return nil, err
	}
	return r.keptAway(ctx, projects)
}

// refuseWhileKeptAway refuses a routine change or run while any project is
// kept away from AI assistants: a routine runs as the person over all their
// data, kept-away projects included, so an assistant that writes or runs one
// could read or change what it must not (agent-project-exclusion).
func (r *Registry) refuseWhileKeptAway(ctx context.Context, userID string) error {
	kept, err := r.userKeptAway(ctx, userID)
	if err != nil {
		return err
	}
	if len(kept) > 0 {
		return toolErr("unavailable", "routines cannot be created, changed, turned on or run by an AI assistant while a project is kept away from AI assistants: the person does it in the app")
	}
	return nil
}

// findRoutine resolves an id or an exact name (ignoring case).
func (r *Registry) findRoutine(ctx context.Context, userID, ref string) (opsync.Entity, error) {
	rows, err := r.routineRows(ctx, userID)
	if err != nil {
		return nil, err
	}
	var byName []opsync.Entity
	for _, row := range rows {
		if str(row, "id") == ref {
			return row, nil
		}
		if strings.EqualFold(strings.TrimSpace(str(row, "name")), strings.TrimSpace(ref)) {
			byName = append(byName, row)
		}
	}
	switch len(byName) {
	case 1:
		return byName[0], nil
	case 0:
		return nil, notFound("routine", []string{ref})
	}
	return nil, argErr("routine: more than one routine is named " + ref + "; use its id")
}

// displayValue writes a stored value with every ciphertext string shown as encrypted.
func displayValue(raw json.RawMessage) any {
	var v any
	if json.Unmarshal(raw, &v) != nil {
		return nil
	}
	var walk func(any) any
	walk = func(x any) any {
		switch t := x.(type) {
		case string:
			return e2ee.Display(t)
		case []any:
			for i := range t {
				t[i] = walk(t[i])
			}
		case map[string]any:
			for k := range t {
				t[k] = walk(t[k])
			}
		}
		return x
	}
	return walk(v)
}

func stepsCount(raw json.RawMessage) int {
	steps, err := ruleval.ParseSteps(raw)
	if err != nil {
		return 1
	}
	return ruleval.CountSteps(steps)
}

func (r *Registry) listRoutines(ctx context.Context, userID string, _ args) (map[string]any, error) {
	rows, err := r.routineRows(ctx, userID)
	if err != nil {
		return nil, err
	}
	var paused map[string]string
	var last map[string]int64
	runAs := map[string]map[string]string{}
	if r.routines != nil {
		paused, last = r.routines.State(ctx, userID)
		runAs = r.routines.RunAs(ctx, userID, sharedIDs(rows))
	}
	out := []map[string]any{}
	for _, row := range rows {
		id := str(row, "id")
		var tr struct {
			Kind string `json:"kind"`
		}
		_ = json.Unmarshal(row["trigger"], &tr)
		item := map[string]any{"id": id, "untrusted_text": nameText{Name: e2ee.Display(str(row, "name"))}, "trigger_kind": tr.Kind,
			"enabled": string(row["enabled"]) == "true", "paused_reason": nil, "steps": stepsCount(row["steps"]), "last_run": nil,
			"project_id": nullable(str(row, "project_id")), "workspace_id": nullable(str(row, "workspace_id")), "run_as": nil}
		if p := runAs[id]; p != nil {
			item["run_as"] = p
		}
		if p := paused[id]; p != "" {
			item["paused_reason"] = p
		}
		if at := last[id]; at > 0 {
			item["last_run"] = at
		}
		out = append(out, item)
	}
	return map[string]any{"routines": out}, nil
}

// routineDetail is one routine's whole definition with each step's availability.
func (r *Registry) routineDetail(ctx context.Context, userID string, row opsync.Entity) (map[string]any, error) {
	null := func(v json.RawMessage) json.RawMessage {
		if len(v) == 0 {
			return json.RawMessage("null")
		}
		return v
	}
	out := map[string]any{"id": str(row, "id"), "enabled": string(row["enabled"]) == "true", "trigger": null(row["trigger"]), "condition": null(row["condition"]),
		"actions":        displayValue(null(row["actions"])),
		"untrusted_text": map[string]any{"name": e2ee.Display(str(row, "name")), "steps": displayValue(null(row["steps"]))}, "unavailable": []ruleval.StepWarning{},
		"project_id": nullable(str(row, "project_id")), "workspace_id": nullable(str(row, "workspace_id")), "run_as": nil}
	if r.routines != nil {
		if p := r.routines.RunAs(ctx, userID, sharedIDs([]opsync.Entity{row}))[str(row, "id")]; p != nil {
			out["run_as"] = p
		}
		w, err := r.routines.Check(ctx, userID, map[string]json.RawMessage{}, row)
		if err == nil && w != nil {
			out["unavailable"] = w
		}
	}
	return out, nil
}

func (r *Registry) getRoutine(ctx context.Context, userID string, a args) (map[string]any, error) {
	ref, err := a.str("routine")
	if err != nil || ref == "" {
		return nil, argErr("routine: the routine's id or name is required")
	}
	row, err := r.findRoutine(ctx, userID, ref)
	if err != nil {
		return nil, err
	}
	d, err := r.routineDetail(ctx, userID, row)
	if err != nil {
		return nil, err
	}
	return map[string]any{"routine": d}, nil
}

func (r *Registry) listRoutineRuns(ctx context.Context, userID string, a args) (map[string]any, error) {
	if r.routines == nil {
		return nil, routinesOff()
	}
	ref, err := a.str("routine")
	if err != nil || ref == "" {
		return nil, argErr("routine: the routine's id or name is required")
	}
	row, err := r.findRoutine(ctx, userID, ref)
	if err != nil {
		return nil, err
	}
	outcome, err := a.str("outcome")
	if err != nil {
		return nil, err
	}
	limit := 50
	if n, has, err := a.integer("limit"); err != nil {
		return nil, err
	} else if has {
		if n < 1 || n > 50 {
			return nil, argErr("limit: from 1 to 50")
		}
		limit = n
	}
	runs, err := r.routines.Runs(ctx, userID, str(row, "id"), outcome, limit)
	if err != nil {
		return nil, err
	}
	if runs, err = r.runsWhileKeptAway(ctx, userID, runs); err != nil {
		return nil, err
	}
	return map[string]any{"runs": runs}, nil
}

// runItemKeys are the parts of a run record that name or hold items: the task
// or note it ran on, its changes, its Ask AI blocks and proposal, its reason.
var runItemKeys = []string{"task_id", "note_id", "changes", "blocks", "proposal", "reason"}

// runsWhileKeptAway keeps a run record (one run, or a list of them) to counts
// and codes while any project is kept away from AI assistants: a routine runs
// over all the person's data, so its records can name items of a kept-away
// project (agent-project-exclusion).
func (r *Registry) runsWhileKeptAway(ctx context.Context, userID string, v any) (any, error) {
	kept, err := r.userKeptAway(ctx, userID)
	if err != nil || len(kept) == 0 || v == nil {
		return v, err
	}
	b, err := json.Marshal(v)
	if err != nil {
		return nil, err
	}
	var out any
	if err := json.Unmarshal(b, &out); err != nil {
		return nil, err
	}
	strip := func(run any) {
		m, ok := run.(map[string]any)
		if !ok {
			return
		}
		for _, k := range runItemKeys {
			delete(m, k)
		}
		steps, _ := m["steps"].([]any)
		for _, st := range steps {
			if sm, ok := st.(map[string]any); ok {
				delete(sm, "ids")
			}
		}
	}
	if list, ok := out.([]any); ok {
		for _, run := range list {
			strip(run)
		}
	} else {
		strip(out)
	}
	return out, nil
}

func (r *Registry) getRoutineRun(ctx context.Context, userID string, a args) (map[string]any, error) {
	if r.routines == nil {
		return nil, routinesOff()
	}
	ref, err := a.str("routine")
	if err != nil || ref == "" {
		return nil, argErr("routine: the routine's id or name is required")
	}
	runID, err := a.str("run_id")
	if err != nil || runID == "" {
		return nil, argErr("run_id: the run's id is required (see list_routine_runs)")
	}
	row, err := r.findRoutine(ctx, userID, ref)
	if err != nil {
		return nil, err
	}
	run, ok, err := r.routines.Run(ctx, userID, str(row, "id"), runID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, notFound("run", []string{runID})
	}
	if run, err = r.runsWhileKeptAway(ctx, userID, run); err != nil {
		return nil, err
	}
	return map[string]any{"run": run}, nil
}

// RoutinesResource is opentodo://routines.
func (r *Registry) RoutinesResource(ctx context.Context, userID string) (map[string]any, error) {
	res, err := r.listRoutines(ctx, userID, nil)
	if err != nil {
		return nil, err
	}
	return noticed(res), nil
}

// RoutineResource is opentodo://routines/{id}, the same payload as get_routine.
func (r *Registry) RoutineResource(ctx context.Context, userID, id string) (map[string]any, bool, error) {
	rows, err := r.routineRows(ctx, userID)
	if err != nil {
		return nil, false, err
	}
	for _, row := range rows {
		if str(row, "id") == id {
			d, err := r.routineDetail(ctx, userID, row)
			if err != nil {
				return nil, false, err
			}
			return noticed(map[string]any{"routine": d}), true, nil
		}
	}
	return nil, false, nil
}

// ---- write tools ----

func routineResult(tool, id, status string, warnings []ruleval.StepWarning) map[string]any {
	out := result(tool, []map[string]any{{"id": id, "status": status}}, 1)
	if warnings == nil {
		warnings = []ruleval.StepWarning{}
	}
	out["unavailable"] = warnings
	return out
}

// checkRoutineText refuses plain text literals inside steps for an encrypted
// account whose caller cannot encrypt: they are accepted only as ciphertext.
func checkRoutineText(c Caller, raw json.RawMessage) error {
	if !c.Encrypted || c.relayed() || len(raw) == 0 {
		return nil
	}
	steps, err := ruleval.ParseSteps(raw)
	if err != nil {
		return nil // the shape check names it
	}
	var plainText error
	ruleval.Walk(steps, func(s *ruleval.Step) {
		for _, a := range s.In {
			if txt, _, ok := ruleval.TextLiteral(a.Lit); ok && txt != "" && !e2ee.IsEnvelope(txt) && plainText == nil {
				plainText = encryptionErr()
			}
		}
	})
	return plainText
}

func (r *Registry) routineBody(c Caller, a args) (map[string]json.RawMessage, error) {
	body := map[string]json.RawMessage{}
	for _, f := range []string{"trigger", "condition", "steps", "actions"} {
		if !a.present(f) {
			continue
		}
		v := a[f]
		// The value is JSON text (strict tool schemas take no free objects);
		// an object is accepted as well.
		var text string
		if json.Unmarshal(v, &text) == nil {
			if !json.Valid([]byte(text)) {
				return nil, argErr(f + ": must be JSON text")
			}
			v = json.RawMessage(text)
		}
		body[f] = v
	}
	if a.present("name") {
		name, _, err := a.contentText(c, "name", true, 200)
		if err != nil {
			return nil, err
		}
		body["name"] = raw(strings.TrimSpace(name))
	}
	if err := checkRoutineText(c, body["steps"]); err != nil {
		return nil, err
	}
	return body, nil
}

// checkError maps the REST check's refusal onto a tool error.
func checkError(err error) error {
	if te, ok := errors.AsType[*ToolError](err); ok {
		return te
	}
	return &ToolError{Code: "invalid_argument", Message: err.Error()}
}

// refuseAIApply refuses "Apply without asking" on every agent path
// (routines-ai-step D6): only the person turns it on, in the app. A routine an
// agent creates or edits runs its AI steps as proposals.
func refuseAIApply(a args) error {
	if a.present("ai_apply") {
		return toolErr("forbidden_for_agents", "an AI assistant cannot turn on Apply without asking for a routine: its AI results wait as proposals until the person turns it on in the app")
	}
	return nil
}

// sendingKinds are the routine steps that send content off the server: a
// webhook delivery, an email to the account's own address and an email to a
// shared project's members (agent-routine-sends). The legacy actions' webhook
// is the same delivery.
var sendingKinds = map[string]bool{"webhook": true, "email_me": true, "email_members": true}

// sendsOut reports whether a routine's steps or actions send content off the
// server. It reads the JSON itself, not the step parser, so a definition the
// parser would refuse is judged by what it says.
func sendsOut(steps, actions json.RawMessage) bool {
	var found bool
	var walk func(any)
	walk = func(x any) {
		switch t := x.(type) {
		case []any:
			for _, el := range t {
				walk(el)
			}
		case map[string]any:
			if k, ok := t["kind"].(string); ok && sendingKinds[k] {
				found = true
			}
			for _, v := range t {
				walk(v)
			}
		}
	}
	var v any
	if len(steps) > 0 && json.Unmarshal(steps, &v) == nil {
		walk(v)
	}
	var acts map[string]json.RawMessage
	if len(actions) > 0 && json.Unmarshal(actions, &acts) == nil {
		if w, ok := acts["webhook"]; ok && string(w) != "null" {
			found = true
		}
	}
	return found
}

// refuseSending refuses a routine that sends a webhook or an email on every
// agent path that would let it send (agent-routine-sends D1): creating or
// changing one, turning it on and running it. Only the person builds, turns on
// and runs such a routine, in the app; an assistant may still read it, turn it
// off, test it (nothing is sent) and trash it.
func refuseSending(steps, actions json.RawMessage, what string) error {
	if sendsOut(steps, actions) {
		return toolErr("forbidden_for_agents", "an AI assistant cannot "+what+" a routine that sends a webhook or an email (Send a webhook, Email me, Email project members): the person does that in the app")
	}
	return nil
}

func (r *Registry) planCreateRoutine(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if r.routines == nil {
		return Plan{}, routinesOff()
	}
	if err := r.refuseWhileKeptAway(ctx, c.UserID); err != nil {
		return Plan{}, err
	}
	if err := refuseAIApply(a); err != nil {
		return Plan{}, err
	}
	if err := a.only("", "name", "trigger", "condition", "steps", "actions", "enabled", "project", "workspace"); err != nil {
		return Plan{}, err
	}
	body, err := r.routineBody(c, a)
	if err != nil {
		return Plan{}, err
	}
	if err := r.routineWorkspace(ctx, c.UserID, a, body); err != nil {
		return Plan{}, err
	}
	if ref, _ := a.str("project"); ref != "" {
		pid, err := r.projectRef(ctx, c.UserID, ref)
		if err != nil {
			return Plan{}, err
		}
		body["project_id"] = raw(pid)
	}
	enabled := false
	if a.present("enabled") {
		if enabled, err = a.boolean("enabled"); err != nil {
			return Plan{}, err
		}
	}
	for f, v := range map[string]string{"condition": "null", "steps": "null", "actions": "null"} {
		if _, has := body[f]; !has {
			body[f] = json.RawMessage(v)
		}
	}
	if err := refuseSending(body["steps"], body["actions"], "create"); err != nil {
		return Plan{}, err
	}
	warnings, err := r.routines.Check(ctx, c.UserID, body, nil)
	if err != nil {
		return Plan{}, checkError(err)
	}
	id := ids.New()
	now := stamp()
	body["enabled"], body["position"], body["created_at"], body["deleted_at"] = raw(enabled), raw(now), raw(now), nullRaw
	return Plan{Result: routineResult("create_routine", id, "created", warnings), Changes: ChangeSet{{Entity: "rule", EntityID: id, Create: true, Patch: body}}, Count: 1}, nil
}

func (r *Registry) planUpdateRoutine(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if r.routines == nil {
		return Plan{}, routinesOff()
	}
	if err := r.refuseWhileKeptAway(ctx, c.UserID); err != nil {
		return Plan{}, err
	}
	if err := refuseAIApply(a); err != nil {
		return Plan{}, err
	}
	if err := a.only("", "routine", "name", "trigger", "condition", "steps", "actions", "workspace"); err != nil {
		return Plan{}, err
	}
	ref, _ := a.str("routine")
	row, err := r.findRoutine(ctx, c.UserID, ref)
	if err != nil {
		return Plan{}, err
	}
	body, err := r.routineBody(c, a)
	if err != nil {
		return Plan{}, err
	}
	if err := r.routineWorkspace(ctx, c.UserID, a, body); err != nil {
		return Plan{}, err
	}
	if len(body) == 0 {
		return Plan{}, argErr("nothing to change: give name, trigger, condition, steps, actions or workspace")
	}
	// Judged as the routine would be after the change: one that would still
	// send stays the person's to change, whichever part the assistant gives;
	// taking the sending steps out is allowed, since what is left sends nothing.
	steps, actions := row["steps"], row["actions"]
	if v, ok := body["steps"]; ok {
		steps = v
	}
	if v, ok := body["actions"]; ok {
		actions = v
	}
	if err := refuseSending(steps, actions, "change"); err != nil {
		return Plan{}, err
	}
	warnings, err := r.routines.Check(ctx, c.UserID, body, row)
	if err != nil {
		return Plan{}, checkError(err)
	}
	id := str(row, "id")
	return Plan{Result: routineResult("update_routine", id, "updated", warnings), Changes: ChangeSet{{Entity: "rule", EntityID: id, Patch: body}}, Count: 1}, nil
}

func (r *Registry) planSetRoutineEnabled(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "routine", "enabled"); err != nil {
		return Plan{}, err
	}
	ref, _ := a.str("routine")
	row, err := r.findRoutine(ctx, c.UserID, ref)
	if err != nil {
		return Plan{}, err
	}
	if !a.present("enabled") {
		return Plan{}, argErr("enabled: is required (true or false)")
	}
	on, err := a.boolean("enabled")
	if err != nil {
		return Plan{}, err
	}
	if on {
		if err := refuseSending(row["steps"], row["actions"], "turn on"); err != nil {
			return Plan{}, err
		}
		if err := r.refuseWhileKeptAway(ctx, c.UserID); err != nil {
			return Plan{}, err
		}
	}
	id := str(row, "id")
	if (string(row["enabled"]) == "true") == on {
		return Plan{Result: result("set_routine_enabled", []map[string]any{{"id": id, "status": "unchanged"}}, 0)}, nil
	}
	return Plan{Result: result("set_routine_enabled", []map[string]any{{"id": id, "status": "updated"}}, 1),
		Changes: ChangeSet{{Entity: "rule", EntityID: id, Patch: map[string]json.RawMessage{"enabled": raw(on)}}}, Count: 1}, nil
}

func (r *Registry) planTrashRoutine(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "routine"); err != nil {
		return Plan{}, err
	}
	ref, _ := a.str("routine")
	row, err := r.findRoutine(ctx, c.UserID, ref)
	if err != nil {
		return Plan{}, err
	}
	id := str(row, "id")
	return Plan{Result: result("trash_routine", []map[string]any{{"id": id, "status": "trashed"}}, 1),
		Changes: ChangeSet{{Entity: "rule", EntityID: id, Patch: map[string]json.RawMessage{"deleted_at": raw(stamp())}}}, Count: 1}, nil
}

// planRunRoutine plans nothing: the run is the engine's, carried out by
// Call after the gate and the limits (exec); planning never writes.
func (r *Registry) planRunRoutine(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if r.routines == nil {
		return Plan{}, routinesOff()
	}
	if err := r.refuseWhileKeptAway(ctx, c.UserID); err != nil {
		return Plan{}, err
	}
	if err := a.only("", "routine", "task_id", "note_id", "test"); err != nil {
		return Plan{}, err
	}
	ref, _ := a.str("routine")
	row, err := r.findRoutine(ctx, c.UserID, ref)
	if err != nil {
		return Plan{}, err
	}
	taskID, err := a.str("task_id")
	if err != nil {
		return Plan{}, err
	}
	noteID, err := a.str("note_id")
	if err != nil {
		return Plan{}, err
	}
	if taskID != "" && noteID != "" {
		return Plan{}, toolErr("invalid_input", "give task_id or note_id, not both")
	}
	test := false
	if a.present("test") {
		if test, err = a.boolean("test"); err != nil {
			return Plan{}, err
		}
	}
	// A test plans every step and sends nothing, so it stays open to an
	// assistant; a real run of a routine that sends is the person's.
	if !test {
		if err := refuseSending(row["steps"], row["actions"], "run"); err != nil {
			return Plan{}, err
		}
	}
	id := str(row, "id")
	return Plan{Result: map[string]any{}, execWrites: !test, exec: func(ctx context.Context, maxWrites int) (map[string]any, int, error) {
		res, n, err := r.routines.RunNow(ctx, c.UserID, id, taskID, noteID, test, maxWrites)
		if err != nil {
			if te, ok := errors.AsType[*ToolError](err); ok {
				return nil, 0, te
			}
			return nil, 0, toolErr("run_refused", fmt.Sprint(err))
		}
		return res, n, nil
	}}, nil
}

// sharedIDs lists the routines with a project (the run-as person matters for
// those of a shared project).
func sharedIDs(rows []opsync.Entity) []string {
	var out []string
	for _, row := range rows {
		if str(row, "project_id") != "" {
			out = append(out, str(row, "id"))
		}
	}
	return out
}

// projectRef resolves a project id or exact name (ignoring case) among the
// user's live projects (a routine of a project, routines-shared D11).
// routineWorkspace reads the `workspace` argument of create_routine and
// update_routine into rule.workspace_id (routine-conditions D1): a
// workspace's id or exact name, or null for every workspace.
func (r *Registry) routineWorkspace(ctx context.Context, userID string, a args, body map[string]json.RawMessage) error {
	v, ok := a["workspace"]
	if !ok {
		return nil
	}
	if string(v) == "null" {
		body["workspace_id"] = nullRaw
		return nil
	}
	ref, err := a.str("workspace")
	if err != nil || strings.TrimSpace(ref) == "" {
		return argErr("workspace: must be a workspace id or name, or null for every workspace")
	}
	snap := &snapshot{}
	if err := r.loadWorkspaces(ctx, userID, snap); err != nil {
		return err
	}
	id, err := snap.resolveWorkspace("workspace", strings.TrimSpace(ref))
	if err != nil {
		return err
	}
	body["workspace_id"] = raw(id)
	return nil
}

func (r *Registry) projectRef(ctx context.Context, userID, ref string) (string, error) {
	rows, err := r.list(ctx, userID, "project", false)
	if err != nil {
		return "", err
	}
	var byName []string
	for _, row := range rows {
		if str(row, "id") == ref {
			return ref, nil
		}
		if strings.EqualFold(strings.TrimSpace(e2ee.Display(str(row, "name"))), strings.TrimSpace(ref)) {
			byName = append(byName, str(row, "id"))
		}
	}
	switch len(byName) {
	case 1:
		return byName[0], nil
	case 0:
		return "", notFound("project", []string{ref})
	}
	return "", argErr("project: more than one project is named " + ref + "; use its id")
}
