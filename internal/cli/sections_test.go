package cli

import (
	"strings"
	"testing"
)

// `ot section list|add` and --section on `ot add` and `ot edit` (GitHub issue
// 3647): names resolve within the task's project only.
func TestSectionCommands(t *testing.T) {
	h := newHarness(t)
	h.login()
	h.put("project", "prj00001", map[string]any{"name": "Work", "deleted_at": nil})
	h.put("project", "prj00002", map[string]any{"name": "Home", "deleted_at": nil})
	h.put("section", "sec00001", map[string]any{"name": "To do", "project_id": "prj00001", "position": 1, "deleted_at": nil})
	h.put("section", "sec00002", map[string]any{"name": "Garden", "project_id": "prj00002", "position": 1, "deleted_at": nil})
	h.put("section", "sec00003", map[string]any{"name": "Dup", "project_id": "prj00001", "position": 2, "deleted_at": nil})
	h.put("section", "sec00004", map[string]any{"name": "dup", "project_id": "prj00001", "position": 3, "deleted_at": nil})

	out := h.mustRun("section", "list", "--project", "work")
	if !strings.Contains(out, "To do") || strings.Contains(out, "Garden") {
		t.Fatalf("list = %q", out)
	}
	id := strings.TrimSpace(h.mustRun("section", "add", "Testing", "--project", "Work"))
	if got := h.apiJSON("GET", "/api/v1/sections/"+id, nil); got["name"] != "Testing" || got["project_id"] != "prj00001" {
		t.Fatalf("created = %v", got)
	}
	if code, _, errb := h.run("section", "list"); code != ExitUsage || !strings.Contains(errb, "--project") {
		t.Fatalf("no project: exit %d %q", code, errb)
	}

	// The resolved id is in the dry run.
	if dry := h.mustRun("add", "Write tests", "--project", "Work", "--section", "to do", "--dry-run", "--json"); !strings.Contains(dry, `"section_id": "sec00001"`) && !strings.Contains(dry, `"section_id":"sec00001"`) {
		t.Fatalf("dry run = %s", dry)
	}
	h.mustRun("add", "Write tests", "--project", "Work", "--section", "To do")
	tasks := h.apiJSON("GET", "/api/v1/tasks", nil)["tasks"].([]any)
	var tid string
	for _, x := range tasks {
		m := x.(map[string]any)
		if m["title"] == "Write tests" {
			tid = m["id"].(string)
			if m["section_id"] != "sec00001" {
				t.Fatalf("section after add = %v", m["section_id"])
			}
		}
	}
	h.mustRun("edit", tid, "--section", "Testing")
	if got := h.apiJSON("GET", "/api/v1/tasks/"+tid, nil)["section_id"]; got != id {
		t.Fatalf("section after edit = %v", got)
	}
	h.mustRun("edit", tid, "--section", "none")
	if got := h.apiJSON("GET", "/api/v1/tasks/"+tid, nil)["section_id"]; got != nil {
		t.Fatalf("section after none = %v", got)
	}
	// Another project's section, an ambiguous name and the Inbox are refused.
	for _, c := range [][]string{
		{"edit", tid, "--section", "Garden"},
		{"edit", tid, "--section", "dup"},
		{"add", "Loose", "--section", "To do"},
		{"add", "Loose", "--section", "none"},
	} {
		if code, _, errb := h.run(c...); code != ExitUsage {
			t.Fatalf("%v: exit %d %q", c, code, errb)
		}
	}
	// A new project and its section in one edit.
	h.mustRun("edit", tid, "--project", "Home", "--section", "Garden")
	if got := h.apiJSON("GET", "/api/v1/tasks/"+tid, nil); got["section_id"] != "sec00002" || got["project_id"] != "prj00002" {
		t.Fatalf("moved = %v %v", got["project_id"], got["section_id"])
	}
}
