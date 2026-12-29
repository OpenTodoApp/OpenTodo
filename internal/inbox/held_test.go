package inbox

import (
	"encoding/json"
	"os"
	"testing"
)

// TestHeldBackVectors: the subtask rule matches the vectors web/src/lib/heldBack.ts reads.
func TestHeldBackVectors(t *testing.T) {
	raw, err := os.ReadFile("../../web/src/lib/heldBack.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var vs []struct {
		Name  string `json:"name"`
		Tasks []struct {
			ID          string `json:"id"`
			ParentID    string `json:"parent_id"`
			Due         string `json:"due"`
			Deadline    string `json:"deadline"`
			Start       string `json:"start"`
			Sector      string `json:"sector"`
			CompletedAt *int64 `json:"completed_at"`
			Blocked     bool   `json:"blocked"`
		} `json:"tasks"`
		Task string `json:"task"`
		Held bool   `json:"held"`
	}
	if err := json.Unmarshal(raw, &vs); err != nil {
		t.Fatal(err)
	}
	if len(vs) < 10 {
		t.Fatalf("only %d vectors", len(vs))
	}
	for _, v := range vs {
		byID := map[string]Above{}
		for _, x := range v.Tasks {
			byID[x.ID] = Above{Planned: Planned{Start: x.Start, HasDue: x.Due != "", HasDeadline: x.Deadline != "", Sector: x.Sector, Completed: x.CompletedAt != nil}, ParentID: x.ParentID, Blocked: x.Blocked}
		}
		got := HeldBack(byID[v.Task].ParentID, func(id string) (Above, bool) { a, ok := byID[id]; return a, ok })
		if got != v.Held {
			t.Errorf("%s: HeldBack = %v, want %v", v.Name, got, v.Held)
		}
	}
}
