package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/calsync/calsynctest"
)

// people D8: ot people reads, adds, edits, links and deletes through /api/v1/people.
func TestPeopleCommands(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	task := h.apiJSON("POST", "/api/v1/tasks", map[string]any{"title": "Boiler quote"})["id"].(string)
	id := strings.TrimSpace(h.mustRun("people", "add", "Marco Bianchi", "--phone", "+49 30 5550 142", "--about", "Plumber"))
	h.mustRun("people", "edit", "marco bianchi", "--email", "marco@example.com", "--about", "")
	if table := h.mustRun("people"); !strings.Contains(table, "+49 30 5550 142") || !strings.Contains(table, "marco@example.com") {
		t.Fatalf("list = %q", table)
	}
	for _, step := range [][2]string{{"--waiting", "Waiting on them"}, {"--talk", "To talk about"}, {"", "About them"}} {
		flag, group := step[0], step[1]
		args := []string{"people", "link", "Marco Bianchi", "Boiler quote"}
		if flag != "" {
			args = append(args, flag)
		}
		if got := h.mustRun(args...); !strings.Contains(got, group+"\n  "+shortID(task)+"  Boiler quote") || strings.Count(got, "Boiler") != 1 {
			t.Fatalf("link %s = %q", flag, got)
		}
	}
	h.mustRun("people", "link", id, task, "--waiting", "--dry-run")
	var detail struct {
		Person map[string]any              `json:"person"`
		Open   map[string][]map[string]any `json:"open_tasks"`
	}
	if err := json.Unmarshal([]byte(h.mustRun("people", "show", "Marco", "Bianchi", "--json")), &detail); err != nil {
		t.Fatal(err)
	}
	if detail.Person["about"] != "" || len(detail.Open["about"]) != 1 || len(detail.Open["waiting"]) != 0 {
		t.Fatalf("show = %+v", detail)
	}
	if got := h.mustRun("people", "unlink", id, task); strings.Contains(got, "Boiler") {
		t.Fatalf("unlink = %q", got)
	}
	h.mustRun("people", "add", "marco bianchi")
	for _, args := range [][]string{{"people", "show", "Marco Bianchi"}, {"people", "show", "Nobody"}, {"people", "edit", id}, {"people", "add"}, {"people", "link", id, task, "--waiting", "--talk"}, {"people", "nope"}} {
		if code, _, _ := h.run(args...); code != ExitUsage {
			t.Errorf("%v: exit %d", args, code)
		}
	}
	h.mustRun("people", "delete", id, "--yes")
	if table := h.mustRun("people"); strings.Contains(table, shortID(id)) {
		t.Fatalf("after delete = %q", table)
	}
}

// people-in-meetings: ot people show lists the next events a person is in.
func TestPeopleMeetings(t *testing.T) {
	now := time.Date(2026, 11, 2, 9, 0, 0, 0, time.UTC)
	event := func(title, day, from, to string, guests ...map[string]string) map[string]any {
		return map[string]any{"id": title, "subscriptionId": "s", "summary": title, "guests": guests,
			"start": map[string]string{"date": day, "time": from, "tz": "UTC"}, "end": map[string]string{"date": day, "time": to, "tz": "UTC"}}
	}
	off := false
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/api/v1/people":
			_ = json.NewEncoder(w).Encode(map[string]any{"people": []map[string]any{{"id": "marco", "name": "Marco Bianchi", "nickname": "Marco"}}})
		case "/api/v1/calendar-feeds/events":
			if off {
				w.WriteHeader(404)
				fmt.Fprint(w, `{"error":{"code":"feeds_disabled","message":"calendar feeds are not enabled"}}`)
				return
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"events": []map[string]any{
				event("Breakfast with Marco", "2026-11-02", "07:00", "08:00"),
				event("Site visit", "2026-11-05", "10:00", "11:00", map[string]string{"name": "Marco Bianchi"}),
				event("Lunch with Marco", "2026-11-06", "12:00", "13:00"),
				event("Lunch", "2026-11-07", "12:00", "13:00"),
				event("Marco 3", "2026-11-08", "12:00", "13:00"),
				event("Marco 4", "2026-11-09", "12:00", "13:00"),
			}})
		default:
			fmt.Fprint(w, "{}")
		}
	}))
	defer srv.Close()
	s := &noteSession{c: &client{base: srv.URL, http: srv.Client()}}
	titles := func() string {
		rows, err := s.meetings(context.Background(), "marco", now)
		if err != nil {
			t.Fatal(err)
		}
		var out []string
		for _, e := range rows {
			out = append(out, e.Summary)
		}
		return strings.Join(out, ",")
	}
	if got := titles(); got != "Site visit,Lunch with Marco,Marco 3" {
		t.Fatalf("meetings = %q", got)
	}
	// Calendars off on the server is no error.
	if off = true; titles() != "" {
		t.Fatal("meetings without calendars")
	}
}

// people-address-book: ot people contacts lists an address book, and adds only who is asked for.
func TestPeopleContacts(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	card := func(name, mail string) string {
		return "BEGIN:VCARD\r\nFN:" + name + "\r\nEMAIL:" + mail + "\r\nEND:VCARD\r\n"
	}
	book := calsynctest.NewContacts(card("Marco", "marco@example.org"), card("Ada Lovelace", "ada@example.org"), card("Bo", "bo@example.org"))
	defer book.Close()
	h.apiJSON("PUT", "/api/v1/settings/calendar-sync", map[string]any{"enabled": true})
	h.apiJSON("PUT", "/api/v1/settings/webhooks", map[string]any{"allowPrivate": true})
	h.mustRun("people", "add", "Marco", "--email", "marco@example.org")
	ask := func(args ...string) []string {
		h.stdin = "app-pass\n"
		return append([]string{"people", "contacts", "--address", book.URL, "--user", "me"}, args...)
	}
	if got := h.mustRun(ask()...); !strings.Contains(got, "Ada Lovelace") || strings.Count(got, "already in People") != 1 {
		t.Fatalf("list = %q", got)
	}
	if got := h.mustRun(ask("ada", "--add", "--dry-run")...); strings.Contains(got, "app-pass") || !strings.Contains(got, "ada@example.org") || strings.Contains(got, "/people/contacts") {
		t.Fatalf("dry run = %q", got)
	}
	if got := h.mustRun("people"); strings.Contains(got, "Ada") {
		t.Fatalf("a dry run added somebody: %q", got)
	}
	h.mustRun(ask("ada", "--add")...)
	if got := h.mustRun("people"); !strings.Contains(got, "ada@example.org") || strings.Contains(got, "Bo") {
		t.Fatalf("after --add = %q", got)
	}
	h.mustRun(ask("--add", "--all")...)
	if got := h.mustRun("people"); strings.Count(got, "Marco") != 1 || !strings.Contains(got, "bo@example.org") {
		t.Fatalf("after --all = %q", got)
	}
	for _, args := range [][]string{ask("--add"), ask("--all"), {"people", "contacts"}} {
		if code, _, _ := h.run(args...); code != ExitUsage {
			t.Errorf("%v: exit %d", args, code)
		}
	}
}

// people-diary: ot people moment keeps one, diary lists them, forget deletes one.
func TestPeopleDiary(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	h.mustRun("people", "add", "Giulia")
	h.mustRun("people", "add", "Mum")
	old := strings.TrimSpace(h.mustRun("people", "moment", "Giulia", "Night shifts", "--on", "2025-12-25", "--call"))
	h.mustRun("people", "moment", "Mum", "Sunday", "lunch", "--on", "2025-12-28", "--place", "Bologna", "--with", "Giulia")
	if got := h.mustRun("people", "diary"); !strings.Contains(got, "Mum, Giulia") || strings.Index(got, "Sunday lunch") > strings.Index(got, "Night shifts") {
		t.Fatalf("diary = %q", got)
	}
	if got := h.mustRun("people", "diary", "Mum"); !strings.Contains(got, "Bologna") || strings.Contains(got, "Night") {
		t.Fatalf("with Mum = %q", got)
	}
	for _, args := range [][]string{{"people", "moment", "Mum"}, {"people", "moment", "Mum", "x", "--call", "--message"}, {"people", "moment", "Nobody", "x"}, {"people", "forget", "nope"}} {
		if code, _, _ := h.run(args...); code != ExitUsage {
			t.Errorf("%v: exit %d", args, code)
		}
	}
	h.mustRun("people", "forget", old, "--yes")
	if got := h.mustRun("people", "diary"); strings.Contains(got, "Night") {
		t.Fatalf("after forget = %q", got)
	}
}
