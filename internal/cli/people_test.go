package cli

import (
	"encoding/json"
	"strings"
	"testing"
)

// people D8: ot people reads, adds, edits, links and deletes through /api/v1/people.
func TestPeopleCommands(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	task := h.apiJSON("POST", "/api/v1/tasks", map[string]any{"title": "Boiler quote"})["id"].(string)
	id := strings.TrimSpace(h.mustRun("people", "add", "Marco Bianchi", "--phone", "+49 30 5550 142", "--about", "Plumber"))
	h.mustRun("people", "edit", "marco bianchi", "--email", "marco@example.com", "--about", "")
	if table := h.mustRun("people"); !strings.Contains(table, "+49 30 5550 142") || !strings.Contains(table, "marco@example.com") {
		t.Fatalf("list = %q", table)
	}
	for _, step := range [][2]string{{"--waiting", "Waiting on them"}, {"--talk", "To talk about"}, {"", "About them"}} {
		flag, group := step[0], step[1]
		args := []string{"people", "link", "Marco Bianchi", "Boiler quote"}
		if flag != "" {
			args = append(args, flag)
		}
		if got := h.mustRun(args...); !strings.Contains(got, group+"\n  "+shortID(task)+"  Boiler quote") || strings.Count(got, "Boiler") != 1 {
			t.Fatalf("link %s = %q", flag, got)
		}
	}
	h.mustRun("people", "link", id, task, "--waiting", "--dry-run")
	var detail struct {
		Person map[string]any              `json:"person"`
		Open   map[string][]map[string]any `json:"open_tasks"`
	}
	if err := json.Unmarshal([]byte(h.mustRun("people", "show", "Marco", "Bianchi", "--json")), &detail); err != nil {
		t.Fatal(err)
	}
	if detail.Person["about"] != "" || len(detail.Open["about"]) != 1 || len(detail.Open["waiting"]) != 0 {
		t.Fatalf("show = %+v", detail)
	}
	if got := h.mustRun("people", "unlink", id, task); strings.Contains(got, "Boiler") {
		t.Fatalf("unlink = %q", got)
	}
	h.mustRun("people", "add", "marco bianchi")
	for _, args := range [][]string{{"people", "show", "Marco Bianchi"}, {"people", "show", "Nobody"}, {"people", "edit", id}, {"people", "add"}, {"people", "link", id, task, "--waiting", "--talk"}, {"people", "nope"}} {
		if code, _, _ := h.run(args...); code != ExitUsage {
			t.Errorf("%v: exit %d", args, code)
		}
	}
	h.mustRun("people", "delete", id, "--yes")
	if table := h.mustRun("people"); strings.Contains(table, shortID(id)) {
		t.Fatalf("after delete = %q", table)
	}
}
