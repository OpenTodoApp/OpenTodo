package agenttools

import (
	"encoding/json"
	"slices"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/location"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Desk requests in the agent tools (OpenSpec change desk-forms, task 4.1): a
// request's status is structural, its requester's name and address are text
// a stranger typed into a public form, so they travel in untrusted_text. A
// comment's visibility is shown; the tools never write a public reply, so an
// assistant can't send the team's notes to a requester.

// requesterText is who opened a request, as they typed it.
type requesterText struct {
	Name  string `json:"name"`
	Email string `json:"email"`
}

// renderRequest fills a request's status and requester: the status as stored
// (an unknown one reads as open, as on the devices), the requester only when
// it is readable.
func renderRequest(t opsync.Entity, out *taskOut) {
	if st := str(t, "request_status"); st != "" {
		if !slices.Contains(opsync.RequestStatuses, st) {
			st = opsync.RequestOpen
		}
		out.RequestStatus = &st
	}
	if e2ee.IsCiphertextJSON(t["requester"]) {
		out.Encrypted = true
		return
	}
	if q, ok := opsync.DecodeRequester(t["requester"]); ok {
		out.Untrusted.Requester = &requesterText{Name: q.Name, Email: q.Email}
	}
}

// requestStatusProp is update_tasks' request_status.
var requestStatusProp = map[string]any{"type": "string", "enum": opsync.RequestStatuses,
	"description": "A desk request's status: new, open, waiting (on the requester), resolved or closed. Completing a request does not set it; send resolved too."}

// requestStatusPatch reads an update's request_status into patch.
func requestStatusPatch(p string, it args, patch map[string]json.RawMessage) error {
	v, ok := it["request_status"]
	if !ok {
		return nil
	}
	var st string
	if json.Unmarshal(v, &st) != nil || !slices.Contains(opsync.RequestStatuses, st) {
		return argErr(p + "request_status: must be new, open, waiting, resolved or closed")
	}
	patch["request_status"] = raw(st)
	return nil
}

// renderLocation fills a task's location: an encrypted one marks the task
// encrypted and shows nothing; one linked to a live saved location shows that
// location's current values (task-locations D2).
func (snap *snapshot) renderLocation(t opsync.Entity, out *taskOut) {
	v, ok := t["location"]
	if !ok || string(v) == "null" {
		return
	}
	if e2ee.IsCiphertextJSON(v) {
		out.Encrypted = true
		return
	}
	l, err := location.Decode(v)
	if err != nil {
		return
	}
	if pl, ok := snap.places[l.PlaceID]; ok && l.PlaceID != "" {
		if name := plainOrEmpty(pl, "name"); name != "" {
			l.Name = name
		}
		if addr := plainOrEmpty(pl, "address"); addr != "" {
			l.Address = addr
		}
		if g, err := location.DecodeGeo(pl["geo"]); err == nil {
			lat, lon := g.Lat, g.Lon
			l.Lat, l.Lon = &lat, &lon
		}
	}
	out.Location = &locationOut{Lat: l.Lat, Lon: l.Lon, PlaceID: l.PlaceID}
	if l.Name != "" || l.Address != "" {
		out.Untrusted.Location = &locationText{Name: l.Name, Address: l.Address}
	}
}
