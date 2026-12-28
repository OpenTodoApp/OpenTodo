// Package webhook delivers outbound, signed HTTP notifications for task and
// project events (OpenSpec change `webhooks`). Events are derived from the
// winning changes that sync.Apply reports after each committed batch, queued
// durably in SQLite, and sent by one worker through an SSRF-safe client.
package webhook

import (
	"encoding/json"
	"maps"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/importer"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// PayloadVersion is the version of the JSON body documented in docs/webhooks.md.
const PayloadVersion = 1

// EventPing is sent by the test action; it is never derived from data.
const EventPing = "ping"

// Events lists every event a webhook may subscribe to, in display order.
var Events = []string{
	"task.created", "task.updated", "task.completed", "task.reopened", "task.deleted",
	"comment.created", "comment.updated", "comment.deleted",
	// Standalone notes (note-webhooks): held until the note is quiet, notes.go.
	"note.created", "note.updated", "note.deleted",
	"project.created", "project.updated", "project.archived", "project.deleted",
	importer.EventCompleted, importer.EventUndone, EventRuleFired,
}

// KnownEvent reports whether name is a subscribable event.
func KnownEvent(name string) bool { return slices.Contains(Events, name) }

// EventFor maps one entity's coalesced change to exactly one event name, by
// precedence: created, deleted, completed, reopened, archived, updated.
func EventFor(c opsync.Change) string {
	f := c.Fields
	if fc, ok := f["created_at"]; ok && opsync.IsNull(fc.From) && !opsync.IsNull(fc.To) {
		return c.Entity + ".created"
	}
	if fc, ok := f["deleted_at"]; ok && opsync.IsNull(fc.From) && !opsync.IsNull(fc.To) {
		return c.Entity + ".deleted"
	}
	if c.Entity == "task" {
		if fc, ok := f["completed_at"]; ok {
			switch {
			case opsync.IsNull(fc.From) && !opsync.IsNull(fc.To):
				return "task.completed"
			case !opsync.IsNull(fc.From) && opsync.IsNull(fc.To):
				return "task.reopened"
			}
		}
	}
	if c.Entity == "project" {
		if fc, ok := f["archived"]; ok && !opsync.BoolOf(fc.From) && opsync.BoolOf(fc.To) {
			return "project.archived"
		}
	}
	return c.Entity + ".updated"
}

// SourceFor names where a change came from: "server" (REST API), "import",
// "caldav", "rule" (an automation rule's batch), or "device" for any syncing
// client (the device id is sent separately).
func SourceFor(origin string) string {
	// The server's device carries a per-process suffix (server:<boot id>).
	if opsync.IsServerDevice(origin) {
		return "server"
	}
	if strings.HasPrefix(origin, opsync.RuleDevicePrefix) {
		return "rule"
	}
	switch origin {
	case "import", "caldav":
		return origin
	}
	return "device"
}

// Payload is the version 1 delivery body. Data and Changes are kept raw so a
// stored body can be re-encoded with a new delivery id without reordering keys.
type Payload struct {
	Version   int    `json:"version"`
	ID        string `json:"id"`
	Event     string `json:"event"`
	Time      int64  `json:"time"`
	WebhookID string `json:"webhook_id"`
	Source    string `json:"source"`
	Device    string `json:"device,omitempty"`
	// Actor is who made the change (webhook-actor): an Actor, or null for a
	// change no person made (a routine's). Absent from ping and from bodies
	// stored before it existed, so a redelivery keeps its bytes.
	Actor   json.RawMessage `json:"actor,omitempty"`
	Data    json.RawMessage `json:"data"`
	Changes json.RawMessage `json:"changes"`
}

// Actor is the person whose change an event reports: their account id and
// display name (the name, else the email), as the activity endpoint's actor.
type Actor struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// actorJSON is the envelope's actor: the object, or null without one.
func actorJSON(a *Actor) json.RawMessage {
	if a == nil {
		return json.RawMessage("null")
	}
	b, _ := json.Marshal(a)
	return b
}

// BuildPayload assembles the body for one event. actor is who made the change
// (nil for none: null in the body; ping carries no actor). entity is the current
// materialized record (may be nil if it vanished); changes are the fields that
// changed with their previous values (null when unknown). related, when given,
// adds further records to data (a comment event also carries the task).
func BuildPayload(deliveryID, webhookID, event string, timeMs int64, origin string, actor *Actor, entityKind string, entity opsync.Entity, changes map[string]opsync.FieldChange, related ...map[string]opsync.Entity) ([]byte, error) {
	data := map[string]any{}
	if entityKind != "" {
		data[entityKind] = presentEntity(entityKind, entity)
	}
	if len(related) > 0 {
		for kind, ent := range related[0] {
			data[kind] = presentEntity(kind, ent)
		}
	}
	rawData, err := json.Marshal(data)
	if err != nil {
		return nil, err
	}
	if changes == nil {
		changes = map[string]opsync.FieldChange{}
	}
	rawChanges, err := json.Marshal(changes)
	if err != nil {
		return nil, err
	}
	p := Payload{Version: PayloadVersion, ID: deliveryID, Event: event, Time: timeMs, WebhookID: webhookID,
		Source: SourceFor(origin), Data: rawData, Changes: rawChanges}
	if p.Source == "device" {
		p.Device = origin
	}
	if event != EventPing {
		p.Actor = actorJSON(actor)
	}
	return json.Marshal(p)
}

// importData is the `data.import` object of an import summary delivery.
type importData struct {
	ID         string                    `json:"id"`
	Format     string                    `json:"format"`
	Status     string                    `json:"status"`
	Message    string                    `json:"message,omitempty"`
	Totals     importer.Totals           `json:"totals"`
	Counts     map[string]map[string]int `json:"counts"`
	ProjectIDs []string                  `json:"project_ids"`
}

// BuildImportPayload assembles the body of an import.completed or import.undone
// delivery: one summary for a whole job, with the projects this receiver's
// owner can see (projectIDs) instead of one event per written entity.
func BuildImportPayload(deliveryID, webhookID string, timeMs int64, sum importer.Summary, actor *Actor, projectIDs []string) ([]byte, error) {
	if projectIDs == nil {
		projectIDs = []string{}
	}
	counts := sum.Counts
	if counts == nil {
		counts = map[string]map[string]int{}
	}
	rawData, err := json.Marshal(map[string]importData{"import": {ID: sum.JobID, Format: sum.Format, Status: sum.Status,
		Message: sum.Message, Totals: sum.Totals, Counts: counts, ProjectIDs: projectIDs}})
	if err != nil {
		return nil, err
	}
	p := Payload{Version: PayloadVersion, ID: deliveryID, Event: sum.Event, Time: timeMs, WebhookID: webhookID,
		Source: importer.Device, Actor: actorJSON(actor), Data: rawData, Changes: json.RawMessage(`{}`)}
	return json.Marshal(p)
}

// WithDeliveryID returns body with its id replaced, keeping everything else.
// Redelivery uses it: same event, data and changes, new delivery id.
func WithDeliveryID(body []byte, id string) ([]byte, error) {
	var p Payload
	if err := json.Unmarshal(body, &p); err != nil {
		return nil, err
	}
	p.ID = id
	return json.Marshal(p)
}

// presentEntity is one record as a delivery shows it: no opaque documents, a
// task's custom fields folded, origin and workspace_id present (null when unset).
func presentEntity(kind string, entity opsync.Entity) any {
	if entity == nil {
		return nil
	}
	if kind == "note" {
		// The note a comment is on (agent-note-comments D5): the fields of a
		// note event without its text and updated_at. The text goes only to
		// webhooks that chose note events.
		out := presentNote(entity, 0)
		delete(out, "updated_at")
		delete(out, "description")
		return out
	}
	e := withoutDocValues(kind, entity)
	if kind == "task" {
		// Custom field values as one object, like the REST API (custom-fields D3);
		// a change names the value it touched as `fields.<id>`.
		e = opsync.FoldFieldValues(e)
		// origin travels like every field, null when unset (task-origin).
		if _, has := e["origin"]; !has {
			e["origin"] = json.RawMessage("null")
		}
	}
	// workspace_id travels on projects and tasks, null for the default
	// workspace (OpenSpec change workspaces); a task with a project
	// belongs to its project's workspace.
	if _, has := e["workspace_id"]; (kind == "task" || kind == "project") && !has {
		e = maps.Clone(e) // never the caller's record
		e["workspace_id"] = json.RawMessage("null")
	}
	return e
}

// withoutDocFields returns c without opaque document fields (opsync.DocFields)
// and pending appends (notes-overview D13: the folded description is the change).
func withoutDocFields(c opsync.Change) opsync.Change {
	has := false
	for f := range c.Fields {
		has = has || opsync.IsDocField(c.Entity, f) || strings.HasPrefix(f, opsync.AppendPrefix)
	}
	if !has {
		return c
	}
	out := make(map[string]opsync.FieldChange, len(c.Fields))
	for f, fc := range c.Fields {
		if !opsync.IsDocField(c.Entity, f) && !strings.HasPrefix(f, opsync.AppendPrefix) {
			out[f] = fc
		}
	}
	c.Fields = out
	return c
}

// withoutDocValues returns e without opaque document fields: deliveries carry
// the readable projection (description), not the encoded note.
func withoutDocValues(kind string, e opsync.Entity) opsync.Entity {
	has := false
	for f := range e {
		has = has || opsync.IsDocField(kind, f)
	}
	if !has {
		return e
	}
	out := make(opsync.Entity, len(e))
	for f, v := range e {
		if !opsync.IsDocField(kind, f) {
			out[f] = v
		}
	}
	return out
}
