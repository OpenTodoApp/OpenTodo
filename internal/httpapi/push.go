package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/OpenTodoApp/opentodo/internal/zoned"
	"maps"
	"net/http"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/push"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Reminders and web push (OpenSpec change `reminders`): the /api/v1/push routes,
// the client's reported zone offset and the server-side recomputation of
// relative reminders when a REST write moves a task's due date.

func (s *Server) pushEnabled() bool { return s.push != nil && !s.cfg.PushDisabled }

func (s *Server) registerPushRoutes(mux *routes) {
	if !s.pushEnabled() {
		return
	}
	mux.handle("GET /api/v1/push/vapid-key", signedIn, s.handlePushKey)
	mux.handle("POST /api/v1/push/subscriptions", signedIn.DemoDenied(), s.handlePushSubscribe)
	mux.handle("DELETE /api/v1/push/subscriptions/{id}", signedIn.DemoDenied(), s.handlePushUnsubscribe)
	s.pushTestLimiter = s.limit("push.test", pushTestLimit, pushTestWindow)
	mux.handle("POST /api/v1/push/test", signedIn.DemoDenied(), s.handlePushTest)
	// iPhone push through the OpenTodo relay (ios-push-relay).
	s.registerApplePushRoutes(mux)
}

// Test pushes per account (OpenSpec `push-test-delivery` D3): enough for a
// troubleshooting session, too few to spam a push endpoint through the server.
const (
	pushTestLimit  = 5
	pushTestWindow = 10 * time.Minute
)

// handlePushTest sends one real test push to the caller's subscription for
// deviceId and reports the push service's outcome. Expected push states are a
// successful diagnostic (200); HTTP errors are for request problems (design D2).
func (s *Server) handlePushTest(w http.ResponseWriter, r *http.Request) {
	var in struct {
		DeviceID string `json:"deviceId"`
	}
	if err := readJSON(r, &in); err != nil || strings.TrimSpace(in.DeviceID) == "" {
		badBodyWith(w, err, "bad_request", "deviceId is required")
		return
	}
	uid := userFrom(r.Context()).ID
	if !s.pushTestLimiter.allow(uid) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many test notifications, try again in a few minutes")
		return
	}
	sub, err := s.push.SubscriptionForDevice(r.Context(), uid, in.DeviceID)
	if err != nil {
		s.internal(w, err)
		return
	}
	if sub == nil && s.testApple(w, r, uid, in.DeviceID) {
		return
	}
	if sub == nil {
		writeJSON(w, http.StatusOK, map[string]any{"outcome": "no_subscription", "subscription": nil})
		return
	}
	testID, res, err := s.push.SendTest(r.Context(), sub)
	switch res {
	case push.Sent:
		out := map[string]any{"outcome": "sent", "testId": testID}
		if fresh, err := s.push.SubscriptionForDevice(r.Context(), uid, in.DeviceID); err == nil && fresh != nil {
			out["subscription"] = fresh.Public()
		}
		writeJSON(w, http.StatusOK, out)
	case push.Gone:
		writeJSON(w, http.StatusOK, map[string]any{"outcome": "gone", "subscription": nil})
	default:
		out := map[string]any{"outcome": "failed", "error": "push service unreachable"}
		if serr, ok := errors.AsType[*push.StatusError](err); ok {
			out["status"] = serr.Code
			out["error"] = serr.Error()
		} else if err != nil {
			s.log.Warn("test push failed", "subscription", sub.ID, "err", err)
		}
		if fresh, err := s.push.SubscriptionForDevice(r.Context(), uid, in.DeviceID); err == nil && fresh != nil {
			out["subscription"] = fresh.Public()
		}
		writeJSON(w, http.StatusOK, out)
	}
}

// handlePushKey returns the server's public VAPID key and, when ?device= names
// one of the caller's devices, that device's subscription status (null when the
// server holds none, e.g. after the push service reported it gone).
func (s *Server) handlePushKey(w http.ResponseWriter, r *http.Request) {
	k, err := s.push.Keys()
	if err != nil {
		s.internal(w, err)
		return
	}
	out := map[string]any{"publicKey": k.PublicKey()}
	if dev := r.URL.Query().Get("device"); dev != "" {
		sub, err := s.push.SubscriptionForDevice(r.Context(), userFrom(r.Context()).ID, dev)
		if err != nil {
			s.internal(w, err)
			return
		}
		if sub != nil {
			out["subscription"] = sub.Public()
		} else {
			out["subscription"] = nil
		}
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handlePushSubscribe(w http.ResponseWriter, r *http.Request) {
	var in push.SubscriptionInput
	// The browser's PushSubscription.toJSON() carries more than is stored.
	if err := readJSONLoose(r, &in); err != nil {
		badBody(w, err)
		return
	}
	// Tie a browser subscription to its session, so signing out or revoking the
	// session removes it. Token-authenticated clients have no session.
	sessionHash := ""
	if !strings.HasPrefix(r.Header.Get("Authorization"), "Bearer ") {
		if c, err := r.Cookie(sessionCookie); err == nil {
			sessionHash = auth.SessionHash(c.Value)
		}
	}
	if _, err := s.push.Keys(); err != nil {
		s.internal(w, err)
		return
	}
	sub, created, err := s.push.Upsert(r.Context(), userFrom(r.Context()).ID, sessionHash, in)
	if errors.Is(err, push.ErrInvalidSubscription) {
		writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	writeJSON(w, status, map[string]any{"subscription": sub.Public()})
}

func (s *Server) handlePushUnsubscribe(w http.ResponseWriter, r *http.Request) {
	err := s.push.Delete(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"))
	if errors.Is(err, push.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "subscription not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ---- zone offset ----

// tzKey stores a user's last reported zone offset (minutes east of UTC) in the
// settings table; REST writes that move a due date use it (design D2).
func tzKey(uid string) string { return "tz_offset:" + uid }

// tzNameKey stores the user's last reported named zone (IANA, such as
// Europe/Rome), kept only while it agrees with the reported offset
// (server-zone-name D1). internal/rules reads the same key.
func tzNameKey(uid string) string { return "tz_name:" + uid }

// maxTZOffset bounds reported offsets (UTC−14…UTC+14 covers every real zone).
const maxTZOffset = 14 * 60

// maxTZName bounds a reported zone name; the longest IANA name is 32 bytes.
const maxTZName = 64

// zoneName is name when it is a zone this server knows whose offset at now is
// offset, else "" (server-zone-name D2): a wrong or stale name never wins
// over the offset the same device reported.
func zoneName(name *string, offset int, now time.Time) (string, *time.Location) {
	if name == nil || *name == "" || len(*name) > maxTZName || *name == "Local" {
		return "", nil
	}
	loc, err := time.LoadLocation(*name)
	if err != nil {
		return "", nil
	}
	if _, off := now.In(loc).Zone(); off != offset*60 {
		return "", nil
	}
	return *name, loc
}

func (s *Server) recordTZOffset(ctx context.Context, uid string, offset *int, name *string) {
	if offset == nil || *offset < -maxTZOffset || *offset > maxTZOffset {
		return
	}
	s.recordTZName(ctx, uid, *offset, name)
	if v, ok := s.tzOffsets.Load(uid); ok && v.(int) == *offset {
		return
	}
	if err := s.settings.Set(ctx, tzKey(uid), *offset); err != nil {
		s.log.Warn("store zone offset", "err", err)
		return
	}
	s.tzOffsets.Store(uid, *offset)
}

// recordTZName keeps the named zone a device reported with its offset. A
// report without a name (an older app) keeps the stored name while its offset
// agrees, and drops it when the device is somewhere else.
func (s *Server) recordTZName(ctx context.Context, uid string, offset int, name *string) {
	now := s.now()
	stored := s.storedTZName(ctx, uid)
	keep, _ := zoneName(name, offset, now)
	if keep == "" && (name == nil || *name == "") && stored != "" {
		if same, _ := zoneName(&stored, offset, now); same != "" {
			keep = stored
		}
	}
	if keep == stored {
		return
	}
	var err error
	if keep == "" {
		err = s.settings.Delete(ctx, tzNameKey(uid))
	} else {
		err = s.settings.Set(ctx, tzNameKey(uid), keep)
	}
	if err != nil {
		s.log.Warn("store zone name", "err", err)
		return
	}
	s.tzNames.Store(uid, keep)
}

// storedTZName is the user's kept zone name, "" when none.
func (s *Server) storedTZName(ctx context.Context, uid string) string {
	if v, ok := s.tzNames.Load(uid); ok {
		return v.(string)
	}
	name := ""
	if ok, err := s.settings.Get(ctx, tzNameKey(uid), &name); err != nil {
		return ""
	} else if !ok {
		name = ""
	}
	s.tzNames.Store(uid, name)
	return name
}

func (s *Server) tzLocation(ctx context.Context, uid string) *time.Location {
	loc, _ := s.reportedZone(ctx, uid)
	return loc
}

// reportedZone is tzLocation and whether a device ever reported the zone
// (false: UTC, a guess). A kept zone name comes first, so a date in another
// season gets that season's offset (server-zone-name); otherwise the last
// reported offset.
func (s *Server) reportedZone(ctx context.Context, uid string) (*time.Location, bool) {
	if name := s.storedTZName(ctx, uid); name != "" {
		if loc, err := time.LoadLocation(name); err == nil {
			return loc, true
		}
	}
	offset := 0
	found := false
	if v, ok := s.tzOffsets.Load(uid); ok {
		offset, found = v.(int), true
	} else if ok, err := s.settings.Get(ctx, tzKey(uid), &offset); err == nil && ok {
		s.tzOffsets.Store(uid, offset)
		found = true
	}
	return time.FixedZone("", offset*60), found
}

// ---- relative reminders follow REST due changes ----

// reminderOpsForTask recomputes fire_at for the reminders that follow a task
// field the patch sets: relative reminders follow `due`, deadline reminders
// follow `deadline`. The ops are stamped with the same ts as the task ops so
// last-writer-wins takes both from the same write (as the web client does).
func (s *Server) reminderOpsForTask(ctx context.Context, uid, taskID string, patch map[string]json.RawMessage, ts int64) ([]opsync.Op, error) {
	return s.reminderOpsForTaskAs(ctx, uid, taskID, patch, ts, serverDevice)
}

// reminderOpsForTaskAs is reminderOpsForTask with the ops' device chosen by the
// caller (agent:<token-id> for AI assistant writes). A subtask without the date
// of its own counts from the nearest task above with it (OpenSpec change
// subtask-reminders-follow-parent): a change to a task's date also moves the
// reminders of the subtasks below it that have none, and a task moved under
// another parent follows its new one, as the web client does.
func (s *Server) reminderOpsForTaskAs(ctx context.Context, uid, taskID string, patch map[string]json.RawMessage, ts int64, device string) ([]opsync.Op, error) {
	_, hasDue := patch["due"]
	_, hasDeadline := patch["deadline"]
	_, hasParent := patch["parent_id"]
	if !hasDue && !hasDeadline && !hasParent {
		return nil, nil
	}
	// Tasks are read as needed (performance-10k): the ancestors one by one, the
	// subtasks by parent, each once; the task as this write leaves it (it may
	// be one the write creates) overrides the stored row.
	rows := map[string]*zoned.Dated{}
	var readErr error
	dated := func(t opsync.Entity) *zoned.Dated {
		return &zoned.Dated{ParentID: idOf(t["parent_id"]), Due: t["due"], Deadline: t["deadline"]}
	}
	get := func(id string) (zoned.Dated, bool) {
		if r, seen := rows[id]; seen {
			if r == nil {
				return zoned.Dated{}, false
			}
			return *r, true
		}
		t, err := s.sync.Get(ctx, uid, "task", id)
		if err != nil && readErr == nil {
			readErr = err
		}
		if t == nil || t.Deleted() {
			rows[id] = nil
			return zoned.Dated{}, false
		}
		rows[id] = dated(t)
		return *rows[id], true
	}
	self, _ := get(taskID)
	if v, ok := patch["due"]; ok {
		self.Due = v
	}
	if v, ok := patch["deadline"]; ok {
		self.Deadline = v
	}
	if v, ok := patch["parent_id"]; ok {
		self.ParentID = idOf(v)
	}
	rows[taskID] = &self
	children := func(id string) []string {
		key, _ := json.Marshal(id)
		list, err := s.sync.ListWhere(ctx, uid, "task", false, &opsync.Match{Field: "parent_id", Value: key})
		if err != nil && readErr == nil {
			readErr = err
		}
		var out []string
		for _, t := range list {
			cid := idOf(t["id"])
			if cid == taskID {
				continue // the written task keeps the parent its patch gives it
			}
			if _, seen := rows[cid]; !seen {
				rows[cid] = dated(t)
			}
			out = append(out, cid)
		}
		return out
	}
	// followers[kind]: the task when its date of kind changed (or it moved while it
	// has none), and below it each subtask without that date, down to one that has it.
	followers := map[string]map[string]bool{"relative": {}, "deadline": {}}
	var on []json.RawMessage
	for kind, own := range map[string]bool{"relative": hasDue, "deadline": hasDeadline} {
		if !own && !(hasParent && !zoned.HasOwnDate(self, kind)) {
			continue
		}
		seen := followers[kind]
		seen[taskID] = true
		for queue := []string{taskID}; len(queue) > 0; {
			id := queue[len(queue)-1]
			queue = queue[:len(queue)-1]
			for _, c := range children(id) {
				if r := rows[c]; !seen[c] && r != nil && !zoned.HasOwnDate(*r, kind) {
					seen[c] = true
					queue = append(queue, c)
				}
			}
		}
	}
	for _, m := range followers {
		for id := range m {
			key, _ := json.Marshal(id)
			on = append(on, key)
		}
	}
	if readErr != nil {
		return nil, readErr
	}
	if len(on) == 0 {
		return nil, nil
	}
	list, err := s.sync.ListWhere(ctx, uid, "reminder", false, &opsync.Match{Field: "task_id", Values: on})
	if err != nil {
		return nil, err
	}
	var loc *time.Location
	var ops []opsync.Op
	for _, rem := range list {
		kind := idOf(rem["kind"])
		taskOf := idOf(rem["task_id"])
		if (kind != "relative" && kind != "deadline") || !followers[kind][taskOf] {
			continue
		}
		if loc == nil {
			loc = s.tzLocation(ctx, uid)
		}
		id := idOf(rem["id"])
		source, found := zoned.ReminderSource(taskOf, kind, get)
		offset := rem["offset_minutes"]
		// A reminder typed as a time of day keeps it (reminder-keeps-time D2).
		if kept, changed := zoned.KeptOffset(kind, rem["at_time"], rem["fire_at"], offset, sourceDue(source, found), loc); changed && withinOffset(kept) {
			offset = kept
			ops = append(ops, opsync.Op{ID: ids.New(), Entity: "reminder", EntityID: id, Field: "offset_minutes", Value: kept, TS: ts, Device: device})
		}
		fire := zoned.SourceFireAt(kind, source, found, offset, loc)
		ops = append(ops, opsync.Op{ID: ids.New(), Entity: "reminder", EntityID: id, Field: "fire_at", Value: fire, TS: ts, Device: device})
		if !opsync.SameJSON(fire, rem["fire_at"]) {
			for _, f := range []string{"delivered_at", "dismissed_at"} {
				if !isNullish(rem[f]) {
					ops = append(ops, opsync.Op{ID: ids.New(), Entity: "reminder", EntityID: id, Field: f, Value: json.RawMessage("null"), TS: ts, Device: device})
				}
			}
		}
	}
	if readErr != nil {
		return nil, readErr
	}
	return ops, nil
}

// withinOffset is whether a rewritten offset is one the op schema takes (a year either way).
func withinOffset(raw json.RawMessage) bool {
	var n int64
	return json.Unmarshal(raw, &n) == nil && n >= -opsync.MaxReminderOffset && n <= opsync.MaxReminderOffset
}

// sourceDue is the due a relative reminder counts from, nil without one.
func sourceDue(source zoned.Dated, found bool) *zoned.Due {
	if !found {
		return nil
	}
	return zoned.DecodeDue(source.Due)
}

// locationReminderBody checks a REST reminder write against the location kinds
// (OpenSpec change location-reminders, design D6): an arrive or leave reminder
// needs a radius of 100 to 5,000 metres and takes no firing time or offset;
// another kind takes no radius. Changing the kind clears the fields the new
// kind does not have. It returns the user-facing refusal, or "".
func locationReminderBody(body, merged map[string]json.RawMessage) string {
	_, kindSent := body["kind"]
	if !opsync.IsLocationKind(idOf(merged["kind"])) {
		if !isNullish(body["radius_m"]) {
			return "reminder.radius_m is only for the kinds arrive and leave"
		}
		if kindSent && !isNullish(merged["radius_m"]) {
			body["radius_m"] = json.RawMessage("null")
		}
		return ""
	}
	for _, f := range []string{"fire_at", "offset_minutes"} {
		if !isNullish(body[f]) {
			return "reminder." + f + " is not set on an arrive or leave reminder: it fires on your phone at the task's location"
		}
		if kindSent && !isNullish(merged[f]) {
			body[f] = json.RawMessage("null")
		}
	}
	var radius int64
	if r := merged["radius_m"]; isNullish(r) || json.Unmarshal(r, &radius) != nil || radius < opsync.MinReminderRadius || radius > opsync.MaxReminderRadius {
		return fmt.Sprintf("reminder.radius_m must be a whole number of metres from %d to %d", opsync.MinReminderRadius, opsync.MaxReminderRadius)
	}
	return ""
}

// completeReminderBody fills in a REST reminder write: defaults on create, and
// fire_at for a relative reminder computed from its task's due date when the
// caller did not send one. It returns a user-facing message when the body is
// rejected (an unknown or deleted task).
func (s *Server) completeReminderBody(ctx context.Context, uid string, body map[string]json.RawMessage, existing opsync.Entity) (string, error) {
	merged := opsync.Entity{}
	maps.Copy(merged, existing)
	maps.Copy(merged, body)
	if existing == nil {
		for _, f := range []string{"delivered_at", "dismissed_at", "deleted_at", "offset_minutes"} {
			if _, has := body[f]; !has {
				body[f] = json.RawMessage("null")
			}
		}
		if _, has := body["kind"]; !has {
			body["kind"] = json.RawMessage(`"absolute"`)
			merged["kind"] = body["kind"]
		}
		if _, has := body["task_id"]; !has {
			return "reminder.task_id is required", nil
		}
	}
	if msg := locationReminderBody(body, merged); msg != "" {
		return msg, nil
	}
	taskID := idOf(merged["task_id"])
	if _, has := body["task_id"]; has {
		t, err := s.sync.Get(ctx, uid, "task", taskID)
		if err != nil {
			return "", err
		}
		if t == nil || t.Deleted() {
			return "reminder.task_id references an unknown or deleted task", nil
		}
	}
	_, offsetSent := body["offset_minutes"]
	_, fireSent := body["fire_at"]
	kind := idOf(merged["kind"])
	// A new offset or kind without a time of day is no longer the typed time
	// (reminder-keeps-time D3).
	if _, atSent := body["at_time"]; existing != nil && !atSent && (offsetSent || body["kind"] != nil) && !isNullish(existing["at_time"]) {
		body["at_time"] = json.RawMessage("null")
	}
	if (kind == "relative" || kind == "deadline") && !fireSent && (existing == nil || offsetSent || body["kind"] != nil) {
		// From the task's own date, or the nearest task above with one (subtask-reminders-follow-parent).
		var lookupErr error
		source, found := zoned.ReminderSource(taskID, kind, func(id string) (zoned.Dated, bool) {
			t, err := s.sync.Get(ctx, uid, "task", id)
			if err != nil {
				lookupErr = err
			}
			if t == nil || t.Deleted() {
				return zoned.Dated{}, false
			}
			return zoned.Dated{ParentID: idOf(t["parent_id"]), Due: t["due"], Deadline: t["deadline"]}, true
		})
		if lookupErr != nil {
			return "", lookupErr
		}
		body["fire_at"] = zoned.SourceFireAt(kind, source, found, merged["offset_minutes"], s.tzLocation(ctx, uid))
	}
	return "", nil
}
