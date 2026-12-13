package httpapi

import (
	"strings"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// PUT /api/v1/daily-notes/{day} (OpenSpec change rest-daily-note): the day's
// note with the id every device derives, created once, restored from the
// Trash, refused for a bad date, a read token and an encrypted account.
func TestDailyNoteRoute(t *testing.T) {
	e := ownerEnv(t)
	resp, out := e.do("POST", "/api/v1/projects", map[string]any{"name": "Journal"})
	e.mustStatus(resp, 201, out)
	journal := out["id"].(string)
	e.syncOps("devA",
		rop("p1", "user_prefs", "me", "daily_notes", true, 1),
		rop("p2", "user_prefs", "me", "daily_notes_project", journal, 1),
	)
	want := opsync.DailyNoteID(e.userID(), "2026-11-12")

	resp, out = e.do("PUT", "/api/v1/daily-notes/2026-11-12", nil)
	e.mustStatus(resp, 201, out)
	if out["id"] != want || out["day"] != "2026-11-12" || out["project_id"] != journal || out["body_version"] == nil {
		t.Fatalf("created: %v", out)
	}
	if title, _ := out["title"].(string); !strings.Contains(title, "2026") && !strings.Contains(title, "12") {
		t.Fatalf("title: %q", title)
	}
	if text, _ := out["description"].(string); strings.TrimSpace(text) == "" {
		t.Fatalf("the built-in Daily template was not filled: %v", out)
	}

	// Again: the same note, nothing new.
	before := countOps(t, e)
	resp, out = e.do("PUT", "/api/v1/daily-notes/2026-11-12", nil)
	e.mustStatus(resp, 200, out)
	if out["id"] != want {
		t.Fatalf("second call: %v", out)
	}
	if after := countOps(t, e); after != before {
		t.Fatalf("an existing note wrote ops: %d → %d", before, after)
	}

	// In the Trash: it comes back.
	resp, out = e.do("DELETE", "/api/v1/notes/"+want, nil)
	if resp.StatusCode >= 300 {
		t.Fatalf("delete: %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("PUT", "/api/v1/daily-notes/2026-11-12", nil)
	e.mustStatus(resp, 200, out)
	if out["id"] != want || out["deleted_at"] != nil {
		t.Fatalf("restored: %v", out)
	}

	// Not a date.
	for _, bad := range []string{"2026-13-01", "tomorrow", "2026-11-1"} {
		resp, out = e.do("PUT", "/api/v1/daily-notes/"+bad, nil)
		if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Fatalf("%s: %d %v", bad, resp.StatusCode, out)
		}
	}

	// A read token may not create it.
	anon := e.bearerClient()
	resp, out = anon.do("PUT", "/api/v1/daily-notes/2026-11-13", nil, bearer(e.token("read"))...)
	if resp.StatusCode != 403 || errCode(out) != "insufficient_scope" {
		t.Fatalf("read token: %d %v", resp.StatusCode, out)
	}
}

func TestDailyNoteRouteOnEncryptedAccount(t *testing.T) {
	e := ownerEnv(t)
	resp, out := e.do("PUT", "/api/v1/encryption/keys", keyRecord(1, 1))
	e.mustStatus(resp, 201, out)
	resp, out = e.do("PUT", "/api/v1/daily-notes/2026-11-12", nil)
	if resp.StatusCode != 409 || errCode(out) != "encryption_enabled" {
		t.Fatalf("encrypted: %d %v", resp.StatusCode, out)
	}
}
