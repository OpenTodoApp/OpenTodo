package sync

import (
	iofs "io/fs"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"
)

// serverWriters is every server path that writes ops through the op log, and
// why none of them writes a stored ciphertext again as a new op (OpenSpec
// change e2ee-rollback, task 4.3, design D3). A v2 envelope written by any of
// them takes its stamp as timestamp and is refused when that would not win
// (TestCiphertextStampIsTimestamp), so a replay cannot win; this list keeps the
// v1 values and the paths that copy stored values in view. A new caller fails
// TestNoServerPathReplaysEnvelope until it is reviewed and added here.
var serverWriters = map[string]string{
	"internal/a2a/worker.go":            "agent comments: the body is the message an agent sent, never a stored value",
	"internal/agenttools/apply.go":      "MCP and assistant writes: values are the caller's, client-sealed envelopes keep their stamp (D3)",
	"internal/calsync/cycle.go":         "calendar sync: values come from the external calendar, in plaintext",
	"internal/demo/seed.go":             "demo data: plaintext fixtures, never on an encrypted account",
	"internal/email/process.go":         "tasks from email: plaintext from the message",
	"internal/eventlink/eventlink.go":   "tasks that move with their event: due dates only, no content field",
	"internal/httpapi/sync_handlers.go": "sync push: devices' ops; a v2 value whose stamp is not its op's timestamp is refused (stamp_mismatch, task 2.1)",
	"internal/httpapi/applyrest.go":     "REST writes: values are the caller's, client-sealed envelopes keep their stamp (D3)",
	"internal/importer/service.go":      "imports: a v2 value is kept at its stamp only when it wins (WithStampTimestamps, task 2.4); a v1 value written over an own export (overwrite) is the user restoring their export, refused with every v1 write from the writer release (task 5.2)",
	"internal/issues/run.go":            "issue trackers: plaintext from the tracker",
	"internal/perfseed/notes.go":        "performance fixtures: plaintext, test servers only",
	"internal/perfseed/perfseed.go":     "performance fixtures: plaintext, test servers only",
	"internal/push/service.go":          "reminder bookkeeping: timestamps of a reminder, no content field",
	"internal/rules/routine_run.go":     "routine runs: values from the routine or a device run sealed with the device's clock (D3)",
	"internal/rules/routine_undo.go":    "routine undo: an earlier ciphertext is never put back, it is listed as not undoable (task 4.7)",
	"internal/rules/worker.go":          "rules: actions set no content field (rules.Plan)",
}

var applyCall = regexp.MustCompile(`\.(Apply|ApplyStrict)\b`)

// otherApply are files whose Apply is not the op log's.
var otherApply = map[string]string{
	"internal/agenttools/rest.go": "Registry.Apply, which writes through agenttools/apply.go",
	"internal/vault/engine.go":    "the vault's local store",
	"internal/vault/exchange.go":  "the vault's local store",
}

func TestNoServerPathReplaysEnvelope(t *testing.T) {
	root, err := filepath.Abs("../..")
	if err != nil {
		t.Fatal(err)
	}
	found := map[string]bool{}
	for _, dir := range []string{"internal", "cmd"} {
		err := filepath.WalkDir(filepath.Join(root, dir), func(path string, d iofs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if d.IsDir() || !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
				return nil
			}
			rel, _ := filepath.Rel(root, path)
			rel = filepath.ToSlash(rel)
			if strings.HasPrefix(rel, "internal/sync/") || otherApply[rel] != "" {
				return nil // the op log itself
			}
			b, err := os.ReadFile(path)
			if err != nil {
				return err
			}
			for line := range strings.SplitSeq(string(b), "\n") {
				if code := strings.TrimSpace(line); !strings.HasPrefix(code, "//") && applyCall.MatchString(code) {
					found[rel] = true
				}
			}
			return nil
		})
		if err != nil && !os.IsNotExist(err) {
			t.Fatal(err)
		}
	}
	var unknown, gone []string
	for f := range found {
		if serverWriters[f] == "" {
			unknown = append(unknown, f)
		}
	}
	for f := range serverWriters {
		if !found[f] {
			gone = append(gone, f)
		}
	}
	sort.Strings(unknown)
	sort.Strings(gone)
	if len(unknown) > 0 {
		t.Errorf("new server writers through the op log: %v; check that none writes a stored ciphertext again as a new op, then add it to serverWriters", unknown)
	}
	if len(gone) > 0 {
		t.Errorf("serverWriters lists files that no longer write: %v", gone)
	}
}
