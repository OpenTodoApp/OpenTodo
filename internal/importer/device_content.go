package importer

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// An own export imported with its content written on the device (OpenSpec
// change encrypted-reimport). The device of an encrypted account uploads the
// file without its content values and writes them itself, sealed, once the job
// is done; the server imports the structure. Whatever the device sends, the
// server keeps no plaintext content of such a job: a content value that is not
// empty, null or an envelope is dropped before planning, and so is every row
// title, so none reaches an op, a preview row, an error or a log (design D2).

// The values of Options.Content.
const (
	ContentServer = "server"
	ContentDevice = "device"
)

// Reasons a row of a device-content import is skipped: its text cannot be
// written by the device after the server created the row (design D2).
const (
	ReasonDeviceRoutine    = "routine not imported: its step text would reach the server unencrypted"
	ReasonDeviceAttachment = "attachment not imported: its name, type and link are fixed when it is created"
	ReasonDeviceGuest      = "guest reply not imported: the guest's name is fixed when it is created"
)

// deviceContent prepares a parsed own export for a device-content import: it
// marks the rows that are skipped, drops every plaintext content value and
// clears the titles.
func deviceContent(parsed *Parsed) {
	var routines, attachments, guests int
	for i := range parsed.Rows {
		r := &parsed.Rows[i]
		r.Title = ""
		e := r.Entity
		switch {
		case r.Kind == KindRule:
			r.deviceSkip = ReasonDeviceRoutine
			routines++
		case r.Kind == KindAttachment:
			r.deviceSkip = ReasonDeviceAttachment
			attachments++
		case r.Kind == KindComment && e != nil && (!opsync.IsNull(e["guest_name"]) || !opsync.IsNull(e["page_id"])):
			r.deviceSkip = ReasonDeviceGuest
			guests++
		}
		for k, v := range e {
			if e2ee.IsContentField(r.Kind, k) && isContent(k, v) {
				delete(e, k)
			}
		}
		if r.Kind == KindTask {
			delete(e, "fields") // values whose ids are no op field names (unfoldFieldValues)
		}
	}
	var left []string
	for _, n := range []struct {
		n          int
		one, other string
	}{{routines, "routine", "routines"}, {attachments, "attachment", "attachments"}, {guests, "guest reply", "guest replies"}} {
		if n.n > 0 {
			left = append(left, fmt.Sprintf("%d %s", n.n, plural(n.n, n.one, n.other)))
		}
	}
	if len(left) > 0 {
		parsed.Notes = append(parsed.Notes, strings.Join(left, ", ")+" not imported: with encryption on, their text can't be written on this device after the import.")
	}
}

// isContent reports whether the value of a content field is content: anything
// but null, "" and an envelope, whatever its shape (coordinates made of numbers
// are content too), as a device encrypts it. Only a custom field value
// (`fields.<id>`) may be a plaintext number or checkbox (custom-fields D4).
func isContent(field string, v json.RawMessage) bool {
	var x any
	if json.Unmarshal(v, &x) != nil {
		return len(v) > 0
	}
	switch t := x.(type) {
	case nil:
		return false
	case string:
		return t != "" && !e2ee.IsEnvelope(t)
	case float64, bool:
		_, isValue := opsync.FieldValueID(field)
		return !isValue
	default:
		return true
	}
}
