package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"strings"
	"testing"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Each event names the task as it was then (OpenSpec activity-title-then): on
// all four activity routes, renames, a comment and a time entry carry the title
// of their time across pages, taskTitle stays the current title, and a title
// held in a scope the caller cannot read never reaches them.
func TestActivityTitleThen(t *testing.T) {
	w := newWorkspaceActivityEnv(t)
	ctx := context.Background()
	alice, bob := w.ids["alice"], w.ids["bob"]
	base := time.Now().Add(-time.Hour).UnixMilli()
	n := 0
	op := func(entity, id, field, value string, ts int64, device string) opsync.Op {
		n++
		return opsync.Op{ID: fmt.Sprintf("tt-%d", n), Entity: entity, EntityID: id, Field: field, Value: json.RawMessage(value), TS: ts, Device: device}
	}
	apply := func(user string, ops ...opsync.Op) {
		t.Helper()
		res, err := w.alice.sync.Apply(ctx, user, ops)
		if err != nil || len(res.Rejected) != 0 {
			t.Fatalf("apply: %+v, %v", res, err)
		}
	}
	const task = "renamed"
	apply(alice, op("task", task, "title", `"Title 1"`, base, "A"), op("task", task, "project_id", fmt.Sprintf("%q", w.website), base, "A"),
		op("task", task, "created_at", fmt.Sprint(base), base, "A"))
	apply(bob, op("comment", "c-then", "task_id", `"renamed"`, base+10_000, "B"), op("comment", "c-then", "author_id", fmt.Sprintf("%q", bob), base+10_000, "B"),
		op("comment", "c-then", "body", `"looks good"`, base+10_000, "B"), op("comment", "c-then", "parent_id", `null`, base+10_000, "B"),
		op("comment", "c-then", "created_at", fmt.Sprint(base+10_000), base+10_000, "B"))
	apply(alice, op("task", task, "title", `"Title 2"`, base+20_000, "A"))
	apply(bob, op("time_entry", "te-then", "task_id", `"renamed"`, base+30_000, "B"), op("time_entry", "te-then", "user_id", fmt.Sprintf("%q", bob), base+30_000, "B"),
		op("time_entry", "te-then", "started_at", fmt.Sprint(base), base+30_000, "B"), op("time_entry", "te-then", "ended_at", fmt.Sprint(base+30*60_000), base+30_000, "B"),
		op("time_entry", "te-then", "created_at", fmt.Sprint(base+30_000), base+30_000, "B"))
	apply(alice, op("task", task, "title", `"Title 3"`, base+40_000, "A"))
	// A title for the same id in alice's personal scope, as data written before
	// entity-id-ownership could be: it sits before bob's comment.
	r, err := w.alice.db.Exec(`INSERT INTO ops(user_id,op_id,entity,entity_id,field,value,ts,device,received_at) VALUES(?,?,?,?,?,?,?,?,1)`,
		alice, "tt-legacy", "task", task, "title", `"Secret plan"`, base+5_000, "legacy")
	if err != nil {
		t.Fatal(err)
	}
	seq, _ := r.LastInsertId()
	if _, err := w.alice.db.Exec(`INSERT INTO op_scopes(seq, scope_id) VALUES(?,?)`, seq, opsync.PersonalScope(alice)); err != nil {
		t.Fatal(err)
	}

	want := map[string]string{"created": "Title 1", "commented": "Title 1", "time_tracked": "Title 2"}
	for _, rt := range []struct{ path, cursor string }{
		{"/api/v1/tasks/" + task + "/activity", "before"},
		{"/api/v1/projects/" + w.website + "/activity", "before"},
		{"/api/v1/activity?project=" + w.website, "cursor"},
		{"/api/v1/workspaces/" + w.work + "/activity?project=" + w.website, "cursor"},
	} {
		var evs []map[string]any
		var raw strings.Builder
		cursor := ""
		for pages := 0; ; pages++ {
			path := rt.path + map[bool]string{true: "&", false: "?"}[strings.Contains(rt.path, "?")] + "limit=2"
			if cursor != "" {
				path += "&" + rt.cursor + "=" + url.QueryEscape(cursor)
			}
			resp, out := w.bob.do("GET", path, nil)
			w.bob.mustStatus(resp, 200, out)
			b, _ := json.Marshal(out)
			raw.Write(b)
			for _, e := range out["events"].([]any) {
				evs = append(evs, e.(map[string]any))
			}
			if out["more"] != true || pages > 20 {
				break
			}
			cursor = out["cursor"].(string)
		}
		var renames []string
		seen := 0
		for _, e := range evs {
			if e["taskId"] != task {
				continue
			}
			seen++
			if e["taskTitle"] != "Title 3" {
				t.Errorf("%s: taskTitle = %v, want the current title", rt.path, e["taskTitle"])
			}
			then, _ := e["taskTitleThen"].(string)
			if e["kind"] == "edited" {
				renames = append(renames, then)
			} else if then != want[e["kind"].(string)] {
				t.Errorf("%s: %s carries %q, want %q", rt.path, e["kind"], then, want[e["kind"].(string)])
			}
		}
		if seen != 5 || strings.Join(renames, ",") != "Title 3,Title 2" {
			t.Errorf("%s: %d events of the task, renames %v", rt.path, seen, renames)
		}
		if strings.Contains(raw.String(), "Secret plan") {
			t.Errorf("%s: a title from alice's personal scope reached bob", rt.path)
		}
	}

	// An event whose task has no title op in a readable scope has no taskTitleThen.
	resp, out := w.bob.do("GET", "/api/v1/projects/"+w.website+"/activity", nil)
	w.bob.mustStatus(resp, 200, out)
	for _, e := range out["events"].([]any) {
		ev := e.(map[string]any)
		if ev["entity"] == "project" {
			if _, ok := ev["taskTitleThen"]; ok {
				t.Fatalf("a project event carries taskTitleThen: %v", ev)
			}
		}
	}
}
