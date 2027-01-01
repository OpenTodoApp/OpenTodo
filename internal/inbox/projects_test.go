package inbox

import (
	"encoding/json"
	"os"
	"slices"
	"testing"
)

// TestOutOfAnytimeVectors: the project rule matches the vectors web/src/lib/anytimeProjects.ts reads.
func TestOutOfAnytimeVectors(t *testing.T) {
	raw, err := os.ReadFile("../../web/src/lib/anytimeProjects.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var vs []struct {
		Name     string `json:"name"`
		Projects []struct {
			ID       string `json:"id"`
			ParentID string `json:"parent_id"`
			Out      bool   `json:"out_of_anytime"`
			Deleted  bool   `json:"deleted"`
		} `json:"projects"`
		Out []string `json:"out"`
	}
	if err := json.Unmarshal(raw, &vs); err != nil {
		t.Fatal(err)
	}
	if len(vs) < 6 {
		t.Fatalf("only %d vectors", len(vs))
	}
	for _, v := range vs {
		live := map[string]Project{}
		for _, p := range v.Projects {
			if !p.Deleted {
				live[p.ID] = Project{ParentID: p.ParentID, Out: p.Out}
			}
		}
		got := []string{}
		for id := range live {
			if OutOfAnytime(id, live) {
				got = append(got, id)
			}
		}
		slices.Sort(got)
		if !slices.Equal(got, v.Out) {
			t.Errorf("%s: out = %v, want %v", v.Name, got, v.Out)
		}
	}
}
