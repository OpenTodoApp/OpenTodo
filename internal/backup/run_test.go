package backup

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

// TestLocalBackupRenamesTempFile verifies that a local folder backup closes
// the temporary archive file before renaming it into place (required on
// Windows, where renaming an open handle fails with a sharing violation).
func TestLocalBackupRenamesTempFile(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	destDir := filepath.Join(t.TempDir(), "OpenTodo Backup")
	set := DefaultSettings()
	set.Local.Dir = destDir
	if _, err := e.svc.SaveSettings(ctx, set, SecretUpdate{}); err != nil {
		t.Fatal(err)
	}
	r, err := e.svc.RunNow(ctx, KindManual)
	if err != nil {
		t.Fatal(err)
	}
	if r.Status != StatusSucceeded {
		t.Fatalf("run = %+v, want succeeded", r)
	}
	entries, err := os.ReadDir(destDir)
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 1 || entries[0].Name() != r.ArchiveName {
		t.Fatalf("destination holds %v, want only %s", entries, r.ArchiveName)
	}
	info, err := os.Stat(filepath.Join(destDir, r.ArchiveName))
	if err != nil {
		t.Fatal(err)
	}
	if r.Bytes == 0 || info.Size() != r.Bytes {
		t.Fatalf("archive size = %d, run.Bytes = %d, want non-zero equal", info.Size(), r.Bytes)
	}
}
