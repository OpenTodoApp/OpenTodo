package webhook

import (
	"encoding/json"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// payloads reads the stored bodies of a webhook's deliveries, oldest first.
func (h *harness) payloads(webhookID string) []map[string]json.RawMessage {
	h.t.Helper()
	rows, err := h.db.Query(`SELECT payload FROM webhook_deliveries WHERE webhook_id = ? ORDER BY created_at, rowid`, webhookID)
	if err != nil {
		h.t.Fatal(err)
	}
	defer rows.Close()
	var out []map[string]json.RawMessage
	for rows.Next() {
		var raw string
		if err := rows.Scan(&raw); err != nil {
			h.t.Fatal(err)
		}
		var p map[string]json.RawMessage
		if err := json.Unmarshal([]byte(raw), &p); err != nil {
			h.t.Fatal(err)
		}
		out = append(out, p)
	}
	return out
}

// A delivery names who made the change (webhook-actor): their id and display
// name, the email without a name; a routine's change has a null actor.
func TestPayloadNamesTheActor(t *testing.T) {
	h := newHarness(t)
	if _, err := h.db.Exec(`UPDATE users SET name = 'Alice' WHERE id = 'u1'`); err != nil {
		t.Fatal(err)
	}
	rcv := newReceiver(t, 200)
	w := h.create("u1", rcv.srv.URL, []string{"task.created", "task.updated"}, nil)
	h.apply("u1", setOp("task", "t1", "created_at", `1`))
	rule := setOp("task", "t1", "title", `"by a routine"`)
	rule.Device = opsync.RuleDevicePrefix + "r1"
	h.apply("u1", rule)
	got := h.payloads(w.ID)
	if len(got) != 2 {
		t.Fatalf("deliveries = %d, want 2", len(got))
	}
	if a := string(got[0]["actor"]); a != `{"id":"u1","name":"Alice"}` {
		t.Errorf("actor = %s", a)
	}
	if a, ok := got[1]["actor"]; !ok || string(a) != "null" {
		t.Errorf("a routine's change: actor = %s (present %v), want null", a, ok)
	}

	// Without a name, the email; ping carries no actor.
	if a := (&Service{sync: h.sync}).actor(t.Context(), "u2"); a == nil || a.Name != "u2@example.com" {
		t.Errorf("actor without a name = %+v", a)
	}
	ping, err := BuildPayload("d", "w", EventPing, 1, "server", &Actor{ID: "u1"}, "", nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	var p map[string]json.RawMessage
	_ = json.Unmarshal(ping, &p)
	if _, ok := p["actor"]; ok {
		t.Errorf("ping carries an actor: %s", ping)
	}
}
