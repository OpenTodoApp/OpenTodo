package importer

import (
	"context"
	"encoding/json"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The readable copy round trip (OpenSpec change readable-export): the web test
// web/src/lib/readableExport.test.ts builds a readable export of an encrypted
// account from its device data and writes it here; the importer reads it like
// any own export and the titles and notes arrive in plaintext.

const readableDir = "testdata/readable-export/"

func titles(list []opsync.Entity, field string) map[string]string {
	out := map[string]string{}
	for _, e := range list {
		var id, v string
		_ = json.Unmarshal(e["id"], &id)
		_ = json.Unmarshal(e[field], &v)
		out[id] = v
	}
	return out
}

func TestReadableExportImports(t *testing.T) {
	raw, err := os.ReadFile(readableDir + "export.json")
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(raw), "enc:v") || strings.Contains(string(raw), "Forged by server") {
		t.Fatal("the readable export holds an envelope or the server's text")
	}
	h := newHarness(t)
	plan, err := h.svc.Preview(context.Background(), h.uid, raw, Options{})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Format != "opentodo" {
		t.Fatalf("format %q, want opentodo", plan.Format)
	}
	job := h.run(string(raw), Options{})
	if job.Status != "done" {
		t.Fatalf("import %s: %+v", job.Status, job)
	}
	tasks := h.list("task", false)
	got := titles(tasks, "title")
	for id, want := range map[string]string{
		"507cacc3-af8f-4efd-ba15-62cdb90a1626": "Prune the roses",
		"bd6be216-536d-4e11-ada9-b2a6aef965f9": `Buy "milk", eggs`,
		// The skeleton's plaintext was forged by the server; the device's title won.
		"a6a6a6a6-0000-4000-8000-000000000006": "Real title",
	} {
		if got[id] != want {
			t.Errorf("task %s: title %q, want %q", id, got[id], want)
		}
	}
	if d := titles(tasks, "description")["507cacc3-af8f-4efd-ba15-62cdb90a1626"]; !strings.HasPrefix(d, "Before the frost.") {
		t.Errorf("task note %q", d)
	}
	if n := titles(h.list("note", false), "title")["e4f5a6b7-1c2d-4e3f-8a9b-0c1d2e3f4a5b"]; n != "Ideas" {
		t.Errorf("note title %q, want Ideas", n)
	}
	if n := titles(h.list("project", false), "name")["2d0e1176-7a5f-49ae-8e4b-690b35b92f2c"]; n != "Garden" {
		t.Errorf("project name %q, want Garden", n)
	}
	for _, kind := range []string{"task", "note", "project", "label", "section"} {
		for _, e := range h.list(kind, true) {
			for f, v := range e {
				var s string
				if json.Unmarshal(v, &s) == nil && e2ee.IsEnvelope(s) {
					t.Errorf("%s %s: %s is ciphertext", kind, e["id"], f)
				}
			}
		}
	}
}

func TestReadableExportTasksCSVImports(t *testing.T) {
	raw, err := os.ReadFile(readableDir + "tasks.csv")
	if err != nil {
		t.Fatal(err)
	}
	h := newHarness(t)
	job := h.run(string(raw), Options{})
	if job.Status != "done" {
		t.Fatalf("import %s: %+v", job.Status, job)
	}
	tasks := h.list("task", false)
	byTitle := map[string]opsync.Entity{}
	for _, e := range tasks {
		var s string
		_ = json.Unmarshal(e["title"], &s)
		byTitle[s] = e
	}
	roses, milk := byTitle["Prune the roses"], byTitle[`Buy "milk", eggs`]
	if roses == nil || milk == nil {
		t.Fatalf("tasks %v", byTitle)
	}
	if _, trashed := byTitle["In the Trash"]; trashed {
		t.Error("a task in the Trash was written to the CSV")
	}
	var due struct{ Date, Time string }
	_ = json.Unmarshal(roses["due"], &due)
	if due.Date != "2026-11-20" || due.Time != "09:30" {
		t.Errorf("due %+v", due)
	}
	if string(roses["priority"]) != "1" {
		t.Errorf("priority %s", roses["priority"])
	}
	var desc string
	_ = json.Unmarshal(milk["description"], &desc)
	if !strings.Contains(desc, "Line one") || !strings.Contains(desc, "Line two") {
		t.Errorf("description %q", desc)
	}
	if opsync.IsNull(milk["completed_at"]) {
		t.Error("the completed task arrived open")
	}
	var parent string
	_ = json.Unmarshal(milk["parent_id"], &parent)
	var rosesID string
	_ = json.Unmarshal(roses["id"], &rosesID)
	if parent != rosesID {
		t.Errorf("parent %q, want %q", parent, rosesID)
	}
	// The formula guard comes off, and a label with a comma stays one label.
	if byTitle["=1+1 is two"] == nil {
		t.Errorf("the defused title did not come back: %v", byTitle)
	}
	if got := labelNamesOf(t, h, milk); !slices.Equal(got, []string{"Errands, town", "Home"}) {
		t.Errorf("labels %v", got)
	}
	var rec, deadline, start string
	_ = json.Unmarshal(milk["recurrence"], &rec)
	_ = json.Unmarshal(milk["deadline"], &deadline)
	_ = json.Unmarshal(milk["start"], &start)
	if rec == "" || deadline != "2026-12-01" || start != "2026-11-25" {
		t.Errorf("recurrence %q, deadline %q, start %q", rec, deadline, start)
	}
	if n := countReminders(h, rosesID) + countReminders(h, idOfEntity(milk)); n != 2 {
		t.Errorf("%d reminders, want 2", n)
	}
	if len(h.list("project", false)) != 1 {
		t.Errorf("projects %d, want Garden", len(h.list("project", false)))
	}
}

func idOfEntity(e opsync.Entity) string {
	var id string
	_ = json.Unmarshal(e["id"], &id)
	return id
}

func countReminders(h *harness, taskID string) int {
	n := 0
	for _, r := range h.list("reminder", false) {
		var id string
		_ = json.Unmarshal(r["task_id"], &id)
		if id == taskID {
			n++
		}
	}
	return n
}

func labelNamesOf(t *testing.T, h *harness, task opsync.Entity) []string {
	t.Helper()
	names := titles(h.list("label", false), "name")
	var ids []string
	_ = json.Unmarshal(task["labels"], &ids)
	var out []string
	for _, id := range ids {
		out = append(out, names[id])
	}
	slices.Sort(out)
	return out
}

func TestUnDefuse(t *testing.T) {
	for in, want := range map[string]string{
		"'=1+1": "=1+1", "'+31": "+31", "'@home": "@home", "'\tx": "\tx", "''=x": "'=x",
		"'quoted'": "'quoted'", "it's": "it's", "- list": "- list", "=raw": "=raw", "'": "'",
		"'@john": "@john", "'-A1": "-A1", "'--x": "--x", "''-x": "'-x",
		"'- item": "'- item", "'-30": "'-30", "'-\tx": "'-\tx", "'-": "'-",
	} {
		if got := unDefuse(in); got != want {
			t.Errorf("unDefuse(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestSplitLabelCell(t *testing.T) {
	for in, want := range map[string][]string{
		"home, work":            {"home", "work"},
		`Home, "Errands, town"`: {"Home", "Errands, town"},
		`"Say ""hi""", @next`:   {`Say "hi"`, "next"},
		"":                      nil,
	} {
		if got := splitLabelCell(in); !slices.Equal(got, want) {
			t.Errorf("splitLabelCell(%q) = %q, want %q", in, got, want)
		}
	}
}
