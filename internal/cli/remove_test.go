package cli

import (
	"encoding/json"
	"strings"
	"testing"
)

// Revoking the client's own token prints the revoked line and the re-login
// hint; with --json the hint stays out.
func TestTokenRevokeOwnToken(t *testing.T) {
	h := newHarness(t)
	id, secret := h.apiToken2("full")
	h.setToken(secret)
	code, out, errb := h.run("token", "revoke", id, "--yes")
	if code != 0 || out != "revoked  "+shortID(id)+"  full token\n" || !strings.Contains(errb, "That was this client's own token") {
		t.Fatalf("revoke own = %d %q %q", code, out, errb)
	}

	id, secret = h.apiToken2("full")
	h.setToken(secret)
	code, out, errb = h.run("token", "revoke", id, "--yes", "--json")
	var row map[string]any
	if code != 0 || json.Unmarshal([]byte(out), &row) != nil || row["id"] != id || strings.Contains(errb, "own token") {
		t.Fatalf("revoke own --json = %d %q %q", code, out, errb)
	}
}

// Two tokens with the same name are ambiguous; the id still picks one.
func TestTokenRevokeAmbiguous(t *testing.T) {
	h := newHarness(t)
	h.setToken(h.apiToken)
	h.apiToken2("read")
	h.apiToken2("read")
	code, _, errb := h.run("token", "revoke", "read token", "--yes")
	if code != ExitUsage || !strings.Contains(errb, `"read token" matches 2 tokens; use the id`) {
		t.Fatalf("ambiguous = %d %q", code, errb)
	}
}

// `ot routine rm <name> --yes` deletes the rule.
func TestRoutineRm(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	id := strings.TrimSpace(h.mustRun("routine", "create", "--file", writeTemp(t, "gone.yaml", "name: Gone\ntrigger: {kind: manual}\nsteps:\n  - {id: a, kind: stop}\n")))
	if out := h.mustRun("routine", "rm", "Gone", "--yes"); out != "deleted  "+shortID(id)+"  Gone\n" {
		t.Fatalf("rm = %q", out)
	}
	if out := h.mustRun("routines", "list"); strings.Contains(out, "Gone") {
		t.Fatalf("still listed: %q", out)
	}
}

// --on moves the 45-day search window to reach an event far from today.
func TestCalendarEventDeleteOn(t *testing.T) {
	h, cal, sync := calendarHarness(t)
	far := fixedNow.AddDate(0, 0, 70).Format("2006-01-02")
	cal.Put("home", "review.ics", "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:review\r\nSUMMARY:Review\r\nDTSTART;TZID=Europe/Berlin:"+
		strings.ReplaceAll(far, "-", "")+"T090000\r\nDTEND;TZID=Europe/Berlin:"+strings.ReplaceAll(far, "-", "")+"T093000\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n")
	sync()
	var list []map[string]any
	if err := json.Unmarshal([]byte(h.mustRun("calendar", "events", "--from", far, "--to", far, "--json")), &list); err != nil || len(list) != 1 {
		t.Fatalf("far events = %v %v", list, err)
	}
	id := list[0]["id"].(string)
	if code, _, errb := h.run("calendar", "event", "delete", id[:8], "--yes"); code != ExitUsage || !strings.Contains(errb, "within 45 days") {
		t.Fatalf("without --on = %d %q", code, errb)
	}
	if out := h.mustRun("calendar", "event", "delete", id[:8], "--on", far, "--yes"); !strings.Contains(out, "deleted") || !strings.Contains(out, "Review") {
		t.Fatalf("delete --on = %q", out)
	}
	if cal.Get("home", "review.ics") != "" || cal.Get("home", "standup.ics") == "" {
		t.Fatal("wrong event deleted")
	}
}
