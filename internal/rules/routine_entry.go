package rules

import (
	"context"
	"encoding/json"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/ruleval"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// How a routine run starts: an event or a time trigger through the worker,
// Run now (REST, the palette, the CLI, MCP), a test of a saved routine, a test
// of an unsaved draft (design D7, D8).

// readRule decodes a rule row; ok is false for a rule this server cannot read
// (made by a newer version).
func readRule(row opsync.Entity) (rule, bool) {
	r := rule{ID: row.String("id"), Name: row.String("name"), Enabled: isTrue(row, "enabled"), AIApply: row.String("ai_apply"), AIBudget: AIBudget(row.Number("ai_budget")),
		ProjectID: row.String("project_id"), WorkspaceID: row.String("workspace_id")}
	var err error
	if r.Trigger, err = ruleval.ParseTrigger(row["trigger"]); err != nil {
		return r, false
	}
	if !opsync.IsNull(row["condition"]) {
		if r.Condition, err = ruleval.ParseCondition(row["condition"]); err != nil {
			return r, false
		}
		r.HasCondition = true
	}
	steps, legacy, err := ruleval.ReadRoutine(row["actions"], row["steps"])
	if err != nil {
		return r, false
	}
	if legacy {
		if r.Actions, err = ruleval.ParseActions(row["actions"]); err != nil {
			return r, false
		}
		return r, true
	}
	if _, err := ruleval.Check(steps, r.triggerType()); err != nil {
		return r, false
	}
	r.Steps = steps
	return r, true
}

// triggerValue is the trigger's output for an occurrence: the task, or for a
// schedule the matching open tasks (with a condition; not of archived projects
// or projects in the Trash, routines-find-scope D2) or the firing day.
func (e *Engine) triggerValue(ctx context.Context, w *world, r *rule, taskID string) ruleval.Value {
	if r.Trigger.Kind == ruleval.Webhook {
		return ruleval.Value{Type: ruleval.TDate, Date: w.today}
	}
	if r.Trigger.Kind == ruleval.Schedule {
		if !r.HasCondition {
			return ruleval.Value{Type: ruleval.TDate, Date: w.today}
		}
		var ids []string
		scope := projectScope(w.projectRows)
		for id, t := range w.tasks {
			if opsync.IsNull(t["deleted_at"]) && opsync.IsNull(t["completed_at"]) && ruleval.InFindScope(false, t.String("project_id"), scope, false) && e.matches(ctx, w, r, t) {
				ids = append(ids, id)
			}
		}
		slices.Sort(ids)
		if len(ids) > ruleval.MaxListItems {
			ids = ids[:ruleval.MaxListItems]
		}
		return tasksVal(ids)
	}
	if r.Trigger.IsNote() {
		id, _ := subjectNote(taskID)
		return ruleval.Value{Type: ruleval.TNote, ID: id}
	}
	if taskID == "" {
		return ruleval.Value{Type: ruleval.TTask}
	}
	return taskVal(taskID)
}

// checkSubject checks a manual run's or a test's task or note against the
// routine's trigger and returns the subject the run log keeps: a note
// routine needs a live note of its world, a task routine whose steps read the
// trigger a live task (notes-in-routines).
func (e *Engine) checkSubject(ctx context.Context, w *world, r *rule, taskID, noteID string) (string, error) {
	if r.Trigger.IsNote() {
		if taskID != "" || (noteID == "" && readsTrigger(r.Steps)) {
			return "", ErrNoteRequired
		}
		if noteID == "" {
			return "", nil
		}
		if n, ok := e.worldNotes(ctx, w)[noteID]; !ok || !opsync.IsNull(n["deleted_at"]) {
			return "", ErrNotFound
		}
		return noteSubject(noteID), nil
	}
	if noteID != "" {
		return "", ErrTaskRequired
	}
	if taskID != "" {
		if t, ok := w.tasks[taskID]; !ok || !opsync.IsNull(t["deleted_at"]) {
			return "", ErrNotFound
		}
	} else if readsTrigger(r.Steps) && r.triggerType() == ruleval.TTask {
		return "", ErrTaskRequired
	}
	return taskID, nil
}

// findRule returns one of the user's live rules this server can read.
func (e *Engine) findRule(ctx context.Context, uid, ruleID string) (*rule, error) {
	row, err := e.Sync.Get(ctx, uid, "rule", ruleID)
	if err != nil {
		return nil, err
	}
	if row == nil || row.Deleted() {
		return nil, ErrNotFound
	}
	r, ok := readRule(row)
	if !ok {
		return nil, ErrInvalidDraft
	}
	if r.ProjectID != "" {
		pid, err := e.ruleProject(ctx, ruleID)
		if err != nil {
			return nil, err
		}
		r.Shared = pid != ""
	}
	return &r, nil
}

// memberMayRun refuses a shared routine's Run now or Test below editor
// (routines-shared D4): ErrNotFound for a non-member, ErrForbidden for a viewer.
func (e *Engine) memberMayRun(ctx context.Context, uid string, r *rule) error {
	if !r.Shared {
		return nil
	}
	role, _, err := e.projectRole(ctx, r.ProjectID, uid)
	switch {
	case err != nil:
		return err
	case role == "":
		return ErrNotFound
	case !canEdit(role):
		return ErrForbidden
	}
	return nil
}

// sharedWorld is the world a member's Run now or Test of a shared routine
// reads (routines-shared D4): their own view of the project, refused with
// ErrForbidden below editor.
func (e *Engine) sharedWorld(ctx context.Context, uid string, r *rule, w *world) (*world, error) {
	if !r.Shared {
		return w, nil
	}
	if err := e.memberMayRun(ctx, uid, r); err != nil {
		return nil, err
	}
	if b := w.bound(r.ProjectID); b != nil {
		return b, nil
	}
	return nil, ErrNotFound
}

// asSteps is the rule read as steps: a legacy rule is its one Change tasks step.
func (r *rule) asSteps(actions json.RawMessage) {
	if r.isRoutine() {
		return
	}
	steps, _, err := ruleval.ReadRoutine(actions, nil)
	if err == nil {
		r.Steps = steps
	}
}

// RunNow runs a routine by hand (POST /api/v1/rules/{id}/run, design D7). A
// disabled routine can be run; one the server paused cannot. A routine whose
// steps read the trigger's task needs TaskID. The same RunID answers the
// first run again.
func (e *Engine) RunNow(ctx context.Context, uid string, req RunRequest) (Result, error) {
	if !e.on(ctx) {
		return Result{}, ErrOff
	}
	e.work.Lock()
	defer e.work.Unlock()
	r, err := e.findRule(ctx, uid, req.RuleID)
	if err != nil {
		return Result{}, err
	}
	if err := e.memberMayRun(ctx, uid, r); err != nil {
		return Result{}, err
	}
	if st, _, err := e.Store.State(ctx, r.ID); err != nil {
		return Result{}, err
	} else if st.PausedReason != "" {
		return Result{}, ErrPausedRule
	}
	key := "manual:" + req.RunID
	if prev, err := e.Store.runByKey(ctx, r.ID, key); err != nil {
		return Result{}, err
	} else if prev != "" {
		return e.resultOf(ctx, uid, prev)
	}
	row, _ := e.Sync.Get(ctx, uid, "rule", r.ID)
	r.asSteps(row["actions"])
	w, err := e.load(ctx, uid)
	if err != nil {
		return Result{}, err
	}
	if w, err = e.worldOf(ctx, uid, r, w); err != nil {
		return Result{}, err
	}
	subject, err := e.checkSubject(ctx, w, r, req.TaskID, req.NoteID)
	if err != nil {
		return Result{}, err
	}
	if !req.Test {
		if limit := e.limits.check(uid, e.now()); limit == limitMinute || limit == limitDay {
			return Result{}, ErrRateLimited
		}
	}
	source := req.Source
	if source == "" {
		source = SourceManual
	}
	if req.Test {
		source = SourceTest
	}
	return e.runRoutine(ctx, w, r, runOpts{key: key, runID: req.RunID, source: source, depth: 2, test: req.Test,
		trigger: e.triggerValue(ctx, w, r, subject), taskID: subject, callAI: req.CallAI, device: req.Device, session: req.Session, maxWrites: req.MaxWrites})
}

// Draft is an unsaved routine (POST /api/v1/rules/test).
type Draft struct {
	Trigger   json.RawMessage `json:"trigger"`
	Condition json.RawMessage `json:"condition"`
	Actions   json.RawMessage `json:"actions"`
	Steps     json.RawMessage `json:"steps"`
	TaskID    string          `json:"task_id"`
	// NoteID is the note a note routine's test runs on (notes-in-routines).
	NoteID string `json:"note_id"`
	// CallAI runs the AI steps for real (Test after the estimate,
	// routines-ai-step D11); the live preview never does.
	CallAI bool `json:"call_ai"`
	// ProjectID plans a routine of that project (routines-shared D3).
	ProjectID string `json:"project_id"`
	// WorkspaceID plans a routine of that workspace (routine-conditions D1).
	WorkspaceID string `json:"workspace_id"`
}

// TestRule plans a saved rule's steps on a task (when its steps read one) and
// writes nothing: no run is logged (design D8).
func (e *Engine) TestRule(ctx context.Context, uid, ruleID, taskID, noteID string) (Result, error) {
	r, err := e.findRule(ctx, uid, ruleID)
	if err != nil {
		return Result{}, err
	}
	row, _ := e.Sync.Get(ctx, uid, "rule", r.ID)
	r.asSteps(row["actions"])
	return e.testRule(ctx, uid, r, taskID, noteID, false)
}

// TestDraft plans an unsaved routine and writes nothing.
func (e *Engine) TestDraft(ctx context.Context, uid string, d Draft) (Result, error) {
	row := opsync.Entity{"id": raw(draftID), "name": raw(""), "trigger": d.Trigger, "condition": orNull(d.Condition), "actions": orNull(d.Actions), "steps": orNull(d.Steps)}
	r, ok := readRule(row)
	if !ok {
		return Result{}, ErrInvalidDraft
	}
	if !r.Shared {
		r.WorkspaceID = d.WorkspaceID
	}
	if d.ProjectID != "" {
		if _, shared, err := e.projectRole(ctx, d.ProjectID, uid); err != nil {
			return Result{}, err
		} else if shared {
			r.ProjectID, r.Shared = d.ProjectID, true
		}
	}
	r.asSteps(d.Actions)
	return e.testRule(ctx, uid, &r, d.TaskID, d.NoteID, d.CallAI)
}

func (e *Engine) testRule(ctx context.Context, uid string, r *rule, taskID, noteID string, callAI bool) (Result, error) {
	w, err := e.load(ctx, uid)
	if err != nil {
		return Result{}, err
	}
	if w, err = e.worldOf(ctx, uid, r, w); err != nil {
		return Result{}, err
	}
	subject, err := e.checkSubject(ctx, w, r, taskID, noteID)
	if err != nil {
		return Result{}, err
	}
	return e.runRoutine(ctx, w, r, runOpts{key: "test", runID: "test", source: SourceTest, depth: 2, dry: true,
		trigger: e.triggerValue(ctx, w, r, subject), taskID: subject, callAI: callAI})
}

func orNull(v json.RawMessage) json.RawMessage {
	if len(strings.TrimSpace(string(v))) == 0 {
		return nullJSON
	}
	return v
}
