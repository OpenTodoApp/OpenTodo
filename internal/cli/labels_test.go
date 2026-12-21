package cli

import (
	"strings"
	"testing"
)

// `ot label` lists, creates, renames and deletes labels by name or id (#3298,
// cli-label-commands).
func TestLabelCommands(t *testing.T) {
	h := newHarness(t)
	h.login()
	h.put("label", "lbl00001", map[string]any{"name": "errands", "deleted_at": nil})
	h.put("label", "lbl00002", map[string]any{"name": "imported", "deleted_at": nil})

	out := h.mustRun("label", "list")
	if !strings.Contains(out, "errands") || !strings.Contains(out, "imported") {
		t.Fatalf("list = %q", out)
	}
	id := strings.TrimSpace(h.mustRun("label", "add", "@reading"))
	if id == "" {
		t.Fatal("label add printed no id")
	}
	if got := h.apiJSON("GET", "/api/v1/labels/"+id, nil)["name"]; got != "reading" {
		t.Fatalf("created name = %v", got)
	}
	h.mustRun("label", "rename", "Errands", "chores")
	if got := h.apiJSON("GET", "/api/v1/labels/lbl00001", nil)["name"]; got != "chores" {
		t.Fatalf("renamed = %v", got)
	}
	h.mustRun("label", "rm", "lbl00002", "--yes")
	out = h.mustRun("label", "list", "--json")
	if strings.Contains(out, "imported") || !strings.Contains(out, "chores") {
		t.Fatalf("after rm: %s", out)
	}
	if code, _, errb := h.run("label", "rm", "nope", "--yes"); code != ExitUsage || !strings.Contains(errb, "no label") {
		t.Fatalf("unknown label: exit %d %q", code, errb)
	}
}
