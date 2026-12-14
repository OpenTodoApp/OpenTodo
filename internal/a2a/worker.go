package a2a

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log/slog"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/poll"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// InFlight is how many delegations one pass handles in parallel; MaxDue bounds
// how many due rows one pass reads.
const (
	InFlight = 4
	MaxDue   = 100
)

// TruncatedNote ends an agent reply that did not fit one synced value.
const TruncatedNote = "[Agent reply truncated]"

// Ops is the part of the sync service the worker uses: reading the task and its
// project as the agent account, writing its comments, and telling the devices.
// *opsync.Service satisfies it; tests use a fake.
type Ops interface {
	Get(ctx context.Context, userID, entity, id string) (opsync.Entity, error)
	ApplyStrict(ctx context.Context, userID string, ops []opsync.Op) (opsync.ApplyResult, error)
	NotifyApplied(res opsync.ApplyResult, originDevice string)
	ServerTSAt(ms int64) int64
	// TaskComments is the thread on a task the agent account can see (spec "Human replies").
	TaskComments(ctx context.Context, userID, taskID string) ([]opsync.Entity, error)
}

// Worker sends queued delegations and polls the open ones, under the jobs leader
// (design D2, D3). It writes nothing a human decides: an agent's reply becomes a
// comment, never a state change (design D5).
type Worker struct {
	Store  *Store
	Tokens *Tokens
	Ops    Ops
	Client *Client
	// Enabled reports the owner switch. While it is off nothing is sent or polled.
	Enabled func(ctx context.Context) bool
	// Audit records a delegation's end (spec "Audit"). Nil records nothing.
	Audit *audit.Recorder
	poll.Base
}

// NewWorker wires the worker on the server database and data directory.
func NewWorker(db *sql.DB, dataDir string, ops Ops, allowPrivate func(context.Context) bool, log *slog.Logger) *Worker {
	return &Worker{Store: NewStore(db), Tokens: NewTokens(dataDir), Ops: ops, Client: NewClient(allowPrivate), Base: poll.Base{Log: log}}
}

// save writes a delegation and, when it ends, records the end in the audit log. The
// outcome is the delegation's state when it reached the agent, or a reason code when it
// stopped before (queued, never sent).
func (w *Worker) save(ctx context.Context, d Delegation) error {
	if err := w.Store.Save(ctx, d); err != nil {
		return err
	}
	if d.ClosedAt != 0 && w.Audit != nil {
		outcome := d.State
		if !Terminal(outcome) {
			outcome = "stopped"
		}
		if !d.Sent() {
			outcome = "not_sent"
		}
		w.Audit.Record(ctx, audit.AgentDelegationClosed(d.AgentUserID, d.ID, outcome))
	}
	return nil
}

// SetClock replaces the worker's and its store's clock (tests).
func (w *Worker) SetClock(now func() time.Time) { w.Base.SetClock(now); w.Store.SetClock(now) }

// RunOnce handles the delegations due now that the open limits admit.
func (w *Worker) RunOnce(ctx context.Context) {
	if w.Enabled != nil && !w.Enabled(ctx) {
		return
	}
	due, err := w.Store.Due(ctx, MaxDue)
	if err != nil {
		w.Logger().Error("a2a: due delegations", "err", err)
		return
	}
	admitted, err := w.Store.Admit(ctx, due)
	if err != nil {
		w.Logger().Error("a2a: admit delegations", "err", err)
		return
	}
	poll.Each(admitted, InFlight, func(d *Delegation) { w.step(ctx, *d) })
}

// step handles one delegation: a task no longer assigned to the agent is
// cancelled first; otherwise a queued one is sent and a sent one is polled.
func (w *Worker) step(ctx context.Context, d Delegation) {
	conn, err := w.Store.Connection(ctx, d.AgentUserID)
	if err != nil || conn == nil {
		if err != nil {
			w.Logger().Error("a2a: connection", "err", err)
		}
		return
	}
	task, err := w.Ops.Get(ctx, d.AgentUserID, "task", d.TaskID)
	if err != nil {
		w.Logger().Error("a2a: read task", "err", err)
		return
	}
	if task == nil || !opsync.IsNull(task["deleted_at"]) || opsync.StringOf(task["assignee_id"]) != d.AgentUserID {
		if err := w.Cancel(ctx, d, conn, "task no longer assigned to the agent"); err != nil {
			w.Logger().Error("a2a: cancel", "err", err)
		}
		return
	}
	if !d.Sent() {
		w.send(ctx, d, conn, task)
		return
	}
	w.poll(ctx, d, conn)
}

// send delegates a queued task. The message carries the delegation id, so a
// retry after a lost answer reaches the same agent task (spec "Send retries").
func (w *Worker) send(ctx context.Context, d Delegation, conn *Connection, task opsync.Entity) {
	now := w.Now()
	brief, err := w.brief(ctx, d.AgentUserID, task)
	if err != nil {
		w.Logger().Error("a2a: brief", "err", err)
		return
	}
	msg, err := BuildMessage(d.ID, brief)
	if errors.Is(err, ErrEncryptedProject) {
		d.LastError, d.ClosedAt, d.NextDueAt = ErrEncryptedProject.Error(), now.UnixMilli(), now.UnixMilli()
		if err := w.save(ctx, d); err != nil {
			w.Logger().Error("a2a: save", "err", err)
		}
		return
	}
	token, err := w.Tokens.Get(d.AgentUserID)
	if err == nil && token == "" {
		err = errors.New("credential missing")
	}
	var res SendResult
	if err == nil {
		res, err = w.Client.WithBinding(conn.ProtocolBinding).SendMessage(ctx, conn.EndpointURL, token, msg)
	}
	if err != nil {
		w.sendFailed(ctx, d, err)
		return
	}
	if err := w.Store.SaveConnectionOK(ctx, conn, now); err != nil {
		w.Logger().Error("a2a: connection status", "err", err)
	}
	// Comments written before the send are part of the brief; only later ones are replies.
	d.RepliedThrough = now.UnixMilli()
	switch {
	case res.Task != nil:
		d.A2ATaskID, d.A2AContextID = res.Task.ID, res.Task.ContextID
		if err := w.observe(ctx, &d, conn, *res.Task, now); err != nil {
			w.Logger().Error("a2a: record", "err", err)
		}
	case res.Message != nil:
		// The agent answered without a task: the answer is the result.
		d.State, d.LastError = StateCompleted, ""
		d.Transitions++
		body := partsText(res.Message.Parts)
		if err := w.writeComment(ctx, &d, conn, completedBody(body)); err != nil {
			w.Logger().Error("a2a: comment", "err", err)
			return
		}
		d.ClosedAt, d.NextDueAt = now.UnixMilli(), now.UnixMilli()
		if err := w.save(ctx, d); err != nil {
			w.Logger().Error("a2a: save", "err", err)
		}
	default:
		w.sendFailed(ctx, d, errors.New("empty answer"))
	}
}

// sendFailed records a failed attempt and schedules the next one with backoff;
// after MaxSendAttempts the delegation closes unsent, with the reason kept.
func (w *Worker) sendFailed(ctx context.Context, d Delegation, err error) {
	now := w.Now()
	d.Attempts++
	d.LastError = errorReason(err)
	if d.Attempts >= MaxSendAttempts {
		d.ClosedAt, d.NextDueAt = now.UnixMilli(), now.UnixMilli()
	} else {
		d.NextDueAt = now.Add(backoff(d.Attempts)).UnixMilli()
	}
	if err := w.save(ctx, d); err != nil {
		w.Logger().Error("a2a: save", "err", err)
	}
}

// poll reads a sent delegation's task and writes back what changed.
func (w *Worker) poll(ctx context.Context, d Delegation, conn *Connection) {
	now := w.Now()
	token, err := w.Tokens.Get(d.AgentUserID)
	if err == nil && token == "" {
		err = errors.New("credential missing")
	}
	var t Task
	if err == nil {
		t, err = w.Client.WithBinding(conn.ProtocolBinding).GetTask(ctx, conn.EndpointURL, token, d.A2ATaskID)
	}
	switch {
	case errors.Is(err, ErrTaskNotFound):
		d.LastError, d.ClosedAt, d.NextDueAt = "agent no longer has the task", now.UnixMilli(), now.UnixMilli()
		if err := w.save(ctx, d); err != nil {
			w.Logger().Error("a2a: save", "err", err)
		}
		return
	case err != nil:
		d.PollFailures++
		d.LastError = errorReason(err)
		if d.PollFailures >= MaxPollFailures {
			d.LastError = "stopped after repeated failures: " + d.LastError
			d.ClosedAt, d.NextDueAt = now.UnixMilli(), now.UnixMilli()
		} else {
			d.NextDueAt = now.Add(backoff(d.PollFailures)).UnixMilli()
		}
		if err := w.save(ctx, d); err != nil {
			w.Logger().Error("a2a: save", "err", err)
		}
		return
	}
	d.LastError, d.PollFailures = "", 0
	if err := w.observe(ctx, &d, conn, t, now); err != nil {
		w.Logger().Error("a2a: record", "err", err)
	}
	if d.State == StateInputRequired {
		w.reply(ctx, &d, conn, token)
	}
}

// reply sends the human comments written since the last reply as one message in the
// delegation's task and context (spec "Human replies"). The agent's own comments are
// never sent back. The cursor moves only once the agent has accepted the message, and
// the message id derives from the cursor, so a retry after a lost answer is the same
// message.
func (w *Worker) reply(ctx context.Context, d *Delegation, conn *Connection, token string) {
	comments, err := w.Ops.TaskComments(ctx, d.AgentUserID, d.TaskID)
	if err != nil {
		w.Logger().Error("a2a: comments", "err", err)
		return
	}
	var texts []string
	newest := d.RepliedThrough
	for _, c := range comments {
		at := int64(opsync.NumberOf(c["created_at"]))
		if !opsync.IsNull(c["deleted_at"]) || opsync.StringOf(c["author_id"]) == d.AgentUserID || at <= d.RepliedThrough {
			continue
		}
		if s := strings.TrimSpace(opsync.StringOf(c["body"])); s != "" {
			texts = append(texts, s)
		}
		newest = max(newest, at)
	}
	if len(texts) == 0 {
		return
	}
	msg := Message{
		MessageID: ids.NameID("a2a-reply", d.ID+"\x00"+strconv.FormatInt(newest, 10)),
		ContextID: d.A2AContextID,
		TaskID:    d.A2ATaskID,
		Role:      RoleUser,
		Parts:     []Part{{Text: strings.Join(texts, "\n\n")}},
	}
	if _, err := w.Client.WithBinding(conn.ProtocolBinding).SendMessage(ctx, conn.EndpointURL, token, msg); err != nil {
		w.Logger().Error("a2a: reply", "err", err)
		return
	}
	d.RepliedThrough = newest
	if err := w.save(ctx, *d); err != nil {
		w.Logger().Error("a2a: save", "err", err)
	}
}

// SetEnabled turns a connection on or off. Turning it off cancels the agent's open
// delegations and stops the polling (spec "Cancellation").
func (w *Worker) SetEnabled(ctx context.Context, agentID string, enabled bool) error {
	if err := w.Store.SetConnectionEnabled(ctx, agentID, enabled); err != nil {
		return err
	}
	if enabled {
		return nil
	}
	return w.CancelAgent(ctx, agentID, "connection disabled")
}

// observe records an agent's task status. A change of state is written back as
// a comment (for the states that matter), then saved; a terminal state closes
// the delegation. An unchanged poll waits longer, up to PollCap.
func (w *Worker) observe(ctx context.Context, d *Delegation, conn *Connection, t Task, now time.Time) error {
	state := t.Status.State
	if state == "" {
		state = StateSubmitted
	}
	if state != d.State {
		d.State = state
		d.Transitions++
		d.PollWaitMs = PollBase.Milliseconds()
		if body, ok := statusBody(t); ok {
			if err := w.writeComment(ctx, d, conn, body); err != nil {
				return err
			}
		}
	} else {
		wait := time.Duration(d.PollWaitMs) * time.Millisecond
		wait = min(max(wait*2, PollBase), PollCap)
		d.PollWaitMs = wait.Milliseconds()
	}
	if d.State == StateInputRequired {
		// A person may answer at any time, so the poll stays at the base interval.
		d.PollWaitMs = PollBase.Milliseconds()
	}
	if Terminal(d.State) {
		d.ClosedAt, d.NextDueAt = now.UnixMilli(), now.UnixMilli()
	} else {
		d.NextDueAt = now.Add(time.Duration(d.PollWaitMs) * time.Millisecond).UnixMilli()
	}
	return w.save(ctx, *d)
}

// Cancel asks the agent to stop a sent task and closes the delegation. A refusal
// or an unreachable agent is recorded on the delegation, and the delegation closes
// either way, so polling stops (spec "Cancellation").
func (w *Worker) Cancel(ctx context.Context, d Delegation, conn *Connection, reason string) error {
	now := w.Now()
	if d.Sent() && d.A2ATaskID != "" && conn != nil && conn.EndpointURL != "" {
		token, _ := w.Tokens.Get(d.AgentUserID)
		_, err := w.Client.WithBinding(conn.ProtocolBinding).CancelTask(ctx, conn.EndpointURL, token, d.A2ATaskID)
		switch {
		case errors.Is(err, ErrTaskNotFound), err == nil:
		case errors.Is(err, ErrNotCancelable):
			reason += "; could not cancel: the agent refused"
		default:
			reason += "; could not cancel: " + errorReason(err)
		}
	}
	d.LastError, d.ClosedAt, d.NextDueAt = reason, now.UnixMilli(), now.UnixMilli()
	return w.save(ctx, d)
}

// CancelAgent cancels every open delegation of an agent account, for a disabled
// or deleted connection.
func (w *Worker) CancelAgent(ctx context.Context, agentID, reason string) error {
	open, err := w.Store.OpenForAgent(ctx, agentID)
	if err != nil {
		return err
	}
	conn, err := w.Store.Connection(ctx, agentID)
	if err != nil {
		return err
	}
	for _, d := range open {
		if err := w.Cancel(ctx, d, conn, reason); err != nil {
			return err
		}
	}
	return nil
}

// writeComment writes one comment as the agent account, under the connection's
// device. Its id derives from the delegation and its transition count, so a
// repeated write after a failed save is one comment (the op log dedupes it).
func (w *Worker) writeComment(ctx context.Context, d *Delegation, conn *Connection, body string) error {
	now := w.Now().UnixMilli()
	cid := ids.NameID("a2a-comment", d.ID+"\x00"+strconv.Itoa(d.Transitions))
	body = e2ee.FitText(strings.TrimSpace(body), opsync.MaxValueBytes, func(b string, cut bool) string {
		if !cut {
			return b
		}
		return strings.TrimRight(b, " \n\t") + "\n\n" + TruncatedNote
	})
	fields := []struct {
		name  string
		value json.RawMessage
	}{
		{"task_id", opsync.JSONOf(d.TaskID)},
		{"body", opsync.JSONOf(body)},
		{"author_id", opsync.JSONOf(d.AgentUserID)},
		{"mentions", opsync.JSONOf([]string{})},
		{"created_at", json.RawMessage(strconv.FormatInt(now, 10))},
		{"deleted_at", json.RawMessage("null")},
		{"parent_id", json.RawMessage("null")},
		{"edited_at", json.RawMessage("null")},
	}
	device := opsync.A2ADevice(d.AgentUserID)
	ops := make([]opsync.Op, 0, len(fields))
	for _, f := range fields {
		ops = append(ops, opsync.Op{ID: ids.NameID("a2a-comment-op", cid+"\x00"+f.name), Entity: "comment", EntityID: cid,
			Field: f.name, Value: f.value, TS: w.Ops.ServerTSAt(now), Device: device})
	}
	res, err := w.Ops.ApplyStrict(ctx, d.AgentUserID, ops)
	if err != nil {
		return err
	}
	if res.Applied > 0 {
		w.Ops.NotifyApplied(res, device)
	}
	return nil
}

// brief reads what a delegation may carry, from the task and its project as the
// agent account sees them.
func (w *Worker) brief(ctx context.Context, agentID string, task opsync.Entity) (Brief, error) {
	b := Brief{Title: opsync.StringOf(task["title"]), Description: opsync.StringOf(task["description"])}
	b.Encrypted = e2ee.IsCiphertextJSON(task["title"]) || e2ee.IsCiphertextJSON(task["description"])
	if pid := opsync.StringOf(task["project_id"]); pid != "" {
		p, err := w.Ops.Get(ctx, agentID, "project", pid)
		if err != nil {
			return b, err
		}
		if p != nil {
			b.Project = opsync.StringOf(p["name"])
			b.Encrypted = b.Encrypted || e2ee.IsCiphertextJSON(p["name"])
		}
	}
	if !opsync.IsNull(task["due"]) {
		var due struct {
			Date string `json:"date"`
		}
		if json.Unmarshal(task["due"], &due) == nil {
			b.Due = due.Date
		}
	}
	return b, nil
}

// statusBody is the comment for a state, and whether a state gets one at all.
// Working and submitted are progress, not news.
func statusBody(t Task) (string, bool) {
	text := partsText(statusParts(t))
	switch t.Status.State {
	case StateInputRequired:
		return withDetail("The agent needs more information.", text), true
	case StateAuthRequired:
		return withDetail("The agent needs authorization before it can continue.", text), true
	case StateCompleted:
		if out := artifactText(t.Artifacts); out != "" {
			return out, true
		}
		return completedBody(text), true
	case StateFailed:
		return withDetail("The agent could not finish the task.", text), true
	case StateRejected:
		return withDetail("The agent declined the task.", text), true
	case StateCanceled:
		return "The agent canceled the task.", true
	}
	return "", false
}

func statusParts(t Task) []Part {
	if t.Status.Message == nil {
		return nil
	}
	return t.Status.Message.Parts
}

func completedBody(text string) string {
	if text == "" {
		return "Done."
	}
	return text
}

func withDetail(head, text string) string {
	if text == "" {
		return head
	}
	return head + "\n\n" + text
}

func artifactText(arts []Artifact) string {
	var out []string
	for _, a := range arts {
		if s := partsText(a.Parts); s != "" {
			out = append(out, s)
		}
	}
	return strings.Join(out, "\n\n")
}

// partsText joins the text of parts; a file or structured part is never shown,
// only noted (spec "File parts are noted, not stored").
func partsText(parts []Part) string {
	var out []string
	for _, p := range parts {
		if p.IsFile() {
			name := p.Filename
			if name == "" {
				name = p.MediaType
			}
			if name == "" {
				name = "unnamed"
			}
			out = append(out, "[file omitted: "+name+"]")
			continue
		}
		if s := strings.TrimSpace(p.Text); s != "" {
			out = append(out, s)
		}
	}
	return strings.Join(out, "\n")
}

// backoff is the wait before retry n (1-based): PollBase doubling to PollCap.
func backoff(n int) time.Duration {
	d := PollBase
	for i := 1; i < n && d < PollCap; i++ {
		d *= 2
	}
	return min(d, PollCap)
}

// errorReason is a short, credential-free reason for an error (the client's
// errors name a status, never the request).
func errorReason(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}
