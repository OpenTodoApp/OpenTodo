package cli

import (
	"encoding/json"
	"strings"
	"testing"
)

// `ot notes links` (OpenSpec change note-links, task 4.2): outgoing links and
// linked references computed on this machine, plaintext and encrypted.

func linksOf(t *testing.T, out string) noteLinksOut {
	t.Helper()
	var v noteLinksOut
	if err := json.Unmarshal([]byte(out), &v); err != nil {
		t.Fatalf("%v: %s", err, out)
	}
	return v
}

func TestNotesLinks(t *testing.T) {
	h := newHarness(t)
	h.login()
	h.put("project", "reno0001", map[string]any{"name": "Renovation", "color": "#10b981", "archived": false, "description": ""})
	h.put("note", "trip0001", map[string]any{"title": "Trip", "description": "Book [the ferry](?task=ferr0001), see [Reno](?project=reno0001) and [Lost](?note=gone0001)", "labels": []string{}, "project_id": nil, "deleted_at": nil})
	h.put("task", "ferr0001", map[string]any{"title": "Book ferry", "description": "For [Trip](?note=trip0001)"})
	h.put("task", "call0001", map[string]any{"title": "Call", "description": "`[Trip](?note=trip0001)` is code"})
	h.put("note", "gone0001", map[string]any{"title": "Gone", "description": "[Trip](?note=trip0001)", "labels": []string{}, "project_id": nil, "deleted_at": 5})

	v := linksOf(t, h.mustRun("notes", "links", "Trip", "--json"))
	if v.Kind != "note" || v.ID != "trip0001" || v.Title != "Trip" {
		t.Fatalf("item = %+v", v)
	}
	want := []noteLinkOut{{"task", "ferr0001", "Book ferry", true}, {"project", "reno0001", "Renovation", true}, {"note", "gone0001", "Lost", false}}
	if len(v.Links) != len(want) {
		t.Fatalf("links = %+v", v.Links)
	}
	for i := range want {
		if v.Links[i] != want[i] {
			t.Fatalf("links[%d] = %+v, want %+v", i, v.Links[i], want[i])
		}
	}
	if len(v.LinkedFrom) != 1 || v.LinkedFrom[0] != (noteLinkedFrom{"task", "ferr0001", "Book ferry"}) {
		t.Fatalf("linked_from = %+v", v.LinkedFrom)
	}
	// A project without a note is found too, and lists what links to it.
	p := linksOf(t, h.mustRun("notes", "links", "reno", "--json"))
	if p.Kind != "project" || len(p.LinkedFrom) != 1 || p.LinkedFrom[0].ID != "trip0001" || len(p.Links) != 0 {
		t.Fatalf("project = %+v", p)
	}
	table := h.mustRun("notes", "links", "trip")
	for _, s := range []string{"Links to (3)", "Book ferry", "note (not found)", "Linked references (1)"} {
		if !strings.Contains(table, s) {
			t.Fatalf("table lacks %q:\n%s", s, table)
		}
	}
	mustMatch(t, loadSchemas(t), "notes links", h.mustRun("notes", "links", "Trip", "--json"), specOutput(t, "notes links"))
}

func TestNotesLinksEncrypted(t *testing.T) {
	h := newHarness(t)
	h.login()
	dek := seqBytes(0x40, 32)
	h.encrypted(1, dek)
	s := func(entity, id, field, pt string) string { return h.seal(dek, entity, id, field, pt) }
	h.put("note", "trip0001", map[string]any{"title": s("note", "trip0001", "title", "Trip"), "description": s("note", "trip0001", "description", "x"), "labels": []string{}, "project_id": nil, "deleted_at": nil})
	h.put("task", "ferr0001", map[string]any{"title": s("task", "ferr0001", "title", "Book ferry"), "description": s("task", "ferr0001", "description", "For [Trip](?note=trip0001)")})

	// Locked: encryption_enabled, exit 5.
	code, out, _ := h.run("notes", "links", "trip0001", "--json")
	if code != ExitNotPermitted || !strings.Contains(out, `"code":"encryption_enabled"`) {
		t.Fatalf("locked: %d %s", code, out)
	}
	h.mustRun("encryption", "unlock", "--passphrase-file", h.passphraseFile())
	v := linksOf(t, h.mustRun("notes", "links", "Trip", "--json"))
	if len(v.LinkedFrom) != 1 || v.LinkedFrom[0] != (noteLinkedFrom{"task", "ferr0001", "Book ferry"}) {
		t.Fatalf("unlocked linked_from = %+v", v.LinkedFrom)
	}
}

// people-in-notes: a note's links to people, and the notes about someone.
func TestNotesLinksToPeople(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	ada := strings.TrimSpace(h.mustRun("people", "add", "Ada Rossi"))
	h.put("note", "lunch001", map[string]any{"title": "Lunch in May", "description": "With [Ada](?person=" + ada + ") and [Bo](?person=gone)", "labels": []string{}, "project_id": nil, "deleted_at": nil})

	v := linksOf(t, h.mustRun("notes", "links", "Lunch", "--json"))
	if len(v.Links) != 2 || v.Links[0] != (noteLinkOut{"person", ada, "Ada Rossi", true}) || v.Links[1] != (noteLinkOut{"person", "gone", "Bo", false}) {
		t.Fatalf("links = %+v", v.Links)
	}
	out := h.mustRun("people", "notes", "Ada", "Rossi", "--json")
	var notes personNotesOut
	if err := json.Unmarshal([]byte(out), &notes); err != nil || notes.ID != ada || len(notes.LinkedFrom) != 1 || notes.LinkedFrom[0] != (noteLinkedFrom{"note", "lunch001", "Lunch in May"}) {
		t.Fatalf("people notes = %s, %v", out, err)
	}
	mustMatch(t, loadSchemas(t), "people notes", out, specOutput(t, "people notes"))
	if got := h.mustRun("people", "notes", "Ada Rossi"); !strings.Contains(got, "Lunch in May") {
		t.Fatalf("table = %q", got)
	}
	h.mustRun("people", "add", "Bo")
	if got := h.mustRun("people", "notes", "Bo"); got != "No notes link to Bo.\n" {
		t.Fatalf("nobody's notes = %q", got)
	}
	if code, _, _ := h.run("people", "notes"); code != ExitUsage {
		t.Fatalf("without a name: exit %d", code)
	}

	// A token that may not read people still reads the note's links.
	agent := h.apiJSON("POST", "/api/v1/tokens", map[string]any{"name": "agent", "scope": "read"})["secret"].(string)
	h.setToken(agent)
	if v := linksOf(t, h.mustRun("notes", "links", "Lunch", "--json")); len(v.Links) != 2 || v.Links[0] != (noteLinkOut{"person", ada, "Ada", false}) {
		t.Fatalf("links for a read token = %+v", v.Links)
	}
	if code, _, _ := h.run("people", "notes", "Ada Rossi"); code != ExitNotPermitted {
		t.Fatalf("people notes with a read token: exit %d", code)
	}
}

func TestPeopleNotesEncrypted(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	dek := seqBytes(0x40, 32)
	h.encrypted(1, dek)
	s := func(entity, id, field, pt string) string { return h.seal(dek, entity, id, field, pt) }
	h.put("person", "ada00001", map[string]any{"name": s("person", "ada00001", "name", "Ada Rossi")})
	h.put("note", "lunch001", map[string]any{"title": s("note", "lunch001", "title", "Lunch"), "description": s("note", "lunch001", "description", "[Ada](?person=ada00001)"), "labels": []string{}, "project_id": nil, "deleted_at": nil})
	if code, out, _ := h.run("people", "notes", "ada00001", "--json"); code != ExitNotPermitted || !strings.Contains(out, `"code":"encryption_enabled"`) {
		t.Fatalf("locked: %d %s", code, out)
	}
	h.mustRun("encryption", "unlock", "--passphrase-file", h.passphraseFile())
	if got := h.mustRun("people", "notes", "Ada Rossi"); !strings.Contains(got, "Lunch") {
		t.Fatalf("unlocked = %q", got)
	}
	if v := linksOf(t, h.mustRun("notes", "links", "Lunch", "--json")); len(v.Links) != 1 || v.Links[0] != (noteLinkOut{"person", "ada00001", "Ada Rossi", true}) {
		t.Fatalf("links = %+v", v.Links)
	}
}
