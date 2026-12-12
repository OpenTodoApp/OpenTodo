package httpapi

import (
	"encoding/json"
	"maps"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// Passage comments on a public note page (OpenSpec change note-pages-comments, D1):
// shown only when chosen at publishing, open threads only, with the passage and
// the member's name.
func TestNotePageComments(t *testing.T) {
	e, uid, _ := attachmentSetup(t)
	note := newNote(t, e, map[string]any{"title": "Plan", "description": "Paint the fence on Sunday."})
	ts := deviceNow()
	var ops []map[string]any
	comment := func(id string, fields map[string]any) {
		base := map[string]any{"note_id": note, "author_id": uid, "created_at": ts, "parent_id": nil, "deleted_at": nil}
		maps.Copy(base, fields)
		for f, v := range base {
			ops = append(ops, map[string]any{"id": ids.New(), "entity": "comment", "entityId": id, "field": f, "value": v, "ts": ts, "device": "laptop"})
		}
	}
	anchor, _ := json.Marshal(map[string]string{"quote": "on Sunday", "before": "fence ", "after": "."})
	comment("c1", map[string]any{"body": "Saturday?", "anchor": string(anchor)})
	comment("c2", map[string]any{"body": "Fine by me", "parent_id": "c1"})
	comment("c3", map[string]any{"body": "Done already", "anchor": string(anchor), "resolved_at": ts})
	comment("c4", map[string]any{"body": "Gone", "anchor": string(anchor), "deleted_at": ts})
	if out := syncOnce(e, "laptop", 0, ops); out["rejected"] != nil && len(out["rejected"].([]any)) > 0 {
		t.Fatalf("rejected %v", out["rejected"])
	}
	guest := newClientAt(e, "10.8.1.3")

	secret, _ := publishNote(t, e, note, map[string]any{})
	resp, out := guest.do("GET", "/api/v1/pages/"+secret, nil)
	guest.mustStatus(resp, 200, out)
	if _, ok := out["comments"]; ok {
		t.Fatalf("comments shown without being chosen: %v", out["comments"])
	}

	secret, _ = publishNote(t, e, note, map[string]any{"includeComments": true})
	resp, out = guest.do("GET", "/api/v1/pages/"+secret, nil)
	guest.mustStatus(resp, 200, out)
	list, _ := out["comments"].([]any)
	if len(list) != 2 {
		t.Fatalf("comments = %v", out["comments"])
	}
	first, reply := list[0].(map[string]any), list[1].(map[string]any)
	if first["id"] != "c1" || first["quote"] != "on Sunday" || first["body"] != "Saturday?" || first["name"] == "" || first["thread"] != "c1" {
		t.Fatalf("first = %v", first)
	}
	if reply["id"] != "c2" || reply["thread"] != "c1" || reply["quote"] != nil {
		t.Fatalf("reply = %v", reply)
	}
	resp, status := e.do("GET", "/api/v1/notes/"+note+"/page", nil)
	e.mustStatus(resp, 200, status)
	if status["includeComments"] != true {
		t.Fatalf("status = %v", status)
	}
}
