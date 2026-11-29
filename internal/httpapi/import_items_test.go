package httpapi

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
)

// The job's items and the device-content option (OpenSpec change encrypted-reimport).
func TestImportItems(t *testing.T) {
	e := newEnv(t, false)
	e.register("a@example.com")
	file := []byte(`{"format":"opentodo-export","version":1,"projects":[{"id":"p1","name":"Secret project"}],"tasks":[{"id":"t1","project_id":"p1","title":"Secret title","priority":2}]}`)
	job := e.importAndWait("export.json", file, map[string]any{"content": "device"})
	if job["status"] != "done" || job["options"].(map[string]any)["content"] != "device" {
		t.Fatalf("job %v", job)
	}
	id := job["id"].(string)
	resp, out := e.do("GET", "/api/v1/import/jobs/"+id+"/items", nil)
	e.mustStatus(resp, 200, out)
	items := out["items"].([]any)
	if len(items) != 2 {
		t.Fatalf("items %v", out)
	}
	for _, it := range items {
		m := it.(map[string]any)
		if m["sourceId"] != m["entityId"] || m["action"] != "created" {
			t.Errorf("item %v", m)
		}
	}
	// No op of a content field holds anything but null, "" or an envelope.
	rows, err := e.db.Query(`SELECT entity, field, value FROM ops`)
	if err != nil {
		t.Fatal(err)
	}
	for rows.Next() {
		var entity, field, value string
		if err := rows.Scan(&entity, &field, &value); err != nil {
			t.Fatal(err)
		}
		var v any
		_ = json.Unmarshal([]byte(value), &v)
		if s, isString := v.(string); e2ee.IsContentField(entity, field) && v != nil && !(isString && (s == "" || e2ee.IsEnvelope(s))) {
			t.Errorf("stored plaintext content %s.%s = %s", entity, field, value)
		}
	}
	if err := rows.Close(); err != nil {
		t.Fatal(err)
	}
	resp, out = e.do("GET", "/api/v1/tasks/t1", nil)
	e.mustStatus(resp, 200, out)
	if strings.Contains(stringify(out), "Secret") {
		t.Fatalf("task %v", out)
	}

	// Another account's job is not found; an unknown job neither.
	resp, out = e.do("POST", "/api/v1/invitations", map[string]any{})
	e.mustStatus(resp, 201, out)
	link := out["link"].(string)
	other := newClientAt(e, "10.0.0.3")
	resp, out = other.do("POST", "/api/v1/auth/register", map[string]string{"email": "b@example.com", "password": "correct horse battery", "invitation": link[strings.LastIndex(link, "/")+1:]})
	other.mustStatus(resp, 201, out)
	resp, out = other.do("GET", "/api/v1/import/jobs/"+id+"/items", nil)
	other.mustStatus(resp, 404, out)
	if errCode(out) != "not_found" {
		t.Fatalf("foreign items: %v", out)
	}

	// content=device needs an own export, as a form field too.
	resp, out = e.upload("/api/v1/import", "a.csv", []byte("title\nSecret\n"), map[string]any{"content": "device"})
	e.mustStatus(resp, 400, out)
	if errCode(out) != "invalid_input" || strings.Contains(stringify(out), "Secret") {
		t.Fatalf("csv with content=device: %v", out)
	}
}

func stringify(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}
