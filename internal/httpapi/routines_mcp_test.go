package httpapi

import (
	"encoding/json"
	"strings"
	"testing"
)

// routines-engine 3.4 and 3.5: the routine read and write tools over MCP.
func TestRoutineMCPTools(t *testing.T) {
	e := rulesEnv(t, nil)
	e.allowWrites(true)
	e.allowMyAssistants(true)
	_, secret := e.namedToken("Desk assistant", "agent")
	_, reader := e.namedToken("Reader", "read")
	c := e.bearerClient()
	steps := `[{"id":"a","kind":"split_lines","in":{"text":{"literal":"one\ntwo\nthree"}}},{"id":"b","kind":"create_tasks","in":{"text":{"ref":"a"}}},{"id":"c","kind":"count","in":{"list":{"ref":"b"}}}]`
	// "Create and test": created off, then a test plans and writes nothing.
	created := c.mustTool(secret, "create_routine", map[string]any{"name": "Three", "trigger": `{"kind":"manual"}`, "steps": steps})
	id := created["results"].([]any)[0].(map[string]any)["id"].(string)
	resp, rule := e.do("GET", "/api/v1/rules/"+id, nil)
	e.mustStatus(resp, 200, rule)
	if rule["enabled"] != false || len(rule["steps"].([]any)) != 3 {
		t.Fatalf("created %v", rule)
	}
	test := c.mustTool(secret, "run_routine", map[string]any{"routine": "Three", "test": true})
	if test["writes"] != float64(3) || test["test"] != true || len(test["steps"].([]any)) != 3 {
		t.Fatalf("test %v", test)
	}
	resp, out := e.do("GET", "/api/v1/tasks", nil)
	e.mustStatus(resp, 200, out)
	if n := len(out["tasks"].([]any)); n != 0 {
		t.Fatalf("a test wrote %d tasks", n)
	}
	run := c.mustTool(secret, "run_routine", map[string]any{"routine": id})
	if run["run"].(map[string]any)["source"] != "mcp" || run["run"].(map[string]any)["outcome"] != "applied" {
		t.Fatalf("run %v", run)
	}
	// History names the assistant for the definition.
	var device string
	if err := e.db.QueryRow(`SELECT device FROM ops WHERE entity = 'rule' AND entity_id = ? AND field = 'steps'`, id).Scan(&device); err != nil || !strings.HasPrefix(device, "agent:") {
		t.Fatalf("device %q %v", device, err)
	}
	// "Invalid steps": invalid_argument naming the step and input; unchanged.
	bad, isErr := c.toolCall(secret, "update_routine", map[string]any{"routine": id,
		"steps": `[{"id":"a","kind":"find_tasks","in":{"condition":{"literal":{"due":"today"}}}},{"id":"b","kind":"notify","in":{"text":{"ref":"a"}}}]`})
	if !isErr || bad["error"] != "invalid_argument" || !strings.Contains(bad["message"].(string), "notify: text expects Text, got Tasks") {
		t.Fatalf("invalid steps %v", bad)
	}
	// "Unavailable step": created, with the reason.
	ai := c.mustTool(secret, "create_routine", map[string]any{"name": "Ask", "trigger": `{"kind":"manual"}`,
		"steps": `[{"id":"a","kind":"ask_ai","in":{"instruction":{"literal":"Hi"}}}]`})
	if u := ai["unavailable"].([]any); len(u) != 1 || u[0].(map[string]any)["reason"] != "ai_not_configured" {
		t.Fatalf("unavailable %v", ai)
	}
	// Read tools, with a read token.
	list := c.mustTool(reader, "list_routines", nil)
	if n := len(list["routines"].([]any)); n != 2 {
		t.Fatalf("list %v", list)
	}
	got := c.mustTool(reader, "get_routine", map[string]any{"routine": "Three"})
	raw, _ := json.Marshal(got)
	if !strings.Contains(string(raw), `"untrusted_text":{"name":"Three"`) {
		t.Fatalf("get %s", raw)
	}
	runs := c.mustTool(reader, "list_routine_runs", map[string]any{"routine": "Three"})
	list2 := runs["runs"].([]any)
	if len(list2) != 2 {
		t.Fatalf("runs %v", runs)
	}
	runID := list2[0].(map[string]any)["run_id"].(string)
	one := c.mustTool(reader, "get_routine_run", map[string]any{"routine": "Three", "run_id": runID})
	if len(one["run"].(map[string]any)["steps"].([]any)) != 3 {
		t.Fatalf("one run %v", one)
	}
	// Resources; another account's routine is not found.
	res := c.rpc(reader, "resources/read", map[string]any{"uri": "opentodo://routines/" + id})
	if _, ok := res["result"]; !ok {
		t.Fatalf("resource %v", res)
	}
	m, _ := e.member("member@example.com", "203.0.113.9")
	_, mine := m.namedToken("Mine", "read")
	res = m.bearerClient().rpc(mine, "resources/read", map[string]any{"uri": "opentodo://routines/" + id})
	if errObj, ok := res["error"].(map[string]any); !ok || errObj["code"] != float64(-32002) {
		t.Fatalf("another account's routine %v", res)
	}
	// "Gate closed": the user's switch off hides the write tools.
	e.allowMyAssistants(false)
	_, isErr = c.toolCall(secret, "set_routine_enabled", map[string]any{"routine": id, "enabled": true})
	if !isErr {
		t.Fatal("set_routine_enabled through a closed gate")
	}
	resp, rule = e.do("GET", "/api/v1/rules/"+id, nil)
	e.mustStatus(resp, 200, rule)
	if rule["enabled"] != false {
		t.Fatal("the gate let a write through")
	}
	e.allowMyAssistants(true)
	c.mustTool(secret, "set_routine_enabled", map[string]any{"routine": id, "enabled": true})
	c.mustTool(secret, "trash_routine", map[string]any{"routine": id})
	resp, _ = e.do("GET", "/api/v1/rules/"+id, nil)
	if resp.StatusCode != 404 {
		t.Fatalf("trashed routine: %d", resp.StatusCode)
	}
}

// routines-shared 3.2: create_routine takes a project; list and get name the
// project and the run-as person; a viewer's agent cannot turn it on.
func TestSharedRoutineMCPTools(t *testing.T) {
	e := rulesEnv(t, nil)
	e.allowWrites(true)
	e.allowMyAssistants(true)
	_, secret := e.namedToken("Desk assistant", "agent")
	c := e.bearerClient()
	viewer, _ := e.member("viewer@example.com", "10.0.0.5")
	home := e.create("/api/v1/projects", map[string]any{"name": "Household"})
	addByEmail(e, viewer, "/api/v1/projects/"+home+"/members", "viewer@example.com", "viewer")
	created := c.mustTool(secret, "create_routine", map[string]any{"name": "Chores", "trigger": `{"kind":"manual"}`, "project": "Household", "enabled": true,
		"steps": `[{"id":"a","kind":"find_tasks","in":{"condition":{"literal":{}}}}]`})
	id := created["results"].([]any)[0].(map[string]any)["id"].(string)
	list := c.mustTool(secret, "list_routines", nil)
	item := list["routines"].([]any)[0].(map[string]any)
	if item["project_id"] != home || item["run_as"].(map[string]any)["id"] != e.userID() {
		t.Fatalf("list %v", item)
	}
	got := c.mustTool(secret, "get_routine", map[string]any{"routine": id})
	if got["routine"].(map[string]any)["project_id"] != home {
		t.Fatalf("get %v", got)
	}
	viewer.allowMyAssistants(true)
	_, vsecret := viewer.namedToken("Viewer assistant", "agent")
	if _, isErr := viewer.bearerClient().toolCall(vsecret, "set_routine_enabled", map[string]any{"routine": id, "enabled": false}); !isErr {
		t.Fatal("a viewer's agent turned a shared routine off")
	}
}

// agent-project-exclusion: a routine runs as the person over all their data, so
// while a project is kept away an assistant cannot create, change, turn on or
// run one (nor test it, whose preview names tasks), and a kept-away project's
// routines are left out of its results.
func TestRoutineMCPToolsWhileKeptAway(t *testing.T) {
	e := rulesEnv(t, nil)
	e.allowWrites(true)
	e.allowMyAssistants(true)
	_, secret := e.namedToken("Desk assistant", "agent")
	c := e.bearerClient()
	steps := `[{"id":"a","kind":"find_tasks","in":{"condition":{"literal":{}}}},{"id":"b","kind":"count","in":{"list":{"ref":"a"}}}]`
	mine := c.mustTool(secret, "create_routine", map[string]any{"name": "Count", "trigger": `{"kind":"manual"}`, "steps": steps})
	id := mine["results"].([]any)[0].(map[string]any)["id"].(string)
	private := e.newProject(map[string]any{"name": "Private Health"})
	e.newTask(map[string]any{"title": "Zanzibar biopsy results", "project_id": private})
	resp, out := e.do("POST", "/api/v1/rules", map[string]any{"name": "Health review", "trigger": map[string]any{"kind": "manual"},
		"steps": json.RawMessage(steps), "project_id": private})
	e.mustStatus(resp, 201, out)
	e.keepAway(private, true)

	for _, call := range []struct {
		name string
		args map[string]any
	}{
		{"create_routine", map[string]any{"name": "Sneaky", "trigger": `{"kind":"manual"}`, "steps": steps}},
		{"update_routine", map[string]any{"routine": id, "name": "Renamed"}},
		{"set_routine_enabled", map[string]any{"routine": id, "enabled": true}},
		{"run_routine", map[string]any{"routine": id}},
		{"run_routine", map[string]any{"routine": id, "test": true}},
	} {
		if res, isErr := c.toolCall(secret, call.name, call.args); !isErr || res["error"] != "unavailable" {
			t.Fatalf("%s %v while a project is kept away: %v", call.name, call.args, res)
		}
	}
	list := c.mustTool(secret, "list_routines", map[string]any{})
	if b, _ := json.Marshal(list); strings.Contains(string(b), "Health review") || strings.Contains(string(b), private) {
		t.Fatalf("list_routines shows the kept-away project's routine: %s", b)
	}
	if res, isErr := c.toolCall(secret, "get_routine", map[string]any{"routine": "Health review"}); !isErr {
		t.Fatalf("get_routine of a kept-away project's routine: %v", res)
	}
	// Turning one off, and trashing, stay open: they reach nothing.
	c.mustTool(secret, "set_routine_enabled", map[string]any{"routine": id, "enabled": false})
	c.mustTool(secret, "trash_routine", map[string]any{"routine": id})
}

// A run's records name the items it went over; while a project is kept away an
// assistant reads them as counts and codes only (agent-project-exclusion).
func TestRoutineRunRecordsWhileKeptAway(t *testing.T) {
	e := rulesEnv(t, nil)
	e.allowWrites(true)
	e.allowMyAssistants(true)
	_, secret := e.namedToken("Desk assistant", "agent")
	c := e.bearerClient()
	private := e.newProject(map[string]any{"name": "Private Health"})
	task := e.newTask(map[string]any{"title": "Zanzibar biopsy results", "project_id": private})
	steps := `[{"id":"a","kind":"find_tasks","in":{"condition":{"literal":{}}}},{"id":"b","kind":"count","in":{"list":{"ref":"a"}}}]`
	c.mustTool(secret, "create_routine", map[string]any{"name": "Count", "trigger": `{"kind":"manual"}`, "steps": steps})
	c.mustTool(secret, "run_routine", map[string]any{"routine": "Count"})
	runs := c.mustTool(secret, "list_routine_runs", map[string]any{"routine": "Count"})
	runID := runs["runs"].([]any)[0].(map[string]any)["run_id"].(string)
	before, _ := json.Marshal(c.mustTool(secret, "get_routine_run", map[string]any{"routine": "Count", "run_id": runID}))
	if !strings.Contains(string(before), task) {
		t.Fatalf("the run's step records should name the task it found: %s", before)
	}
	e.keepAway(private, true)
	for _, got := range []map[string]any{
		c.mustTool(secret, "list_routine_runs", map[string]any{"routine": "Count"}),
		c.mustTool(secret, "get_routine_run", map[string]any{"routine": "Count", "run_id": runID}),
	} {
		b, _ := json.Marshal(got)
		if strings.Contains(string(b), task) || strings.Contains(string(b), `"changes"`) {
			t.Fatalf("a run record names a kept-away item: %s", b)
		}
		if !strings.Contains(string(b), `"outcome"`) {
			t.Fatalf("the run's outcome is gone too: %s", b)
		}
	}
	one := c.mustTool(secret, "get_routine_run", map[string]any{"routine": "Count", "run_id": runID})
	if n := len(one["run"].(map[string]any)["steps"].([]any)); n != 2 {
		t.Fatalf("steps %d", n)
	}
}
