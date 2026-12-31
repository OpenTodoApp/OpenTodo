package rules

import (
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/ruleval"
)

// notAStep lists the registry's write tools no step names, with the reason
// (routines-engine 2.2): a new write tool fails this test until it is a step
// or listed here.
var notAStep = map[string]string{
	"create_view":           "saved views are made by a person or an assistant, not on every run of a routine (mcp-views)",
	"update_view":           "as create_view",
	"create_objective":      "objectives, frames and slots are planned by a person or an assistant through MCP, not by a routine (mcp-plan-writes D1)",
	"update_objective":      "as create_objective",
	"trash_objective":       "as create_objective",
	"create_frame":          "as create_objective",
	"update_frame":          "as create_objective",
	"trash_frame":           "as create_objective",
	"create_slot":           "as create_objective",
	"update_slot":           "as create_objective",
	"trash_slot":            "as create_objective",
	"reply_to_note_thread":  "answers a person's comment on a note's passage; a routine has no answer to give (agent-note-comments)",
	"resolve_note_threads":  "as reply_to_note_thread",
	"undo_write":            "takes back an assistant's own write call by its write_id; a routine has none (mcp-undo-write)",
	"add_reminders":         "reminders follow a task's due; a routine changes the due",
	"update_calendar_event": "an event of a connected calendar is server data, changed by a person or an assistant, never by a routine (calendar-event-edits D8)",
	"remove_reminders":      "as add_reminders",
	"update_reminders":      "as add_reminders",
	"archive_projects":      "used by Update project (archived)",
	"complete_tasks":        "Change tasks completes through the rule planner",
	"reopen_tasks":          "Change tasks reopens through the rule planner",
	"move_tasks":            "Change tasks moves through the rule planner (section and project)",
	"schedule_tasks":        "Change tasks dates through the rule planner",
	"trash_tasks":           "Change tasks moves to the Trash (set.trash)",
	"create_note":           "routines act on task and project notes, not standalone notes (notes-overview)",
	"update_note":           "as create_note",
	"trash_note":            "as create_note",
	"note_to_task":          "as create_note",
	"log_time":              "a routine starts and stops the timer; past time is the person's own record",
	"update_time_entries":   "as log_time",
	"reorder_sections":      "order is a person's arrangement, not an automation",
	"update_sections":       "as reorder_sections",
	"update_labels":         "labels are created by Create labels; renaming is the person's",
	"set_today_focus":       "Set today's focus (set_focus) runs the same rule, ruleval.PlanSetFocus, in the engine",
	// No routine step creates, edits, enables or runs a routine (design D11).
	"create_routine":      "a routine never makes routines",
	"update_routine":      "a routine never edits routines",
	"set_routine_enabled": "a routine never switches routines",
	"run_routine":         "a routine never runs routines",
	"trash_routine":       "a routine never deletes routines",
}

func TestEveryToolStepNamesARegistryTool(t *testing.T) {
	reg := agenttools.New(nil, agenttools.Options{})
	caller := agenttools.Caller{UserID: "u", Scope: agenttools.ScopeAgent, OwnerAllowsWrites: true, UserAllowsWrites: true}
	writes := map[string]bool{}
	for _, d := range reg.Definitions(caller) {
		if d.Kind == agenttools.KindWrite {
			writes[d.Name] = true
		}
	}
	steps := map[string]bool{}
	for _, k := range ruleval.Steps {
		if k.Tool == "" {
			continue
		}
		if !writes[k.Tool] {
			t.Errorf("step %s names %s, which is not a registry write tool", k.Kind, k.Tool)
		}
		steps[k.Tool] = true
	}
	for name := range writes {
		if !steps[name] && notAStep[name] == "" {
			t.Errorf("write tool %s is neither a step nor listed in notAStep with a reason", name)
		}
	}
	for name := range notAStep {
		if !writes[name] {
			t.Errorf("notAStep lists %s, which is not a write tool", name)
		}
	}
}
