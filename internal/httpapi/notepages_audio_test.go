package httpapi

import (
	"bytes"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// A voice note on a public note page (OpenSpec change note-pages-media, D1): the
// recording is listed as audio and served inline, so the page plays it in place.
func TestNotePageAudio(t *testing.T) {
	e, uid, _ := attachmentSetup(t)
	note := newNote(t, e, map[string]any{"title": "Directions", "description": "![Voice note](attachment:v1)\n\nLeft at the bakery."})
	webm := append([]byte("\x1aE\xdf\xa3"), bytes.Repeat([]byte{7}, 64)...)
	ts := deviceNow()
	var ops []map[string]any
	for f, v := range map[string]any{
		"note_id": note, "author_id": uid, "comment_id": nil, "name": "Voice note.webm", "mime": "audio/webm",
		"size": len(webm), "sha256": digestOf(webm), "url": nil, "encrypted": false, "created_at": ts, "uploaded_at": nil, "deleted_at": nil,
	} {
		ops = append(ops, map[string]any{"id": ids.New(), "entity": "attachment", "entityId": "v1", "field": f, "value": v, "ts": ts, "device": "laptop"})
	}
	if out := syncOnce(e, "laptop", 0, ops); out["rejected"] != nil && len(out["rejected"].([]any)) > 0 {
		t.Fatalf("rejected %v", out["rejected"])
	}
	if resp, body := e.raw("PUT", "/api/v1/attachments/v1/content", webm); resp.StatusCode != 204 {
		t.Fatalf("upload: %d %s", resp.StatusCode, body)
	}
	secret, _ := publishNote(t, e, note, map[string]any{})
	guest := newClientAt(e, "10.8.1.2")
	resp, out := guest.do("GET", "/api/v1/pages/"+secret, nil)
	guest.mustStatus(resp, 200, out)
	files := out["files"].([]any)
	if len(files) != 1 || files[0].(map[string]any)["audio"] != true || files[0].(map[string]any)["image"] != false {
		t.Fatalf("files = %v", files)
	}
	resp, body := guest.raw("GET", "/api/v1/pages/"+secret+"/files/v1", nil)
	if resp.StatusCode != 200 || !bytes.Equal(body, webm) || resp.Header.Get("Content-Type") != "audio/webm" || !strings.HasPrefix(resp.Header.Get("Content-Disposition"), "inline") {
		t.Fatalf("audio = %d %v", resp.StatusCode, resp.Header)
	}
	resp, _ = guest.raw("GET", "/api/v1/pages/"+secret+"/files/v1?download=1", nil)
	if resp.Header.Get("Content-Type") != "application/octet-stream" {
		t.Fatalf("download = %v", resp.Header)
	}
}
