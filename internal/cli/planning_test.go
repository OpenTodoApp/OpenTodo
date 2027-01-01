package cli

import (
	"encoding/json"
	"strings"
	"testing"
)

// Planning fields on add, edit and list (OpenSpec change agent-planning-fields,
// cli-client "Add and edit tasks" and "Planning fields in list output").

func TestPlanningFlagsAddEdit(t *testing.T) {
	h := newHarness(t)
	h.seedViews()
	h.login()
	var created map[string]any
	_ = json.Unmarshal([]byte(h.mustRun("add", "Quarterly report", "--start", "monday", "--deadline", "2026-11-06", "--json")), &created)
	if created["start"] != "2026-10-12" || created["deadline"] != "2026-11-06" || created["due"] != nil {
		t.Fatalf("created = %v", created)
	}
	id := created["id"].(string)

	// Park in Someday: the due date is kept and the output says parked.
	if out := h.mustRun("edit", "rent0001", "--start", "someday"); !strings.HasPrefix(out, "parked") {
		t.Fatalf("output %q", out)
	}
	if got := h.task("rent0001"); got["start"] != "someday" || got["due"].(map[string]any)["date"] != "2026-10-08" {
		t.Fatalf("parked = %v", got)
	}
	h.mustRun("edit", id, "--evening")
	if h.task(id)["evening"] != true {
		t.Fatal("evening not set")
	}
	h.mustRun("edit", id, "--evening=false")
	if got := h.task(id); got["evening"] != false || got["deadline"] != "2026-11-06" {
		t.Fatalf("evening cleared = %v", got)
	}

	// Blockers resolve by prefix; ot list --blocked lists the waiting task.
	shelves := strings.TrimSpace(h.mustRun("add", "Install shelves", "--project", "Home", "--blocked-by", "plant"))
	if l := h.task(shelves)["blocked_by"].([]any); len(l) != 1 || l[0] != "plant001" {
		t.Fatalf("blocked_by = %v", l)
	}
	if out := h.mustRun("list", "--blocked"); !strings.Contains(out, "Install shelves") || strings.Contains(out, "Pay rent") || !strings.Contains(out, "waiting") {
		t.Fatalf("blocked list:\n%s", out)
	}
	h.requestLog()
	if code, _, errb := h.run("edit", id, "--blocked-by", "p"); code != ExitServer || !strings.Contains(errb, "ambiguous") {
		t.Fatalf("ambiguous = %d %q", code, errb)
	}
	if w := writesIn(h.requestLog()); len(w) != 0 {
		t.Fatalf("ambiguous blocker wrote: %v", w)
	}

	// Locations: a saved one by name, coordinates, none.
	h.put("place", "gym00001", map[string]any{"name": "Gym", "address": "Via Roma 1", "geo": map[string]any{"lat": 45.07, "lon": 7.68}})
	h.mustRun("edit", id, "--location", "gym")
	if loc := h.task(id)["location"].(map[string]any); loc["place_id"] != "gym00001" || loc["name"] != "Gym" || loc["address"] != "Via Roma 1" || loc["lat"] != 45.07 {
		t.Fatalf("location = %v", loc)
	}
	h.mustRun("edit", id, "--location", "none")
	if h.task(id)["location"] != nil {
		t.Fatal("location not cleared")
	}
	plumber := strings.TrimSpace(h.mustRun("add", "Meet the plumber", "--location", "45.4642,9.1900"))
	if loc := h.task(plumber)["location"].(map[string]any); loc["lat"] != 45.4642 || loc["name"] != nil {
		t.Fatalf("coordinates = %v", loc)
	}
	h.requestLog()
	if code, _, errb := h.run("add", "x", "--location", "Mars base"); code != ExitServer || !strings.Contains(errb, "Mars base") {
		t.Fatalf("unknown location = %d %q", code, errb)
	}
	if w := writesIn(h.requestLog()); len(w) != 0 {
		t.Fatalf("unknown location wrote: %v", w)
	}

	// Invalid words exit 2 before any request.
	for _, args := range [][]string{{"add", "x", "--start", "later"}, {"add", "x", "--deadline", "2026-02-30"}, {"add", "x", "--deadline", "none"}, {"add", "x", "--location", "91,0"}} {
		h.requestLog()
		if code, _, _ := h.run(args...); code != ExitUsage {
			t.Fatalf("%v = %d", args, code)
		}
		if w := writesIn(h.requestLog()); len(w) != 0 {
			t.Fatalf("%v wrote %v", args, w)
		}
	}
}

func TestPlanningListOutput(t *testing.T) {
	h := newHarness(t)
	h.seedViews()
	h.put("task", "idea0001", map[string]any{"title": "Learn the cello", "start": "someday"})
	h.put("task", "tax00001", map[string]any{"title": "Tax return", "deadline": "2026-11-06", "due": map[string]any{"date": "2026-10-20"}})
	h.put("task", "late0001", map[string]any{"title": "Late form", "deadline": "2026-10-01"})
	// A subtask follows its parent out of Anytime (anytime-follows-parent, anytime-follows-dated-parent).
	h.put("task", "strings1", map[string]any{"title": "Buy strings", "parent_id": "idea0001"})
	h.put("task", "receipt1", map[string]any{"title": "Find the receipts", "parent_id": "tax00001"})
	h.login()
	out := h.mustRun("list", "--someday")
	if !strings.Contains(out, "Learn the cello") || !strings.Contains(out, "(someday)") || strings.Contains(out, "Pay rent") {
		t.Fatalf("someday:\n%s", out)
	}
	out = h.mustRun("list")
	header, _, _ := strings.Cut(out, "\n")
	if !strings.Contains(header, " BY ") || !strings.Contains(out, "2026-11-06") || !strings.Contains(out, "2026-10-01 overdue") {
		t.Fatalf("BY column:\n%s", out)
	}
	if out := h.mustRun("list", "--today"); strings.Contains(strings.SplitN(out, "\n", 2)[0], " BY ") {
		t.Fatalf("BY column without a deadline:\n%s", out)
	}
	if out := h.mustRun("list", "--anytime"); !strings.Contains(out, "Read a book") || strings.Contains(out, "Late form") || strings.Contains(out, "Learn the cello") || strings.Contains(out, "Buy strings") || strings.Contains(out, "Find the receipts") {
		t.Fatalf("anytime:\n%s", out)
	}
	if code, _, _ := h.run("list", "--someday", "--today"); code != ExitUsage {
		t.Fatalf("--someday --today = %d", code)
	}
	var list []map[string]any
	_ = json.Unmarshal([]byte(h.mustRun("list", "--someday", "--json")), &list)
	if len(list) != 1 || list[0]["start"] != "someday" {
		t.Fatalf("json = %v", list)
	}
}

// TestAnytimeLeavesOutProject (OpenSpec change keep-project-out-of-anytime): ot
// project edit --no-anytime keeps a project and its sub-projects out of ot list
// --anytime, unless the list names the project; --anytime shows it again.
func TestAnytimeLeavesOutProject(t *testing.T) {
	h := newHarness(t)
	h.put("project", "shop0001", map[string]any{"name": "Shopping"})
	h.put("project", "bake0001", map[string]any{"name": "Bakery", "parent_id": "shop0001"})
	h.put("task", "milk0001", map[string]any{"title": "Buy milk", "project_id": "shop0001"})
	h.put("task", "bred0001", map[string]any{"title": "Buy bread", "project_id": "bake0001"})
	h.put("task", "call0001", map[string]any{"title": "Call Ana"})
	h.login()
	h.mustRun("project", "edit", "Shopping", "--no-anytime")
	if out := h.mustRun("list", "--anytime"); !strings.Contains(out, "Call Ana") || strings.Contains(out, "Buy milk") || strings.Contains(out, "Buy bread") {
		t.Fatalf("anytime:\n%s", out)
	}
	if out := h.mustRun("list", "--anytime", "--project", "Shopping"); !strings.Contains(out, "Buy milk") {
		t.Fatalf("anytime of the project:\n%s", out)
	}
	if code, _, _ := h.run("project", "edit", "Shopping", "--anytime", "--no-anytime"); code != ExitUsage {
		t.Fatalf("--anytime --no-anytime = %d", code)
	}
	h.mustRun("project", "edit", "Shopping", "--anytime")
	if out := h.mustRun("list", "--anytime"); !strings.Contains(out, "Buy milk") || !strings.Contains(out, "Buy bread") {
		t.Fatalf("anytime again:\n%s", out)
	}
}

func TestPlanningFlagsAgentToken(t *testing.T) {
	h := newHarness(t)
	h.seedViews()
	h.enableAgentWrites()
	tokenID, secret := h.apiToken2("agent")
	h.setToken(secret)
	h.mustRun("edit", "rent0001", "--start", "someday", "--deadline", "2026-11-06")
	if got := h.task("rent0001"); got["start"] != "someday" || got["deadline"] != "2026-11-06" {
		t.Fatalf("agent edit = %v", got)
	}
	var n int
	_ = h.db.QueryRow(`SELECT COUNT(*) FROM ops WHERE entity_id = 'rent0001' AND device = ?`, "agent:"+tokenID).Scan(&n)
	if n != 2 {
		t.Fatalf("agent ops = %d", n)
	}
}

// TestPartFlag (OpenSpec change day-parts, cli-client "Part of the day in the
// CLI"): --part writes the part paired with the evening flag, an unknown part
// is a usage error that writes nothing, and --natural follows the account's
// Day parts preference.
func TestPartFlag(t *testing.T) {
	h := newHarness(t)
	h.seedViews()
	h.login()
	id := strings.TrimSpace(h.mustRun("add", "Read", "--evening"))
	h.mustRun("edit", id, "--part", "afternoon")
	if got := h.task(id); got["day_part"] != "afternoon" || got["evening"] != false {
		t.Fatalf("afternoon = %v", got)
	}
	if out := h.mustRun("list", "--json"); !strings.Contains(out, `"day_part": "afternoon"`) && !strings.Contains(out, `"day_part":"afternoon"`) {
		t.Fatalf("list --json lacks day_part:\n%s", out)
	}
	h.mustRun("edit", id, "--part", "evening")
	if got := h.task(id); got["day_part"] != nil || got["evening"] != true {
		t.Fatalf("evening = %v", got)
	}
	h.requestLog()
	if code, _, _ := h.run("add", "Stretch", "--part", "night"); code != ExitUsage {
		t.Fatalf("--part night = %d", code)
	}
	if w := writesIn(h.requestLog()); len(w) != 0 {
		t.Fatalf("--part night wrote %v", w)
	}

	// Off: the words stay in the title. On: tomorrow morning sets the part.
	off := strings.TrimSpace(h.mustRun("add", "Stretch tomorrow morning", "--natural"))
	if got := h.task(off); got["title"] != "Stretch morning" || got["day_part"] != nil {
		t.Fatalf("off = %v", got)
	}
	h.apiJSON("POST", "/api/v1/sync", map[string]any{"device": "seed", "cursor": 0, "ops": []map[string]any{
		{"id": "prefs/day_parts", "entity": "user_prefs", "entityId": "me", "field": "day_parts", "value": "on", "ts": 1, "device": "seed"},
	}})
	on := strings.TrimSpace(h.mustRun("add", "Stretch tomorrow morning", "--natural"))
	if got := h.task(on); got["title"] != "Stretch" || got["day_part"] != "morning" || got["evening"] != false {
		t.Fatalf("on = %v", got)
	}
}
