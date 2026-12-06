package recurrence

import (
	"encoding/json"
	"os"
	"testing"
)

// TestLatestVectors runs the "latest" cases shared with web/src/lib/recurrence.test.ts
// (OpenSpec change missed-occurrence-reminders).
func TestLatestVectors(t *testing.T) {
	raw, err := os.ReadFile(vectorsPath)
	if err != nil {
		t.Fatal(err)
	}
	var v struct {
		Latest []struct {
			Name, Rule, Due, Target string
			Expected                *string
		} `json:"latest"`
	}
	if err := json.Unmarshal(raw, &v); err != nil {
		t.Fatal(err)
	}
	if len(v.Latest) < 10 {
		t.Fatalf("latest vectors look truncated: %d", len(v.Latest))
	}
	for _, c := range v.Latest {
		r, err := Parse(c.Rule)
		if err != nil {
			t.Fatalf("%s: %v", c.Name, err)
		}
		got, ok := r.Latest(c.Due, c.Target)
		switch {
		case c.Expected == nil && ok:
			t.Errorf("%s: got %s, want none", c.Name, got)
		case c.Expected != nil && (!ok || got != *c.Expected):
			t.Errorf("%s: got %q (%v), want %s", c.Name, got, ok, *c.Expected)
		}
	}
}
