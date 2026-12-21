package agenttools

import (
	"encoding/json"
	"errors"
	"fmt"
	"testing"
)

// list_projects is paged like list_tasks: projects past the first 200 stay
// reachable with limit and cursor.
func TestListProjectsPaged(t *testing.T) {
	f := newFixture(t)
	for i := 0; i < 205; i++ {
		f.put("u1", "project", fmt.Sprintf("p%03d", i), map[string]any{"name": fmt.Sprintf("Project %03d", i), "position": i})
	}
	c := Caller{UserID: "u1", Scope: "read"}
	seen := map[string]bool{}
	cursor := ""
	pages := 0
	for {
		a := map[string]any{"limit": 100}
		if cursor != "" {
			a["cursor"] = cursor
		}
		out := f.mustCall(c, "list_projects", a)
		pages++
		raw, _ := json.Marshal(out["projects"])
		var ps []struct {
			ID string `json:"id"`
		}
		if err := json.Unmarshal(raw, &ps); err != nil {
			t.Fatal(err)
		}
		for _, p := range ps {
			if seen[p.ID] {
				t.Fatalf("project %s on two pages", p.ID)
			}
			seen[p.ID] = true
		}
		next, _ := out["next_cursor"].(string)
		if pages == 1 {
			if len(ps) != 100 || next == "" || out["truncated"] != true {
				t.Fatalf("first page: %d items, next %q, truncated %v", len(ps), next, out["truncated"])
			}
		}
		if next == "" {
			if len(ps) != 5 {
				t.Fatalf("last page has %d items, want 5", len(ps))
			}
			break
		}
		cursor = next
	}
	if pages != 3 || len(seen) != 205 {
		t.Fatalf("pages %d, projects %d; want 3 and 205", pages, len(seen))
	}
	// The resource stays unpaged, holding the first 200 and the truncated flag.
	res, err := f.reg.ProjectsResource(t.Context(), "u1")
	if err != nil {
		t.Fatal(err)
	}
	if _, has := res["next_cursor"]; has || res["truncated"] != true {
		t.Fatalf("resource: next_cursor %v, truncated %v", res["next_cursor"], res["truncated"])
	}
	if raw, _ := json.Marshal(res["projects"]); len(raw) == 0 {
		t.Fatal("resource projects empty")
	}
}

// list_sections lists one project's live sections in board order.
func TestListSections(t *testing.T) {
	f := newFixture(t)
	f.put("u1", "project", "p1", map[string]any{"name": "Website", "position": 1})
	f.put("u1", "section", "doing", map[string]any{"name": "In progress", "project_id": "p1", "position": 2})
	f.put("u1", "section", "todo", map[string]any{"name": "To do", "project_id": "p1", "position": 1})
	f.put("u1", "section", "gone", map[string]any{"name": "Old", "project_id": "p1", "position": 3, "deleted_at": 9})
	c := Caller{UserID: "u1", Scope: "read"}
	out := f.mustCall(c, "list_sections", map[string]any{"project_id": "p1"})
	raw, _ := json.Marshal(out["sections"])
	var secs []struct {
		ID        string `json:"id"`
		FlowMode  string `json:"flow_mode"`
		Untrusted struct {
			Name string `json:"name"`
		} `json:"untrusted_text"`
	}
	if err := json.Unmarshal(raw, &secs); err != nil {
		t.Fatal(err)
	}
	if len(secs) != 2 || secs[0].ID != "todo" || secs[1].ID != "doing" || secs[1].Untrusted.Name != "In progress" {
		t.Fatalf("sections = %s", raw)
	}
	var te *ToolError
	if _, err := f.call(c, "list_sections", map[string]any{"project_id": "nope"}); !errors.As(err, &te) || te.Code != "not_found" {
		t.Fatalf("unknown project: %v", err)
	}
	if _, err := f.call(c, "list_sections", map[string]any{}); err == nil {
		t.Fatal("project_id was not required")
	}
}
