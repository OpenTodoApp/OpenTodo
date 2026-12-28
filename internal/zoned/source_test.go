package zoned

import (
	"encoding/json"
	"os"
	"testing"
)

// TestReminderSourceVectors: the rule matches the vectors web/src/lib/reminderSource.ts reads.
func TestReminderSourceVectors(t *testing.T) {
	raw, err := os.ReadFile("../../web/src/lib/reminderSource.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var vs []struct {
		Name  string `json:"name"`
		Tasks []struct {
			ID       string `json:"id"`
			ParentID string `json:"parent_id"`
			Due      string `json:"due"`
			Deadline string `json:"deadline"`
		} `json:"tasks"`
		Task   string  `json:"task"`
		Kind   string  `json:"kind"`
		Source *string `json:"source"`
	}
	if err := json.Unmarshal(raw, &vs); err != nil {
		t.Fatal(err)
	}
	if len(vs) < 10 {
		t.Fatalf("only %d vectors", len(vs))
	}
	for _, v := range vs {
		byID := map[string]Dated{}
		ids := map[string]string{}
		for _, x := range v.Tasks {
			d := Dated{ParentID: x.ParentID, Due: json.RawMessage("null"), Deadline: json.RawMessage("null")}
			if x.Due != "" {
				d.Due = json.RawMessage(`{"date":"` + x.Due + `"}`)
			}
			if x.Deadline != "" {
				d.Deadline = json.RawMessage(`"` + x.Deadline + `"`)
			}
			byID[x.ID] = d
			ids[string(d.Due)+"|"+string(d.Deadline)+"|"+d.ParentID] = x.ID
		}
		got, found := ReminderSource(v.Task, v.Kind, func(id string) (Dated, bool) { d, ok := byID[id]; return d, ok })
		var gotID *string
		if found {
			id := ids[string(got.Due)+"|"+string(got.Deadline)+"|"+got.ParentID]
			gotID = &id
		}
		if (gotID == nil) != (v.Source == nil) || (gotID != nil && *gotID != *v.Source) {
			t.Errorf("%s: source = %v, want %v", v.Name, gotID, v.Source)
		}
	}
}
