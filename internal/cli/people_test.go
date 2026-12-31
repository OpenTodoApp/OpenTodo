package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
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

// people-update: ot people contacts says what changed, and --update takes it over.
func TestPeopleContactsUpdate(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	card := func(name, tel, more string) string {
		return "BEGIN:VCARD\r\nFN:" + name + "\r\nTEL;TYPE=CELL:" + tel + "\r\n" + more + "END:VCARD\r\n"
	}
	book := calsynctest.NewContacts(card("Marta Ferri", "+39 340 777 0199", ""), card("Marta Bianchi", "+39 333 555 0142", "BDAY:1986-05-03\r\n"), card("Ada", "+44 20 5550 1234", "TITLE:Vet\r\n"), card("Ada", "+44 20 5550 1234", "NICKNAME:Addie\r\n"), card("Zoe", "+39 02 555 0100", ""))
	defer book.Close()
	h.apiJSON("PUT", "/api/v1/settings/calendar-sync", map[string]any{"enabled": true})
	h.apiJSON("PUT", "/api/v1/settings/webhooks", map[string]any{"allowPrivate": true})
	for name, tel := range map[string]string{"Marta Ferri": "+39 347 000 1111", "Marta B": "333 555 0142", "Ada": "+44 20 5550 1234"} {
		h.apiJSON("POST", "/api/v1/people", map[string]any{"name": name, "remember": "Tea", "ways": []map[string]string{{"kind": "phone", "label": "mobile", "value": tel}}})
	}
	ask := func(args ...string) string {
		h.stdin = "app-pass\n"
		return h.mustRun(append([]string{"people", "contacts", "--address", book.URL, "--user", "me"}, args...)...)
	}
	if got := ask(); !strings.Contains(got, "changed: mobile: +39 340 777 0199, was +39 347 000 1111") || !strings.Contains(got, "name: Marta Bianchi, was Marta B; birthday: 1986-05-03") {
		t.Fatalf("list = %q", got)
	}
	// Everybody: without who is known by name alone, and nobody is added.
	ask("--update", "--all")
	got := h.mustRun("people", "--json")
	for _, want := range []string{"Marta Bianchi", "1986-05-03", "Addie", "Vet", "+39 347 000 1111"} {
		if !strings.Contains(got, want) {
			t.Errorf("after --update --all without %q: %s", want, got)
		}
	}
	if strings.Contains(got, "Zoe") || strings.Count(got, "Tea") != 3 {
		t.Errorf("after --update --all = %s", got)
	}
	ask("ferri", "--update", "--dry-run")
	if got := h.mustRun("people", "--json"); strings.Contains(got, "0199") {
		t.Errorf("a dry run changed somebody: %s", got)
	}
	if got := ask("ferri", "--update"); !strings.Contains(got, "updated: mobile") {
		t.Errorf("--update = %q", got)
	}
	if got := h.mustRun("people", "--json"); !strings.Contains(got, "0199") || strings.Contains(got, "0001111") || strings.Contains(got, "000 1111") {
		t.Errorf("after ferri = %s", got)
	}
	if got := ask(); strings.Contains(got, "changed:") {
		t.Errorf("said again: %q", got)
	}
}

// people-in-touch: circles, days, who to hear from and heard.
func TestPeopleTouch(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	h.mustRun("people", "circle", "Family", "--every", "week")
	h.mustRun("people", "circle", "Close", "friends")
	h.mustRun("people", "circle", "family", "--every", "10", "--name", "Home")
	id := strings.TrimSpace(h.mustRun("people", "add", "Mum", "--birthday", "02-29", "--date", "Wedding=1985-06-10", "--circle", "Home", "--circle", "close friends", "--gifts", "A book"))
	if got := h.mustRun("people", "circles"); !strings.Contains(got, "every 10 days") || strings.Count(got, "Mum") != 2 {
		t.Fatalf("circles = %q", got)
	}
	h.mustRun("people", "heard", "Mum", "--on", "2020-01-01")
	h.mustRun("people", "heard", "Mum", "--on", "2019-12-01", "--how", "call", "--about", "The garden")
	h.mustRun("people", "edit", id, "--date", "", "--circle", "Home")
	show := h.mustRun("people", "show", "Mum")
	for _, want := range []string{"circles: Home\n", "heard from: 2020-01-01, every 10 days", "Birthday  ", "A book", "\nHistory\n  2020-01-01\n  2019-12-01  phone call  The garden\n"} {
		if !strings.Contains(show, want) {
			t.Errorf("show lacks %q: %q", want, show)
		}
	}
	if strings.Contains(show, "Wedding") {
		t.Errorf("the other days stayed: %q", show)
	}
	if got := h.mustRun("people", "due"); !strings.Contains(got, "Time to hear from\n  "+shortID(id)+"  Mum") {
		t.Fatalf("due = %q", got)
	}
	h.mustRun("people", "pause", "Mum", "--until", "month")
	if got := h.mustRun("people", "due"); strings.Contains(got, "Mum") {
		t.Fatalf("paused, still due: %q", got)
	}
	h.mustRun("people", "resume", "Mum")
	h.mustRun("people", "edit", id, "--every", "none")
	if got := h.mustRun("people", "due"); strings.Contains(got, "Time to hear from") {
		t.Fatalf("never, still due: %q", got)
	}
	h.mustRun("people", "edit", id, "--every", "year")
	if got := h.mustRun("people", "due"); !strings.Contains(got, "every year") {
		t.Fatalf("own rhythm = %q", got)
	}
	h.mustRun("people", "edit", id, "--every", "circles")
	if got := h.mustRun("people", "due"); !strings.Contains(got, "every 10 days") {
		t.Fatalf("back to the circle = %q", got)
	}
	h.mustRun("people", "heard", "Mum")
	var due struct {
		Hear []any `json:"to_hear_from"`
	}
	if err := json.Unmarshal([]byte(h.mustRun("people", "due", "--json")), &due); err != nil || due.Hear == nil || len(due.Hear) != 0 {
		t.Fatalf("due after heard = %+v, %v", due, err)
	}
	for _, args := range [][]string{{"people", "circle"}, {"people", "circle", "Home"}, {"people", "circle", "New", "--name", "X"}, {"people", "circle", "New", "--every", "often"}, {"people", "edit", id, "--birthday", "soon"}, {"people", "edit", id, "--date", "01-05"}, {"people", "edit", id, "--circle", "Nobody"}, {"people", "heard", "Mum", "--on", "2099-01-01"}, {"people", "heard", "Mum", "--how", "fax"}, {"people", "heard", "Mum", "--about", "a\nb"}, {"people", "pause", "Mum", "--until", "2020-01-01"}, {"people", "pause", "Mum", "--until", "0"}, {"people", "edit", id, "--every", "often"}, {"people", "edit", id, "--died", "once"}} {
		if code, _, _ := h.run(args...); code != ExitUsage {
			t.Errorf("%v: exit %d", args, code)
		}
	}
	h.mustRun("people", "heard", "Mum", "--on", "2020-01-01")
	h.mustRun("people", "edit", id, "--died", "2021-05-03")
	if got := h.mustRun("people", "due"); strings.Contains(got, "Mum") {
		t.Fatalf("dead, still due: %q", got)
	}
	if got := h.mustRun("people", "show", "Mum"); !strings.Contains(got, "died: 2021-05-03") || !strings.Contains(got, "Birthday  --02-29") {
		t.Fatalf("show = %q", got)
	}
	h.mustRun("people", "archive", "Mum")
	if got, away := h.mustRun("people"), h.mustRun("people", "--archived"); strings.Contains(got, "Mum") || !strings.Contains(away, "Mum") {
		t.Fatalf("archived: %q, %q", got, away)
	}
	h.mustRun("people", "archive", "Mum", "--undo")
	h.mustRun("people", "uncircle", "Home", "--yes")
	if got := h.mustRun("people", "circles"); strings.Contains(got, "Home") {
		t.Fatalf("after uncircle = %q", got)
	}
}

// people-smart: a circle that fills itself.
func TestPeopleSmartCircle(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	h.mustRun("people", "circle", "Friends", "--every", "month")
	h.mustRun("people", "add", "Lena", "--lives-in", "berlin", "--circle", "Friends")
	h.mustRun("people", "add", "Tom", "--lives-in", "Berlin")
	h.mustRun("people", "heard", "Lena", "--on", "2020-01-01")
	h.mustRun("people", "circle", "In Berlin", "--lives-in", "Berlin", "--quiet", "")
	if got := h.mustRun("people", "circles"); !strings.Contains(got, "in Berlin ") || !strings.Contains(got, "Lena, Tom") {
		t.Fatalf("circles = %q", got)
	}
	h.mustRun("people", "circle", "In Berlin", "--quiet", "90", "--in", "Friends")
	if got := h.mustRun("people", "circles"); !strings.Contains(got, "of Friends, in Berlin, quiet for 90 days") || strings.Contains(got, "Tom") {
		t.Fatalf("circles = %q", got)
	}
	h.mustRun("people", "circle", "In Berlin", "--quiet", "", "--in", "", "--open", "waiting")
	h.mustRun("add", "Quote")
	h.mustRun("people", "link", "Tom", "Quote", "--waiting")
	if got := h.mustRun("people", "circles"); !strings.Contains(got, "in Berlin, open: waiting  Tom") {
		t.Fatalf("circles = %q", got)
	}
	h.mustRun("people", "circle", "In Berlin", "--open", "", "--lives-in", "")
	if got := h.mustRun("people", "circles", "--json"); strings.Contains(got, "place") {
		t.Fatalf("circles = %q", got)
	}
	h.mustRun("people", "circle", "Soon", "--birthday", "30")
	for _, args := range [][]string{{"people", "circle", "Soon", "--every", "week"}, {"people", "edit", "Tom", "--circle", "Soon"}} {
		if code, _, _ := h.run(args...); code != ExitUsage {
			t.Errorf("%v: exit %d", args, code)
		}
	}
	for _, args := range [][]string{{"--quiet", "often"}, {"--quiet", "0"}, {"--open", "stolen"}, {"--birthday", "x"}, {"--in", "Soon"}, {"--in", "Nobody"}, {"--lives-in", "Berlin", "--every", "week"}} {
		if code, _, _ := h.run(append([]string{"people", "circle", "New"}, args...)...); code != ExitUsage {
			t.Errorf("%v: exit %d", args, code)
		}
	}
}

// people-orbit: the place, details and ties.
func TestPeopleAround(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	h.mustRun("people", "add", "Giulia", "--lives-in", "Lisbon, Portugal", "--timezone", "Europe/Lisbon", "--detail", "Coffee=Flat white", "--detail", "Shoe size=39")
	h.mustRun("people", "add", "Mum")
	if got := h.mustRun("people", "tie", "Giulia", "Mum", "parent"); !strings.Contains(got, "Mum: parent") {
		t.Fatalf("tie = %q", got)
	}
	if got := h.mustRun("people", "show", "Mum"); !strings.Contains(got, "Giulia: child") {
		t.Fatalf("mum = %q", got)
	}
	show := h.mustRun("people", "show", "Giulia")
	for _, want := range []string{"lives in: Lisbon, Portugal", "time there: ", "Coffee: Flat white", "Shoe size: 39", "Mum: parent"} {
		if !strings.Contains(show, want) {
			t.Errorf("show lacks %q: %q", want, show)
		}
	}
	for _, args := range [][]string{{"people", "tie", "Giulia", "Mum"}, {"people", "tie", "Mum", "Mum", "friend"}, {"people", "untie", "Mum"}, {"people", "edit", "Mum", "--detail", "Coffee"}} {
		if code, _, _ := h.run(args...); code != ExitUsage {
			t.Errorf("%v: exit %d", args, code)
		}
	}
	h.mustRun("people", "edit", "Giulia", "--detail", "", "--timezone", "")
	h.mustRun("people", "untie", "Mum", "Giulia")
	if got := h.mustRun("people", "show", "Giulia"); strings.Contains(got, "Mum") || strings.Contains(got, "Coffee") || strings.Contains(got, "time there") {
		t.Fatalf("after = %q", got)
	}
}

// people-merge: the pairs that may be one, and two people made one.
func TestPeopleMerge(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	h.mustRun("people", "add", "Marta Ferri", "--phone", "+39 333 555 0142")
	h.mustRun("people", "add", "Marta F.", "--phone", "333 555 0142", "--about", "Potter")
	if got := h.mustRun("people", "same"); !strings.Contains(got, "Marta Ferri  =") || !strings.Contains(got, "Marta F.") {
		t.Fatalf("same = %q", got)
	}
	for _, args := range [][]string{{"people", "merge", "Marta Ferri"}, {"people", "merge", "Marta F.", "Marta F.", "--yes"}, {"people", "same", "x"}} {
		if code, _, _ := h.run(args...); code != ExitUsage {
			t.Errorf("%v: exit %d", args, code)
		}
	}
	h.mustRun("people", "merge", "Marta Ferri", "Marta F.", "--yes")
	if got := h.mustRun("people", "show", "Marta Ferri"); !strings.Contains(got, "Potter") {
		t.Fatalf("merged = %q", got)
	}
	if got := h.mustRun("people", "same"); got != "" {
		t.Fatalf("after = %q", got)
	}
}

// people-vcard: one person or everybody not archived, as vCards.
func TestPeopleExport(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	h.mustRun("people", "add", "Marta Ferri", "--email", "marta@example.org", "--remember", "owes me 20")
	h.mustRun("people", "add", "Lena")
	h.mustRun("people", "archive", "Lena")
	if got := h.mustRun("people", "export"); !strings.Contains(got, "EMAIL:marta@example.org\r\n") || strings.Contains(got, "Lena") || strings.Contains(got, "owes") {
		t.Fatalf("everybody = %q", got)
	}
	file := filepath.Join(t.TempDir(), "lena.vcf")
	h.mustRun("people", "export", "Lena", "-o", file)
	if got, err := os.ReadFile(file); err != nil || !strings.Contains(string(got), "FN:Lena\r\n") || strings.Contains(string(got), "Marta") {
		t.Fatalf("Lena = %q, %v", got, err)
	}
}

// people-day-reminders: set, moved and taken off.
func TestPeopleRemind(t *testing.T) {
	h := newHarness(t)
	h.loginAdmin()
	h.mustRun("people", "add", "Marta Ferri", "--birthday", "01-05")
	if got := h.mustRun("people", "remind", "Marta", "Ferri"); !strings.Contains(got, "Birthday, 7 days before") {
		t.Fatalf("set = %q", got)
	}
	out := h.mustRun("people", "remind", "Marta Ferri", "--before", "0", "--json")
	mustMatch(t, loadSchemas(t), "people remind", out, specOutput(t, "people remind"))
	if got := h.mustRun("people", "remind", "Marta Ferri", "--off"); !strings.Contains(got, "No reminders") {
		t.Fatalf("off = %q", got)
	}
}
