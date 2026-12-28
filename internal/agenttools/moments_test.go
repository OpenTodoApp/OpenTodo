package agenttools

import (
	"testing"
	"time"
)

// people-diary D3: moments follow the people switch (TestPeopleToolsGate), and
// one with somebody hidden or deleted is in no answer, whoever else was there.
func TestMomentTools(t *testing.T) {
	f := newFixture(t)
	c := withPeople(agent("u1"))
	for id, row := range map[string]map[string]any{"giulia": {"name": "Giulia"}, "marta": {"name": "Marta", "private": true}, "gone": {"name": "Tom", "deleted_at": 5}} {
		f.put("u1", "person", id, row)
	}
	f.put("u2", "person", "theirs", map[string]any{"name": "Ben"})
	for id, row := range map[string]map[string]any{
		"old":    {"date": "2025-12-28", "text": "Snow", "person_ids": []string{"giulia"}},
		"new":    {"date": "2026-01-02", "text": "Tomatoes", "kind": "call", "person_ids": []string{"giulia"}},
		"secret": {"date": "2026-01-03", "text": "Both", "person_ids": []string{"giulia", "marta"}},
		"nobody": {"date": "2026-01-05", "text": "Nobody", "person_ids": []string{}},
		"ghost":  {"date": "2026-01-04", "text": "Ghost", "person_ids": []string{"giulia", "gone"}},
	} {
		f.put("u1", "moment", id, row)
	}
	ids := func(a map[string]any) string {
		t.Helper()
		out := ""
		for _, m := range f.mustCall(c, "list_moments", a)["moments"].([]momentOut) {
			out += m.ID + " "
		}
		return out
	}
	for want, a := range map[string]map[string]any{"new old ": {"person_id": "giulia"}, "new ": {"from": "2026-01-01"}, "old ": {"to": "2026-01-01"}} {
		if got := ids(a); got != want {
			t.Errorf("%v = %q, want %q", a, got, want)
		}
	}
	for _, who := range []string{"marta", "gone", "theirs"} {
		if _, err := f.call(c, "list_moments", map[string]any{"person_id": who}); codeOf(err) != "not_found" {
			t.Errorf("list with %s = %v", who, err)
		}
		if _, err := f.call(c, "create_moment", map[string]any{"date": "2026-01-01", "person_ids": []string{"giulia", who}}); codeOf(err) != "not_found" {
			t.Errorf("create with %s = %v", who, err)
		}
	}
	for name, a := range map[string]map[string]any{
		"nobody": {"date": "2026-01-01", "person_ids": []string{}}, "no day": {"person_ids": []string{"giulia"}},
		"future": {"date": time.Now().AddDate(1, 0, 0).Format(time.DateOnly), "person_ids": []string{"giulia"}},
		"kind":   {"date": "2026-01-01", "person_ids": []string{"giulia"}, "kind": "fax"},
	} {
		if _, err := f.call(c, "create_moment", a); err == nil {
			t.Errorf("%s was kept", name)
		}
	}
}

// A retry returns the moment its first call made, never one deleted or hidden since.
func TestCreateMomentRetry(t *testing.T) {
	for name, gone := range map[string][2]any{"hidden": {"person", map[string]any{"private": true}}, "deleted": {"moment", map[string]any{"deleted_at": 5}}} {
		f := newFixture(t)
		c := withPeople(agent("u1"))
		f.put("u1", "person", "giulia", map[string]any{"name": "Giulia"})
		a := map[string]any{"date": "2026-01-01", "person_ids": []string{"giulia"}, "text": " Lunch ", "client_request_id": "r1"}
		id := f.mustCall(c, "create_moment", a)["results"].([]map[string]any)[0]["id"].(string)
		if m, _ := f.sync.Get(t.Context(), "u1", "moment", id); m.String("text") != "Lunch" || m.String("kind") != "together" {
			t.Fatalf("moment = %v", m)
		}
		if again := f.mustCall(c, "create_moment", a)["results"].([]map[string]any)[0]; again["status"] != "exists" || again["id"] != id {
			t.Fatalf("again = %v", again)
		}
		f.later()
		entity, target := gone[0].(string), "giulia"
		if entity == "moment" {
			target = id
		}
		f.put("u1", entity, target, gone[1].(map[string]any))
		n := f.opsOn("moment")
		if _, err := f.call(c, "create_moment", a); codeOf(err) != "not_found" || f.opsOn("moment") != n {
			t.Errorf("%s: %v, %d ops then %d", name, err, n, f.opsOn("moment"))
		}
	}
}
