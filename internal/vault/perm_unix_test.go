//go:build !windows

package vault

import (
	"os"
	"path/filepath"
	"testing"
)

// The vault's files hold tasks and notes in plain text: only the owner reads them.
func TestWriteAtomicIsOwnerOnly(t *testing.T) {
	p := filepath.Join(t.TempDir(), "Area", "Home.md")
	if err := writeAtomic(p, []byte("- [ ] Task\n")); err != nil {
		t.Fatal(err)
	}
	for path, want := range map[string]os.FileMode{p: 0o600, filepath.Dir(p): 0o700} {
		fi, err := os.Stat(path)
		if err != nil {
			t.Fatal(err)
		}
		if got := fi.Mode().Perm(); got&^want != 0 {
			t.Errorf("%s has mode %o, want at most %o", path, got, want)
		}
	}
}
