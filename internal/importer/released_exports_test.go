package importer

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The export format guarantee (OpenSpec change `stability-contract`, design D6;
// docs/stability.md "The export format"): every version 1 export a released
// version wrote still imports. The upgrade fixtures keep each minor version's
// own export (internal/store/testdata/upgrade/<minor>/export.json, written by
// scripts/release/upgrade-fixture.sh); each is imported into an empty account
// and everything in it must arrive through the operation log. Comments arrive
// when the importing account wrote them (import-own-comments D1); the fixtures'
// comments are another account's, so the preview counts them instead, and the
// same file with its comments rewritten to the importing account brings them back.

func TestReleasedExportsImport(t *testing.T) {
	files, err := filepath.Glob("../store/testdata/upgrade/*/export.json")
	if err != nil || len(files) == 0 {
		t.Fatal("no released exports under internal/store/testdata/upgrade")
	}
	for _, f := range files {
		t.Run(filepath.Base(filepath.Dir(f)), func(t *testing.T) { checkReleasedExport(t, f) })
	}
}

func checkReleasedExport(t *testing.T, file string) {
	raw, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	var doc map[string]json.RawMessage
	if err := json.Unmarshal(raw, &doc); err != nil {
		t.Fatal(err)
	}
	var format string
	var version int
	_ = json.Unmarshal(doc["format"], &format)
	_ = json.Unmarshal(doc["version"], &version)
	if format != "opentodo-export" || version != 1 {
		t.Fatalf("%s: format %q version %d, want opentodo-export 1", file, format, version)
	}
	h := newHarness(t)
	plan, err := h.svc.Preview(context.Background(), h.uid, raw, Options{})
	if err != nil {
		t.Fatalf("%s: preview: %v", file, err)
	}
	if n := liveIn(t, doc["comments"]); n > 0 && !slices.ContainsFunc(plan.Notes, func(s string) bool {
		return strings.HasSuffix(s, fmt.Sprintf(", %d by %s not imported", n, plural(n, "another person", "other people")))
	}) {
		t.Errorf("%s: the preview does not report the %d comments it leaves out: %v", file, n, plan.Notes)
	}
	if n := liveIn(t, doc["comments"]); n > 0 {
		checkOwnComments(t, file, doc, n)
	}
	job := h.run(string(raw), Options{})
	if job.Status != "done" {
		t.Fatalf("%s: import %s: %+v", file, job.Status, job)
	}
	// Every live (not deleted) entity of the file arrives.
	for key, entity := range map[string]string{
		"projects": "project", "sections": "section", "labels": "label", "tasks": "task",
		"time_entries": "time_entry", "reminders": "reminder",
	} {
		want := liveIn(t, doc[key])
		if want < 0 {
			continue // the version did not export this list
		}
		if got := len(h.list(entity, false)); got != want {
			t.Errorf("%s: %d %s imported, the file has %d", filepath.Dir(file), got, key, want)
		}
	}
	// The default workspace's items land in the importing account's default;
	// every other workspace is the account's own afterwards.
	var exported []ExportedWorkspace
	_ = json.Unmarshal(doc["workspaces"], &exported)
	mine, err := h.sync.Workspaces(context.Background(), h.uid)
	if err != nil {
		t.Fatal(err)
	}
	for _, w := range exported {
		if !w.Default && !slices.ContainsFunc(mine, func(m opsync.Workspace) bool { return strings.EqualFold(m.Name, w.Name) }) {
			t.Errorf("%s: workspace %q did not arrive", filepath.Dir(file), w.Name)
		}
	}
	// Nothing arrived around the operation log: every imported row has ops.
	for _, entity := range []string{"project", "section", "label", "task"} {
		for _, e := range h.list(entity, false) {
			if h.count(`SELECT COUNT(*) FROM ops WHERE entity = ? AND entity_id = ?`, entity, idOf(e)) == 0 {
				t.Errorf("%s: %s %s has no ops", filepath.Dir(file), entity, idOf(e))
			}
		}
	}
}

// checkOwnComments imports the export with its comments written by the
// importing account: the n live comments arrive, with their ops.
func checkOwnComments(t *testing.T, file string, doc map[string]json.RawMessage, n int) {
	t.Helper()
	h := newHarness(t)
	var comments []map[string]any
	if err := json.Unmarshal(doc["comments"], &comments); err != nil {
		t.Fatal(err)
	}
	for _, c := range comments {
		c["author_id"] = h.uid
	}
	own := maps.Clone(doc)
	own["comments"], _ = json.Marshal(comments)
	raw, _ := json.Marshal(own)
	if job := h.run(string(raw), Options{}); job.Status != StatusDone {
		t.Fatalf("%s: import with own comments %s: %+v", file, job.Status, job)
	}
	got := h.list("comment", false)
	if len(got) != n {
		t.Errorf("%s: %d own comments imported, the file has %d", filepath.Dir(file), len(got), n)
	}
	for _, c := range got {
		if h.count(`SELECT COUNT(*) FROM ops WHERE entity = 'comment' AND entity_id = ?`, idOf(c)) == 0 {
			t.Errorf("%s: comment %s has no ops", filepath.Dir(file), idOf(c))
		}
	}
}

// liveIn counts the entries of an export list without deleted_at; -1 when the
// list is absent.
func liveIn(t *testing.T, raw json.RawMessage) int {
	t.Helper()
	if raw == nil {
		return -1
	}
	var list []map[string]any
	if err := json.Unmarshal(raw, &list); err != nil {
		t.Fatal(err)
	}
	n := 0
	for _, e := range list {
		if e["deleted_at"] == nil {
			n++
		}
	}
	return n
}

func idOf(e opsync.Entity) string {
	var id string
	_ = json.Unmarshal(e["id"], &id)
	return id
}
