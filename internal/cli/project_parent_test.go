package cli

import (
	"encoding/json"
	"strings"
	"testing"
)

// TestProjectParent (OpenSpec cli-project-parent): `ot project add --parent`
// creates a sub-project, `ot project edit --parent` moves it under another
// project or, with none, to the top level, and the tree rules are refused
// before any write.
func TestProjectParent(t *testing.T) {
	h := newHarness(t)
	h.login()
	work := strings.TrimSpace(h.mustRun("project", "add", "Work"))
	marketing := strings.TrimSpace(h.mustRun("project", "add", "Marketing"))
	parentOf := func(out string) any {
		t.Helper()
		var p map[string]any
		if err := json.Unmarshal([]byte(out), &p); err != nil {
			t.Fatalf("%v: %s", err, out)
		}
		return p["parent_id"]
	}

	site := h.mustRun("project", "add", "Website redesign", "--parent", "work", "--json")
	if got := parentOf(site); got != work {
		t.Fatalf("add --parent: parent_id %v, want %s", got, work)
	}
	if got := parentOf(h.mustRun("project", "edit", "Website redesign", "--parent", marketing[:8], "--json")); got != marketing {
		t.Fatalf("edit --parent: parent_id %v, want %s", got, marketing)
	}
	// Same parent again: nothing to move, still under Marketing.
	if got := parentOf(h.mustRun("project", "edit", "Website redesign", "--parent", "Marketing", "--json")); got != marketing {
		t.Fatalf("edit to the same parent: parent_id %v", got)
	}
	// A project cannot go under itself or its own sub-project.
	if code, _, stderr := h.run("project", "edit", "Marketing", "--parent", "Website redesign"); code != ExitUsage || !strings.Contains(stderr, "sub-project") {
		t.Fatalf("under its own sub-project: %d %s", code, stderr)
	}
	if code, _, _ := h.run("project", "edit", "Marketing", "--parent", "Marketing"); code != ExitUsage {
		t.Fatalf("its own parent: %d", code)
	}
	if got := parentOf(h.mustRun("project", "edit", "Website redesign", "--parent", "none", "--json")); got != nil {
		t.Fatalf("edit --parent none: parent_id %v", got)
	}

	// An archived parent, an unknown one and add --parent none are refused.
	h.mustRun("project", "archive", "Work")
	if code, _, stderr := h.run("project", "add", "Later", "--parent", "Work"); code != ExitUsage || !strings.Contains(stderr, "archived") {
		t.Fatalf("archived parent: %d %s", code, stderr)
	}
	if code, _, _ := h.run("project", "add", "Later", "--parent", "Nowhere"); code == 0 {
		t.Fatal("unknown parent accepted")
	}
	if code, _, _ := h.run("project", "add", "Later", "--parent", "none"); code != ExitUsage {
		t.Fatalf("add --parent none: %d", code)
	}
}
