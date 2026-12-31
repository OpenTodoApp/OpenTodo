package vault

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func sbParse(t *testing.T, s string) Line {
	t.Helper()
	h, content, ok := FormatSilverBullet.taskHead(s)
	if !ok {
		t.Fatalf("not a SilverBullet task line: %q", s)
	}
	return FormatSilverBullet.parseLine(h, content)
}

// TestSilverBulletLines covers the SilverBullet task line: attributes with one
// or two colons, quoted or not, the id as `ot`, custom states, `*` bullets and
// the vault's order on print.
func TestSilverBulletLines(t *testing.T) {
	l := sbParse(t, `* [ ] Submit statistics #work [due: "2026-12-21"] [priority: 1] [time:: 09:30] [estimate: 45m] [ot: "t-a1b2"]`)
	if l.Title != "Submit statistics" || l.Due != "2026-12-21" || l.Priority != 1 || l.Time != "09:30" || l.Estimate != "45m" || l.ID != "t-a1b2" || l.Bullet != "*" || len(l.Tags) != 1 || l.Tags[0] != "work" {
		t.Fatalf("parsed %+v", l)
	}
	if got, want := printSB(l), `* [ ] Submit statistics #work [due: "2026-12-21"] [time: "09:30"] [estimate: "45m"] [priority: 1] [ot: "t-a1b2"]`; got != want {
		t.Errorf("printed\n %s\nwant\n %s", got, want)
	}
	// Unquoted dates, single quotes and every mapped field read back.
	l = sbParse(t, `- [x] Pay rent [due: 2026-12-01] [start: '2026-11-28'] [deadline: "2026-12-03"] [repeat: "every month"] [blocked: "a,b"] [created: 2026-11-01] [completed: "2026-12-01"] [evening: true] [energy: low] [sector: 2026-W49] [span: true] [ot: r1]`)
	want := Line{Done: true, Title: "Pay rent", Due: "2026-12-01", Start: "2026-11-28", Deadline: "2026-12-03", Recur: "every month", Blocked: []string{"a", "b"}, Created: "2026-11-01", DoneDate: "2026-12-01", Evening: true, Energy: "low", Sector: "2026-W49", Span: "true", ID: "r1"}
	if l.Title != want.Title || l.Due != want.Due || l.Start != want.Start || l.Deadline != want.Deadline || l.Recur != want.Recur || strings.Join(l.Blocked, ",") != "a,b" || l.Created != want.Created || l.DoneDate != want.DoneDate || !l.Evening || l.Energy != "low" || l.Sector != want.Sector || l.Span != "true" || l.ID != "r1" || !l.Done {
		t.Fatalf("parsed %+v", l)
	}
	again := sbParse(t, printSB(l))
	if printSB(again) != printSB(l) {
		t.Errorf("not stable:\n %s\n %s", printSB(l), printSB(again))
	}
	// A custom state is open and kept; X is done.
	l = sbParse(t, `- [IN PROGRESS] Charge the camera [ot: "c1"]`)
	if l.Done || l.State != "IN PROGRESS" || printSB(l) != `- [IN PROGRESS] Charge the camera [ot: "c1"]` {
		t.Errorf("custom state: %+v → %s", l, printSB(l))
	}
	l.Done = true
	if got := printSB(l); got != `- [x] Charge the camera [ot: "c1"]` {
		t.Errorf("completed custom state printed %s", got)
	}
	if l = sbParse(t, `- [X] Done [ot: "c2"]`); !l.Done || l.State != "" {
		t.Errorf("X: %+v", l)
	}
	// Unknown attributes, wiki links and a priority SilverBullet users write
	// in words stay as written after the title.
	l = sbParse(t, `- [ ] Read chapter 3 [[Statistics/Script]] [priority: high] [mood: "ok"] [ot: "r3"]`)
	if l.Title != "Read chapter 3" || l.Trailing != `[[Statistics/Script]] [priority: high] [mood: "ok"]` || l.Priority != 0 {
		t.Errorf("unknown kept: %+v", l)
	}
	if got := printSB(l); got != `- [ ] Read chapter 3 [[Statistics/Script]] [priority: high] [mood: "ok"] [ot: "r3"]` {
		t.Errorf("printed %s", got)
	}
	// A title that looks like an attribute is escaped and reads back.
	l = Line{Title: `Fix [due: soon] label`, ID: "e1"}
	if back := sbParse(t, printSB(l)); back.Title != l.Title || back.Due != "" {
		t.Errorf("escaped title %q read back as %+v", printSB(l), back)
	}
	// Read-only values round-trip exactly, quotes and brackets included.
	l = Line{Title: "Visit", ID: "v1", ReadOnly: map[string]string{"location": `Café "Al [Porto]"`, "origin": `https://x.test/a\b`}}
	if back := sbParse(t, printSB(l)); back.ReadOnly["location"] != l.ReadOnly["location"] || back.ReadOnly["origin"] != l.ReadOnly["origin"] {
		t.Errorf("read-only %q → %+v", printSB(l), back.ReadOnly)
	}
	// Lines that are not tasks yet, or not tasks at all.
	for _, s := range []string{"* [ ]", "- [ ]   ", "- [link](https://x.test)", "- [a:b] x", "+ [ ] note box", "- [ x] spaced"} {
		if FormatSilverBullet.isTask(s) {
			t.Errorf("%q read as a task", s)
		}
	}
	// Obsidian's emoji are text in the SilverBullet format.
	if l = sbParse(t, `- [ ] Old 📅 2026-01-01`); l.Due != "" || l.Title != "Old 📅 2026-01-01" {
		t.Errorf("emoji read as a field: %+v", l)
	}
}

func sbVault(t *testing.T, log []Op) (string, *fake) {
	t.Helper()
	dir := t.TempDir()
	st := NewState("default", "http://x")
	st.Format = FormatSilverBullet
	f := &fake{log: log}
	if _, err := runFake(t, dir, f, st); err != nil {
		t.Fatal(err)
	}
	return dir, f
}

func read(t *testing.T, dir, rel string) string {
	t.Helper()
	b, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(rel)))
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func write(t *testing.T, dir, rel, text string) {
	t.Helper()
	p := filepath.Join(dir, filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
}

// TestSilverBulletVault syncs a vault in the SilverBullet format: the page
// beside its sub-projects' folder, attributes both ways, custom states and
// bullets kept, Library left alone and a newer state version.
func TestSilverBulletVault(t *testing.T) {
	var log []Op
	log = append(log, project("p-work", "Work")...)
	log = append(log, row("project", "p-launch", map[string]any{"name": "Launch", "color": "#22c55e", "archived": false, "parent_id": "p-work", "position": 1000, "deleted_at": nil})...)
	log = append(log, task("t1", "Submit statistics", "p-work", map[string]any{"due": map[string]any{"date": "2026-12-21"}, "priority": 1})...)
	log = append(log, task("t2", "Write slides", "p-launch", nil)...)
	dir, f := sbVault(t, log)
	write(t, dir, "Library/Config.md", "- [ ] Not a task of mine\n")
	work := read(t, dir, "Work.md")
	if !strings.Contains(work, `- [ ] Submit statistics [due: "2026-12-21"] [priority: 1] [ot: "t1"]`) {
		t.Fatalf("Work.md:\n%s", work)
	}
	if _, err := os.Stat(filepath.Join(dir, "Work", "Work.md")); err == nil {
		t.Errorf("a folder note was written")
	}
	if !strings.Contains(read(t, dir, "Work/Launch.md"), `- [ ] Write slides [ot: "t2"]`) {
		t.Errorf("Work/Launch.md:\n%s", read(t, dir, "Work/Launch.md"))
	}
	raw, _ := os.ReadFile(StatePath(dir))
	var st struct {
		Version int    `json:"version"`
		Format  string `json:"format"`
	}
	if json.Unmarshal(raw, &st) != nil || st.Version != 3 || st.Format != "silverbullet" {
		t.Errorf("state version %d format %q", st.Version, st.Format)
	}

	// Edits in SilverBullet: a state, a bullet, an unquoted date, a new line
	// with a link and a line still being typed.
	work = strings.Replace(work, `- [ ] Submit statistics [due: "2026-12-21"] [priority: 1] [ot: "t1"]`,
		`* [DOING] Submit statistics [due: 2026-12-22] [priority: 1] [ot: "t1"]`+"\n- [ ] Call Anna [[People/Anna]] [deadline: \"2026-12-30\"]\n* [ ]", 1)
	write(t, dir, "Work.md", work)
	// A new page in Work's folder is a sub-project of Work; a page named like
	// its folder is a sub-project too, not Work's page.
	write(t, dir, "Work/Hiring.md", "- [ ] Post the job\n")
	write(t, dir, "Work/Work.md", "- [ ] Inner\n")
	rep, err := runFake(t, dir, f, nil)
	if err != nil {
		t.Fatal(err)
	}
	if got := fieldsSent(f, "t1"); got["due"] != `{"date":"2026-12-22"}` {
		t.Errorf("t1 sent %v (%v)", got, rep.Warnings)
	}
	work = read(t, dir, "Work.md")
	if !strings.Contains(work, `* [DOING] Submit statistics [due: "2026-12-22"] [priority: 1] [ot: "t1"]`) {
		t.Errorf("state or bullet not kept:\n%s", work)
	}
	if !strings.Contains(work, `- [ ] Call Anna [[People/Anna]] [deadline: "2026-12-30"] [ot: "`) {
		t.Errorf("new line has no id:\n%s", work)
	}
	if !strings.Contains(work, "\n* [ ]\n") {
		t.Errorf("the empty line being typed was not left as it is:\n%s", work)
	}
	if read(t, dir, "Library/Config.md") != "- [ ] Not a task of mine\n" {
		t.Errorf("Library was touched")
	}
	parents := map[string]string{}
	names := map[string]string{}
	for _, op := range f.received {
		if op.Entity == "project" && op.Field == "parent_id" {
			parents[op.EntityID] = string(op.Value)
		}
		if op.Entity == "project" && op.Field == "name" {
			names[op.EntityID] = string(op.Value)
		}
	}
	created := 0
	for id, n := range names {
		if n == `"Hiring"` || n == `"Work"` {
			created++
			if parents[id] != `"p-work"` {
				t.Errorf("project %s %s has parent %s", id, n, parents[id])
			}
		}
		if n == `"Library"` || n == `"Config"` {
			t.Errorf("a Library page became a project")
		}
	}
	if created != 2 {
		t.Errorf("projects made: %v", names)
	}

	// The app completes the task: the state gives way to [x] and the date.
	var done []Op
	raw2, _ := json.Marshal(float64(1766404800000))
	done = append(done, Op{ID: "done-t1", Entity: "task", EntityID: "t1", Field: "completed_at", Value: raw2, TS: 99, Device: "phone"})
	f.log = append(f.log, done...)
	if _, err := runFake(t, dir, f, nil); err != nil {
		t.Fatal(err)
	}
	if work = read(t, dir, "Work.md"); !strings.Contains(work, `* [x] Submit statistics [due: "2026-12-22"] [priority: 1] [completed: "2025-12-22"] [ot: "t1"]`) {
		t.Errorf("completion:\n%s", work)
	}
}

// TestSilverBulletRefusals: TaskNotes is Obsidian's, and an older reader
// cannot open a SilverBullet vault while an Obsidian vault stays version 2.
func TestSilverBulletRefusals(t *testing.T) {
	dir, _ := sbVault(t, project("p1", "Home"))
	if _, err := LinkTaskNotes(dir, t.TempDir(), false); !errors.Is(err, ErrTaskNotesFormat) {
		t.Errorf("tasknotes: %v", err)
	}
	ob := t.TempDir()
	if _, err := runFake(t, ob, &fake{log: project("p1", "Home")}, NewState("default", "http://x")); err != nil {
		t.Fatal(err)
	}
	raw, _ := os.ReadFile(StatePath(ob))
	if !strings.Contains(string(raw), `"version":2`) || strings.Contains(string(raw), `"format"`) {
		t.Errorf("obsidian state: %s", raw)
	}
	if _, err := ParseFormat("logseq"); err == nil {
		t.Errorf("logseq accepted")
	}
	write(t, ob, ".opentodo/state.json", `{"version":3,"device":"vault:a","format":"logseq"}`)
	if _, err := LoadState(ob); !errors.Is(err, ErrNewerState) {
		t.Errorf("unknown format: %v", err)
	}
}

// FuzzSilverBulletLine: in the SilverBullet format, print(parse(x)) keeps
// every synced field and settles, as FuzzParseLine for Obsidian.
func FuzzSilverBulletLine(f *testing.F) {
	for _, s := range []string{
		`Submit statistics #work [due: "2026-12-21"] [priority: 1] [ot: "t-a1b2"]`,
		`Pay [due: 2026-12-01] [start:: '2026-11-28'] [repeat: "every month"] [blocked: "a,b"] [completed: 2026-12-01] [ot: r1]`,
		`Read [[Statistics/Script]] [priority: high] [mood: "o\"k"] [location: "Café [x]"] [field:Cost: "3"] [ot: "r3"]`,
		`\[due: x] [someday: true] [evening: true] [daypart: morning] [tz: "Europe/Rome"] [time: "09:00"]`,
	} {
		f.Add(s, "x", "-")
		f.Add(s, "DOING", "*")
	}
	f.Fuzz(func(t *testing.T, content, state, bullet string) {
		if strings.ContainsAny(content, "\r\n") || strings.ContainsAny(state, "\r\n") {
			return
		}
		h, c, ok := FormatSilverBullet.taskHead(bullet + " [" + state + "] " + content)
		if !ok {
			return
		}
		l := FormatSilverBullet.parseLine(h, c)
		printed := printSB(l)
		h2, again, ok := FormatSilverBullet.taskHead(printed)
		if !ok {
			t.Fatalf("printed %q is not a task line (content %q)", printed, content)
		}
		l2 := FormatSilverBullet.parseLine(h2, again)
		p2 := printSB(l2)
		if h3, c3, _ := FormatSilverBullet.taskHead(p2); printSB(FormatSilverBullet.parseLine(h3, c3)) != p2 {
			t.Fatalf("print does not settle:\n in  %q\n 1st %q\n 2nd %q", content, printed, p2)
		}
		norm := func(l Line) Line {
			if l.Priority == 4 {
				l.Priority = 0
			}
			l.Has, l.Trailing = nil, ""
			if !l.Done {
				l.DoneDate = ""
			}
			return l
		}
		if a, b := norm(l), norm(l2); !reflect.DeepEqual(a, b) {
			t.Fatalf("fields change through print:\n in  %q\n out %q\n %+v\n %+v", content, printed, a, b)
		}
	})
}

// FuzzSilverBulletDoc: a SilverBullet document keeps its tasks through a
// print and settles, as FuzzParseDoc for Obsidian.
func FuzzSilverBulletDoc(f *testing.F) {
	f.Add("---\nopentodo-id: p1\n---\n\nprose\n\n* [ ] a [ot: \"1\"]\n  note\n\n  - [ ] in note? no, sub\n  + [ ] note box\n  - [DOING] b [ot: 2]\n## Next week\n- [ ] c\n* [ ]\n")
	f.Add("- [x] done [completed: 2026-01-01] [ot: \"x\"]\n  * [ ] sub [due: \"2026-01-02\"]\n")
	isSection := func(name string) bool { return name == "Next week" }
	type task struct {
		Line
		Note string
	}
	tasks := func(d *Doc) []task {
		var out []task
		d.Walk(func(_ *Block, _, n *Node) {
			l := n.Line
			l.Has, l.Trailing, l.Indent = nil, "", ""
			if l.Priority == 4 {
				l.Priority = 0
			}
			if !l.Done {
				l.DoneDate = ""
			}
			out = append(out, task{l, n.NoteText()})
		})
		return out
	}
	f.Fuzz(func(t *testing.T, text string) {
		d1 := parseDoc(text, isSection, FormatSilverBullet)
		// A sync gives every line an id before it prints it.
		n := 0
		d1.Walk(func(_ *Block, _, nd *Node) {
			if nd.Line.ID == "" {
				n++
				nd.Line.ID = fmt.Sprintf("new%d", n)
			}
		})
		p1 := d1.Print()
		d2 := parseDoc(p1, isSection, FormatSilverBullet)
		p2 := d2.Print()
		if !reflect.DeepEqual(tasks(d1), tasks(d2)) {
			t.Fatalf("tasks change through print:\n in  %q\n out %q", text, p1)
		}
		if p3 := parseDoc(p2, isSection, FormatSilverBullet).Print(); p3 != p2 {
			t.Fatalf("print does not settle:\n in  %q\n 1st %q\n 2nd %q\n 3rd %q", text, p1, p2, p3)
		}
	})
}
