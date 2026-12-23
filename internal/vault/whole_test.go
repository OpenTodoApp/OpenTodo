package vault

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestWriteAtomicKeepsMode(t *testing.T) {
	p := filepath.Join(t.TempDir(), "Note.md")
	if err := os.WriteFile(p, []byte("a\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := writeAtomic(p, []byte("b\n")); err != nil {
		t.Fatal(err)
	}
	fi, err := os.Stat(p)
	if err != nil {
		t.Fatal(err)
	}
	if fi.Mode().Perm() != 0o644 {
		t.Fatalf("mode %v, want 0644", fi.Mode().Perm())
	}
}

func TestWholeBackupKeepsAPersonsOpenTodoFile(t *testing.T) {
	dir := t.TempDir()
	e := &engine{o: Options{Dir: dir}, disk: map[string][]byte{WholeFile: []byte("my own list\n")}}
	if err := e.backup(WholeFile); err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(BackupDir), WholeFile))
	if err != nil || string(b) != "my own list\n" {
		t.Fatalf("backup %q, %v", b, err)
	}
}

func TestWholeScanLeavesNotesThatAreNotUTF8(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "Latin.md"), []byte("caf\xe9\n- [ ] Buy bread\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "Fine.md"), []byte("- [ ] Buy milk\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	st := &State{Whole: true, Files: map[string]FileState{}}
	e := &engine{o: Options{Dir: dir, Now: time.Now}, st: st, rep: &Report{Warnings: []string{}, Events: []Event{}}}
	e.whole = loadWholeConfig(dir, nil)
	if err := e.scan(); err != nil {
		t.Fatal(err)
	}
	if _, ok := e.disk["Latin.md"]; ok || !e.kept["Latin.md"] {
		t.Fatalf("Latin.md read: kept=%v", e.kept)
	}
	if !e.changed["Fine.md"] || len(e.rep.Warnings) != 1 {
		t.Fatalf("changed %v, warnings %v", e.changed, e.rep.Warnings)
	}
}

// A note saved during a whole vault's sync gets its new lines' ids, never a
// line in a code block that looks the same.
func TestWholeSaveDuringSyncSkipsCode(t *testing.T) {
	c := &vxCase{Name: "t", Loc: "UTC", User: "user-1"}
	r := newRec(t, c)
	note := "```\n- [ ] Buy milk\n```\n- [ ] Buy milk\n"
	r.write("Work/A.md", note)
	during(t, func() {
		if err := os.WriteFile(filepath.Join(r.dir, "Work", "A.md"), []byte(note+"saved meanwhile\n"), 0o644); err != nil {
			t.Fatal(err)
		}
	})
	r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
	got := r.read("Work/A.md")
	code, rest, _ := strings.Cut(got, "```\n- [ ] Buy milk\n```\n")
	if code != "" || !strings.HasPrefix(rest, "- [ ] Buy milk "+markID+" ") || !strings.HasSuffix(rest, "\nsaved meanwhile\n") {
		t.Fatalf("note:\n%s", got)
	}
}

func TestWholeDryRunWarnsOfTheBrake(t *testing.T) {
	c := &vxCase{Name: "t", Loc: "UTC", User: "user-1"}
	r := newRec(t, c)
	var b strings.Builder
	for i := range 25 {
		fmt.Fprintf(&b, "- [ ] Chore %d\n", i)
	}
	r.write("Chores/List.md", b.String())
	r.sync(vxOpts{name: "init", init: true, whole: true, device: "vault:vectors"})
	r.remove("Chores/List.md")
	st := r.sync(vxOpts{name: "dry", dryRun: true})
	if !strings.Contains(strings.Join(st.Want.Report.Warnings, "\n"), "would trash 25 tasks") {
		t.Fatalf("warnings %v", st.Want.Report.Warnings)
	}
}
