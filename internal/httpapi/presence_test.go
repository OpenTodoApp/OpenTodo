package httpapi

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

// notes-presence: who has a note open reaches the others in it through the
// live stream, never anyone who cannot see the note, and leaves on DELETE or
// after 40 silent seconds.
func TestPresenceInANote(t *testing.T) {
	e := newEnv(t, true)
	e.register("a@example.com")
	resp, out := e.do("POST", "/api/v1/notes", map[string]any{"title": "Kitchen"})
	e.mustStatus(resp, 201, out)
	note := out["id"].(string)
	phone := e.connected("a-phone")

	resp, out = e.do("PUT", "/api/v1/notes/"+note+"/presence", map[string]any{"client": "laptop-tab-1", "device": "a-laptop", "state": map[string]any{"pos": 3, "before": "Kit"}})
	e.mustStatus(resp, 200, out)
	if got := out["clients"].([]any); len(got) != 0 {
		t.Fatalf("first in the note sees %v", got)
	}
	resp, out = e.do("PUT", "/api/v1/notes/"+note+"/presence", map[string]any{"client": "phone-tab-1", "device": "a-phone"})
	e.mustStatus(resp, 200, out)
	if got := out["clients"].([]any); len(got) != 1 || got[0].(map[string]any)["client"] != "laptop-tab-1" || got[0].(map[string]any)["state"].(map[string]any)["before"] != "Kit" {
		t.Fatalf("second sees %v", got)
	}
	// The laptop moves: the phone's stream hears it, with the room as it is now.
	resp, out = e.do("PUT", "/api/v1/notes/"+note+"/presence", map[string]any{"client": "laptop-tab-1", "device": "a-laptop", "state": map[string]any{"pos": 7}})
	e.mustStatus(resp, 200, out)
	ev, ok := phone.next(t, "presence", 2*time.Second)
	if !ok {
		t.Fatal("no presence event")
	}
	var got struct {
		Note    string           `json:"note"`
		Clients []map[string]any `json:"clients"`
	}
	if err := json.Unmarshal([]byte(ev.data), &got); err != nil || got.Note != note || len(got.Clients) != 2 {
		t.Fatalf("event %s", ev.data)
	}
	resp, out = e.do("DELETE", "/api/v1/notes/"+note+"/presence?client=laptop-tab-1&device=a-laptop", nil)
	e.mustStatus(resp, 200, out)
	if snap := e.server.presence.snapshot(note, e.server.now()); len(snap) != 1 || snap[0].Client != "phone-tab-1" {
		t.Fatalf("after leaving %v", snap)
	}
	if snap := e.server.presence.snapshot(note, e.server.now().Add(presenceTTL+time.Second)); len(snap) != 0 {
		t.Fatalf("after 40 s %v", snap)
	}

	// Someone who cannot see the note is not let in.
	b := newClientFor(e)
	b.register("b@example.com")
	resp, out = b.do("PUT", "/api/v1/notes/"+note+"/presence", map[string]any{"client": "intruder-1", "device": "b-laptop"})
	b.mustStatus(resp, 404, out)
	// Bad input.
	resp, out = e.do("PUT", "/api/v1/notes/"+note+"/presence", map[string]any{"client": "x", "device": "a"})
	e.mustStatus(resp, 400, out)
	resp, out = e.do("PUT", "/api/v1/notes/"+note+"/presence", map[string]any{"client": "laptop-tab-1", "state": map[string]any{"before": strings.Repeat("x", 1100)}})
	e.mustStatus(resp, 400, out)
}

func TestPresenceRoomIsBounded(t *testing.T) {
	var p presenceRooms
	now := time.Unix(1000, 0)
	for i := range maxPresenceClients {
		if _, ok := p.put("n", presenceEntry{Client: "client-" + string(rune('a'+i)), UserID: "u"}, now); !ok {
			t.Fatalf("client %d refused", i)
		}
	}
	if _, ok := p.put("n", presenceEntry{Client: "one-too-many", UserID: "u"}, now); ok {
		t.Fatal("room over its bound")
	}
	if others := p.leave("n", "client-a", "someone-else", now); others != nil {
		t.Fatal("another user removed a client")
	}
}

// A member who reuses someone else's client id gets an entry of their own and
// never replaces the other person's caret.
func TestPresenceClientIDIsPerUser(t *testing.T) {
	var p presenceRooms
	now := time.Unix(1000, 0)
	if _, ok := p.put("n", presenceEntry{Client: "shared-id-1", UserID: "alice", Name: "Alice"}, now); !ok {
		t.Fatal("alice refused")
	}
	others, ok := p.put("n", presenceEntry{Client: "shared-id-1", UserID: "bob", Name: "Bob"}, now)
	if !ok || len(others) != 1 || others[0].UserID != "alice" {
		t.Fatalf("bob sees %v", others)
	}
	if snap := p.snapshot("n", now); len(snap) != 2 {
		t.Fatalf("room %v", snap)
	}
	p.leave("n", "shared-id-1", "bob", now)
	if snap := p.snapshot("n", now); len(snap) != 1 || snap[0].UserID != "alice" {
		t.Fatalf("after bob left %v", snap)
	}
}
