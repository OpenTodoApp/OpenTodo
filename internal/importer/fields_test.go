package importer

import (
	"context"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Custom fields (OpenSpec change custom-fields): an own export restores the
// definitions with their ids and deletion state and every task's values.
const fieldsOwnExport = `{
  "format": "opentodo-export", "version": 1,
  "projects": [{"id": "p1", "name": "Kitchen", "color": "#ef4444", "position": 1, "archived": false, "parent_id": null, "created_at": 1, "deleted_at": null}],
  "fields": [
    {"id": "f-cost", "name": "Cost", "project_id": "p1", "type": "number", "options": "", "position": 1, "created_at": 2, "deleted_at": null},
    {"id": "f-old", "name": "Client", "project_id": "p1", "type": "choice", "options": "Acme\nGlobex", "position": 2, "created_at": 2, "deleted_at": 5}
  ],
  "tasks": [
    {"id": "t1", "title": "Tiles", "project_id": "p1", "priority": 4, "labels": [], "position": 1, "created_at": 3, "completed_at": null, "deleted_at": null,
     "fields": {"f-cost": 120, "f-old": "Acme", "f-gone": null}},
    {"id": "t2", "title": "Paint", "project_id": "p1", "priority": 4, "labels": [], "position": 2, "created_at": 3, "completed_at": null, "deleted_at": null,
     "fields": {}}
  ]
}`

func TestOwnExportRoundTripKeepsFields(t *testing.T) {
	h := newHarness(t)
	p := parse(t, []byte(fieldsOwnExport), Options{})
	var kinds []string
	for _, r := range p.Rows {
		kinds = append(kinds, r.Kind)
	}
	if len(kinds) != 5 || kinds[1] != KindField || kinds[2] != KindField || kinds[3] != KindTask {
		t.Fatalf("kinds = %v", kinds)
	}
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(fieldsOwnExport), Options{})
	if err != nil {
		t.Fatal(err)
	}
	// The preview counts the live definitions as fields; no row warns about
	// the unfolded values.
	if plan.Totals.Fields != 1 || plan.Totals.Create != 5 || plan.Totals.Warnings != 0 {
		t.Fatalf("totals = %+v rows = %+v", plan.Totals, plan.Rows)
	}
	job := h.run(fieldsOwnExport, Options{})
	if job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	get := func(entity, id string) opsync.Entity {
		e, err := h.sync.Get(context.Background(), h.uid, entity, id)
		if err != nil || e == nil {
			t.Fatalf("%s %s: %v %v", entity, id, e, err)
		}
		return e
	}
	if f := get("field", "f-cost"); f.String("name") != "Cost" || f.String("type") != "number" || !opsync.IsNull(f["deleted_at"]) {
		t.Fatalf("cost = %v", f)
	}
	if f := get("field", "f-old"); opsync.IsNull(f["deleted_at"]) || f.String("options") != "Acme\nGlobex" {
		t.Fatalf("deleted definition = %v", f)
	}
	t1 := get("task", "t1")
	if string(t1["fields.f-cost"]) != "120" || string(t1["fields.f-old"]) != `"Acme"` || string(t1["fields.f-gone"]) != "null" {
		t.Fatalf("t1 = %v", t1)
	}
	if _, has := t1["fields"]; has {
		t.Fatalf("folded object stored: %v", t1)
	}
	// Undo removes the definitions with the rest.
	if _, err := h.svc.Undo(context.Background(), h.uid, job.ID); err != nil {
		t.Fatal(err)
	}
	if f := get("field", "f-cost"); opsync.IsNull(f["deleted_at"]) {
		t.Fatalf("undo kept field %v", f)
	}
}

// Workspace fields (OpenSpec change workspace-fields): an own export restores a
// field without a project as a workspace field, and a task keeps its value.
const workspaceFieldExport = `{
  "format": "opentodo-export", "version": 1,
  "projects": [{"id": "p1", "name": "Kitchen", "color": "#ef4444", "position": 1, "archived": false, "parent_id": null, "created_at": 1, "deleted_at": null}],
  "fields": [
    {"id": "f-client", "name": "Client", "project_id": "", "workspace_id": null, "type": "text", "options": "", "position": 1, "created_at": 2, "deleted_at": null}
  ],
  "tasks": [
    {"id": "t1", "title": "Tiles", "project_id": "p1", "priority": 4, "labels": [], "position": 1, "created_at": 3, "completed_at": null, "deleted_at": null,
     "fields": {"f-client": "Acme"}}
  ]
}`

func TestOwnExportRoundTripKeepsWorkspaceFields(t *testing.T) {
	h := newHarness(t)
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(workspaceFieldExport), Options{})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Totals.Error != 0 || plan.Totals.Fields != 1 {
		t.Fatalf("totals = %+v rows = %+v", plan.Totals, plan.Rows)
	}
	job := h.run(workspaceFieldExport, Options{})
	if job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	f, err := h.sync.Get(context.Background(), h.uid, "field", "f-client")
	if err != nil || f == nil {
		t.Fatalf("field: %v %v", f, err)
	}
	if f.String("project_id") != "" || !opsync.IsNull(f["workspace_id"]) || f.String("name") != "Client" {
		t.Fatalf("workspace field = %v", f)
	}
	task, err := h.sync.Get(context.Background(), h.uid, "task", "t1")
	if err != nil || string(task["fields.f-client"]) != `"Acme"` {
		t.Fatalf("t1 = %v %v", task, err)
	}
}

// Global fields (OpenSpec change global-fields): an export's "*" stays a
// global field, through the export's workspace mapping and into a chosen
// workspace (design D6).
const globalFieldExport = `{
  "format": "opentodo-export", "version": 1,
  "workspaces": [{"id": "x-default", "name": "Personal", "default": true, "role": "owner"}],
  "projects": [{"id": "p1", "name": "Kitchen", "color": "#ef4444", "position": 1, "archived": false, "parent_id": null, "created_at": 1, "deleted_at": null}],
  "fields": [
    {"id": "f-billable", "name": "Billable", "project_id": "", "workspace_id": "*", "type": "checkbox", "options": "", "position": 1, "created_at": 2, "deleted_at": null}
  ],
  "tasks": [
    {"id": "t1", "title": "Tiles", "project_id": "p1", "priority": 4, "labels": [], "position": 1, "created_at": 3, "completed_at": null, "deleted_at": null,
     "fields": {"f-billable": true}}
  ]
}`

func TestImportKeepsGlobalFields(t *testing.T) {
	for _, into := range []string{"", "Work"} {
		t.Run("into "+into, func(t *testing.T) {
			h := newHarness(t)
			opts := Options{}
			if into != "" {
				opts.Workspace = h.workspace(h.uid, into)
			}
			if job := h.run(globalFieldExport, opts); job.Status != StatusDone {
				t.Fatalf("job = %+v", job)
			}
			f, err := h.sync.Get(context.Background(), h.uid, "field", "f-billable")
			if err != nil || f == nil {
				t.Fatalf("field: %v %v", f, err)
			}
			if !opsync.IsGlobalField(f) {
				t.Fatalf("global field = %v", f)
			}
			task, err := h.sync.Get(context.Background(), h.uid, "task", "t1")
			if err != nil || string(task["fields.f-billable"]) != `true` {
				t.Fatalf("t1 = %v %v", task, err)
			}
		})
	}
}
