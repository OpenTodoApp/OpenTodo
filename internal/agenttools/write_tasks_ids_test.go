package agenttools

import (
	"encoding/json"
	"testing"
)

// create_tasks returns the new task ids in results[].id and in a top-level
// ids array, so callers that look for ids do not have to know results[].
func TestCreateTasksReturnsIDs(t *testing.T) {
	f := newFixture(t)
	out := f.mustCall(agent("u1"), "create_tasks", map[string]any{"items": []any{
		map[string]any{"title": "One"}, map[string]any{"title": "Two"},
	}})
	raw, _ := json.Marshal(out)
	var shape struct {
		IDs     []string `json:"ids"`
		Results []struct {
			ID     string `json:"id"`
			Status string `json:"status"`
		} `json:"results"`
	}
	if err := json.Unmarshal(raw, &shape); err != nil {
		t.Fatal(err)
	}
	if len(shape.IDs) != 2 || len(shape.Results) != 2 {
		t.Fatalf("ids %v, results %v", shape.IDs, shape.Results)
	}
	for i, r := range shape.Results {
		if r.Status != "created" || r.ID == "" || shape.IDs[i] != r.ID {
			t.Fatalf("ids %v != results %v", shape.IDs, shape.Results)
		}
	}
}
