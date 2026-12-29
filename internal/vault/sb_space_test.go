package vault

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// The SilverBullet space (OpenSpec change vault-silverbullet-tagged): a whole
// vault in the SilverBullet format, in which only lines carrying its tag are
// tasks, on any page, and nothing else of a page ever changes.

func sbSpaceState(tag string) *State {
	st := NewState("default", "http://x")
	st.Format, st.Whole, st.Tag = FormatSilverBullet, true, tag
	return st
}

var sbIDAttr = regexp.MustCompile(` \[ot: "[^"]+"\]`)

// stripIDs takes out the ids the sync appended, to compare the rest of a page
// byte for byte.
func stripIDs(s string) string { return sbIDAttr.ReplaceAllString(s, "") }

func sbIDOf(t *testing.T, text, title string) string {
	t.Helper()
	for l := range strings.SplitSeq(text, "\n") {
		if strings.Contains(l, title) {
			if m := regexp.MustCompile(`\[ot: "([^"]+)"\]`).FindStringSubmatch(l); m != nil {
				return m[1]
			}
		}
	}
	t.Fatalf("no line with an id for %q in\n%s", title, text)
	return ""
}

// opAt is a change made on a phone after the vault's own writes.
func opAt(id, field string, v any, ts int64) Op {
	raw, _ := json.Marshal(v)
	ts += 4_000_000_000_000_000
	return Op{ID: id + field + string(raw), Entity: "task", EntityID: id, Field: field, Value: raw, TS: ts, Device: "phone"}
}

const spaceJournal = "# Tuesday\n\nSlept well.\n\n- [ ] Buy milk\n* [ ] Call Anna #ot [due: \"2026-12-30\"] [[People/Anna]]\n  - [ ] untagged child\n  more about Anna\n" +
	"```\n- [ ] Code #ot\n```\n> - [ ] Quoted #ot\n- [ ] #ot\n* [ ]\nThe end, no line break"

const spaceMeeting = "Notes from Acme.\r\n\r\n- [ ] Send the offer #OT [project: \"Work\"] #sales\r\n- [x] Book the room #ot\r\n- [ ] Ask legal [project: \"Work\"]\r\n"

func TestSilverBulletSpace(t *testing.T) {
	var log []Op
	log = append(log, project("p-work", "Work")...)
	log = append(log, project("p-home", "Home")...)
	log = append(log, task("t-app", "Made in the app", "", nil)...)
	f := &fake{log: log}
	dir := t.TempDir()
	write(t, dir, "Journal/2026-12-29.md", spaceJournal)
	write(t, dir, "Meetings/Acme.md", spaceMeeting)
	write(t, dir, "Library/Std.md", "- [ ] Library line #ot\n")
	write(t, dir, ".hidden/Page.md", "- [ ] Hidden #ot\n")
	// A vault folder made by `ot vault init` inside the space: its own.
	write(t, dir, "Tasks/.opentodo/state.json", `{"version":3}`)
	write(t, dir, "Tasks/Inbox.md", "- [ ] In the vault folder #ot [ot: \"t-x\"]\n")
	write(t, dir, "Plain.md", "No tasks here.\n- [ ] A checkbox of mine\n")

	rep, err := runFake(t, dir, f, sbSpaceState("ot"))
	if err != nil {
		t.Fatal(err)
	}
	journal := read(t, dir, "Journal/2026-12-29.md")
	if stripIDs(journal) != spaceJournal {
		t.Errorf("journal changed beyond the ids:\n%q\nwant\n%q", stripIDs(journal), spaceJournal)
	}
	if strings.Count(journal, `[ot: "`) != 1 || !strings.Contains(journal, "* [ ] Call Anna #ot [due: \"2026-12-30\"] [[People/Anna]] [ot: \"") {
		t.Errorf("journal ids:\n%s", journal)
	}
	meeting := read(t, dir, "Meetings/Acme.md")
	if stripIDs(meeting) != spaceMeeting || strings.Count(meeting, `[ot: "`) != 2 {
		t.Errorf("meeting:\n%q", meeting)
	}
	for rel, want := range map[string]string{"Library/Std.md": "- [ ] Library line #ot\n", ".hidden/Page.md": "- [ ] Hidden #ot\n", "Tasks/Inbox.md": "- [ ] In the vault folder #ot [ot: \"t-x\"]\n", "Plain.md": "No tasks here.\n- [ ] A checkbox of mine\n"} {
		if got := read(t, dir, rel); got != want {
			t.Errorf("%s changed:\n%q", rel, got)
		}
	}
	for _, rel := range []string{WholeFile, "Journal/" + WholeFile} {
		if _, err := os.Stat(filepath.Join(dir, rel)); err == nil {
			t.Errorf("%s was written: tasks of the app go to a vault folder", rel)
		}
	}

	anna := sbIDOf(t, journal, "Call Anna")
	offer := sbIDOf(t, meeting, "Send the offer")
	room := sbIDOf(t, meeting, "Book the room")
	titles := map[string]bool{}
	for _, op := range f.received {
		if op.Entity == "project" {
			t.Errorf("a folder became a project: %s %s", op.Field, op.Value)
		}
		if op.Entity == "task" && op.Field == "title" {
			titles[string(op.Value)] = true
		}
	}
	if len(titles) != 3 || rep.Created != 3 {
		t.Errorf("tasks made: %v (%d)", titles, rep.Created)
	}
	a := fieldsSent(f, anna)
	if a["title"] != `"Call Anna"` || a["project_id"] != "null" || a["due"] != `{"date":"2026-12-30"}` || a["labels"] != "[]" {
		t.Errorf("Call Anna sent %v", a)
	}
	var o map[string]string
	if json.Unmarshal([]byte(a["origin"]), &o) != nil || o["kind"] != "import" || o["provider"] != "silverbullet" || o["id"] != "Journal/2026-12-29" || o["title"] != "Journal/2026-12-29" {
		t.Errorf("origin %s", a["origin"])
	}
	labelNames := map[string]bool{}
	for _, op := range f.received {
		if op.Entity == "label" && op.Field == "name" {
			labelNames[strings.ToLower(string(op.Value))] = true
		}
	}
	if s := fieldsSent(f, offer); s["project_id"] != `"p-work"` || strings.Count(s["labels"], ",") != 0 || s["labels"] == "[]" || len(labelNames) != 1 || !labelNames[`"sales"`] {
		t.Errorf("Send the offer sent %v, labels made %v", s, labelNames)
	}
	if s := fieldsSent(f, room); s["completed_at"] == "" || s["completed_at"] == "null" {
		t.Errorf("Book the room not completed: %v", s)
	}
	raw, _ := os.ReadFile(StatePath(dir))
	var st struct {
		Version int    `json:"version"`
		Tag     string `json:"tag"`
	}
	if json.Unmarshal(raw, &st) != nil || st.Version != 4 || st.Tag != "ot" {
		t.Errorf("state version %d tag %q", st.Version, st.Tag)
	}

	// A second sync with nothing changed sends and writes nothing.
	n := len(f.received)
	if rep, err = runFake(t, dir, f, nil); err != nil || len(f.received) != n || rep.Written != 0 {
		t.Fatalf("idle sync: %v, %d ops, %d written", err, len(f.received)-n, rep.Written)
	}

	// The app renames Anna's task and moves it to Home; the page ticks the
	// offer and puts a custom state on the room's line.
	f.log = append(f.log, opAt(anna, "title", "Call Anna back", 50), opAt(anna, "project_id", "p-home", 50))
	meeting = strings.Replace(meeting, "- [ ] Send the offer", "- [x] Send the offer", 1)
	write(t, dir, "Meetings/Acme.md", meeting)
	if _, err := runFake(t, dir, f, nil); err != nil {
		t.Fatal(err)
	}
	journal2 := read(t, dir, "Journal/2026-12-29.md")
	// Written again in the vault's order: title, the text the app does not
	// keep, tags, attributes, the id last.
	wantLine := `* [ ] Call Anna back [[People/Anna]] [project: "Home"] #ot [due: "2026-12-30"] [ot: "` + anna + `"]`
	if !strings.Contains(journal2, wantLine) {
		t.Errorf("rewritten line:\n%s", journal2)
	}
	lines1, lines2 := strings.Split(journal, "\n"), strings.Split(journal2, "\n")
	if len(lines1) != len(lines2) {
		t.Fatalf("line count changed:\n%s", journal2)
	}
	for i := range lines1 {
		if lines1[i] != lines2[i] && !strings.Contains(lines2[i], "Call Anna back") {
			t.Errorf("line %d changed: %q → %q", i, lines1[i], lines2[i])
		}
	}
	if strings.Contains(journal2, "[origin") {
		t.Errorf("origin written on the page:\n%s", journal2)
	}
	if s := fieldsSent(f, offer); s["completed_at"] == "" || s["completed_at"] == "null" {
		t.Errorf("ticked offer not completed: %v", s)
	}

	// The line moved back to Work on the page; the tag taken off the room's
	// line takes its task out; a tagged line in the page written the other
	// way round reaches the right project.
	journal2 = strings.Replace(journal2, `[project: "Home"]`, `[project:: Work]`, 1)
	write(t, dir, "Journal/2026-12-29.md", journal2)
	meeting = read(t, dir, "Meetings/Acme.md")
	meeting = strings.Replace(meeting, "- [x] Book the room #ot", "- [x] Book the room", 1)
	write(t, dir, "Meetings/Acme.md", meeting)
	n = len(f.received)
	if _, err := runFake(t, dir, f, nil); err != nil {
		t.Fatal(err)
	}
	moved := false
	for _, op := range f.received[n:] {
		if op.EntityID == anna && op.Field == "project_id" && string(op.Value) == `"p-work"` {
			moved = true
		}
		if op.EntityID == room && op.Field == "deleted_at" {
			t.Errorf("a completed line taken out trashed its task")
		}
	}
	if !moved {
		t.Errorf("not moved back to Work: %v", f.received[n:])
	}
	if got := read(t, dir, "Meetings/Acme.md"); got != meeting {
		t.Errorf("meeting rewritten:\n%q", got)
	}

	// Trashed in the app: its line goes, nothing else of the page.
	before := read(t, dir, "Journal/2026-12-29.md")
	f.log = append(f.log, opAt(anna, "deleted_at", 1767000000000, 60))
	if _, err := runFake(t, dir, f, nil); err != nil {
		t.Fatal(err)
	}
	after := read(t, dir, "Journal/2026-12-29.md")
	var kept []string
	for l := range strings.SplitSeq(before, "\n") {
		if !strings.Contains(l, anna) {
			kept = append(kept, l)
		}
	}
	if after != strings.Join(kept, "\n") {
		t.Errorf("trashed line:\n%q\nwant\n%q", after, strings.Join(kept, "\n"))
	}
}

// TestSilverBulletSpaceTagAndStates: another tag, case ignored, and a custom
// state kept when the app changes the task.
func TestSilverBulletSpaceTagAndStates(t *testing.T) {
	f := &fake{log: project("p-work", "Work")}
	dir := t.TempDir()
	page := "- [ ] Not mine #ot\n* [DOING] Draft the talk #Todo [priority: 2]\n"
	write(t, dir, "Talks.md", page)
	if _, err := runFake(t, dir, f, sbSpaceState("todo")); err != nil {
		t.Fatal(err)
	}
	got := read(t, dir, "Talks.md")
	if stripIDs(got) != page || strings.Count(got, `[ot: "`) != 1 {
		t.Fatalf("page:\n%s", got)
	}
	id := sbIDOf(t, got, "Draft the talk")
	f.log = append(f.log, opAt(id, "title", "Draft the keynote", 50))
	if _, err := runFake(t, dir, f, nil); err != nil {
		t.Fatal(err)
	}
	if got = read(t, dir, "Talks.md"); !strings.Contains(got, `* [DOING] Draft the keynote #Todo [priority: 2] [ot: "`+id+`"]`) || !strings.HasPrefix(got, "- [ ] Not mine #ot\n") {
		t.Errorf("page:\n%s", got)
	}
	f.log = append(f.log, opAt(id, "completed_at", 1767000000000, 60))
	if _, err := runFake(t, dir, f, nil); err != nil {
		t.Fatal(err)
	}
	if got = read(t, dir, "Talks.md"); !strings.Contains(got, `* [x] Draft the keynote #Todo [priority: 2] [completed: "`) {
		t.Errorf("completed:\n%s", got)
	}
}

// TestSilverBulletSpaceEncrypted: an encrypted account gets the page origin
// sealed, never in plain text.
func TestSilverBulletSpaceEncrypted(t *testing.T) {
	f := &fake{}
	dir := t.TempDir()
	write(t, dir, "Day.md", "- [ ] Water the plants #ot\n")
	if _, err := runFakeC(t, dir, f, sbSpaceState("ot")); err != nil {
		t.Fatal(err)
	}
	for _, op := range f.received {
		if op.Field == "origin" {
			var s string
			if json.Unmarshal(op.Value, &s) != nil || !strings.HasPrefix(s, "enc:v1:") || strings.Contains(s, "Day") {
				t.Errorf("origin sent as %s", op.Value)
			}
			return
		}
	}
	t.Errorf("no origin sent")
}

func TestValidTag(t *testing.T) {
	for tag, want := range map[string]bool{"ot": true, "todo/work": true, "123": false, "a b": false, "": false, "#ot": false} {
		if ValidTag(tag) != want {
			t.Errorf("ValidTag(%q) = %v", tag, !want)
		}
	}
}

// TestSilverBulletSpaceReview covers what an independent review found: a
// tagged line under an untagged one is not a subtask of the tagged line above,
// a line copied from a vault folder keeps its task's project, templates are
// not read, and a shared project's origin goes as an object on an encrypted
// account.
func TestSilverBulletSpaceReview(t *testing.T) {
	var log []Op
	log = append(log, project("p-work", "Work")...)
	log = append(log, task("t1", "Thing", "p-work", nil)...)
	f := &fake{log: log}
	dir := t.TempDir()
	write(t, dir, "Nest.md", "- [ ] First #ot\n- [ ] Untagged parent\n  - [ ] Tagged child #ot\n")
	write(t, dir, "Copied.md", "- [ ] Thing #ot [ot: \"t1\"]\n")
	tmpl := "---\ntags: meta/template\n---\n- [ ] Review the week #ot\n"
	write(t, dir, "Templates/Weekly.md", tmpl)
	if _, err := runFake(t, dir, f, sbSpaceState("ot")); err != nil {
		t.Fatal(err)
	}
	child := sbIDOf(t, read(t, dir, "Nest.md"), "Tagged child")
	if p := fieldsSent(f, child)["parent_id"]; p != "null" {
		t.Errorf("tagged child nested under %s", p)
	}
	if p, ok := fieldsSent(f, "t1")["project_id"]; ok {
		t.Errorf("copied line moved its task to %s", p)
	}
	if got := read(t, dir, "Templates/Weekly.md"); got != tmpl {
		t.Errorf("template changed:\n%s", got)
	}

	shared := &fake{log: project("p-shared", "Shared"), shared: []string{"p-shared"}}
	sdir := t.TempDir()
	write(t, sdir, "Day.md", "- [ ] Team thing #ot [project: \"Shared\"]\n- [ ] Mine #ot\n")
	if _, err := runFakeC(t, sdir, shared, sbSpaceState("ot")); err != nil {
		t.Fatal(err)
	}
	page := read(t, sdir, "Day.md")
	team, mine := sbIDOf(t, page, "Team thing"), sbIDOf(t, page, "Mine")
	if o := fieldsSent(shared, team)["origin"]; !strings.HasPrefix(o, "{") {
		t.Errorf("shared origin sent as %s", o)
	}
	if o := fieldsSent(shared, mine)["origin"]; !strings.HasPrefix(o, `"enc:v1:`) {
		t.Errorf("own origin sent as %s", o)
	}
}
