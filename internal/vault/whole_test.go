package vault

import (
	"os"
	"path/filepath"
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
