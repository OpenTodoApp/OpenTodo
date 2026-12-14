package a2a_test

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/a2a"
	"github.com/OpenTodoApp/opentodo/internal/a2a/a2atest"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/notify"
	"github.com/OpenTodoApp/opentodo/internal/store"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

const (
	owner = "u-owner"
	agent = "u-agent"
)

// fakeOps stands in for the sync service: it serves tasks and projects and
// records every op the worker writes.
type fakeOps struct {
	mu       sync.Mutex
	entities map[string]opsync.Entity // "task:<id>", "project:<id>"
	applied  []opsync.Op
	devices  []string
}

func (f *fakeOps) Get(_ context.Context, _ string, entity, id string) (opsync.Entity, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.entities[entity+":"+id], nil
}

func (f *fakeOps) ApplyStrict(_ context.Context, _ string, ops []opsync.Op) (opsync.ApplyResult, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.applied = append(f.applied, ops...)
	return opsync.ApplyResult{Applied: len(ops)}, nil
}

func (f *fakeOps) NotifyApplied(_ opsync.ApplyResult, device string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.devices = append(f.devices, device)
}

func (f *fakeOps) ServerTSAt(ms int64) int64 { return ms }

// setTask sets a task as the fake sync service sees it.
func (f *fakeOps) setTask(id string, fields map[string]any) {
	f.mu.Lock()
	defer f.mu.Unlock()
	e := opsync.Entity{"id": opsync.JSONOf(id), "deleted_at": json.RawMessage("null")}
	for k, v := range fields {
		e[k] = opsync.JSONOf(v)
	}
	f.entities["task:"+id] = e
}

// comments returns the body of every comment the worker wrote, in order.
func (f *fakeOps) comments() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []string
	for _, op := range f.applied {
		if op.Entity == "comment" && op.Field == "body" {
			out = append(out, opsync.StringOf(op.Value))
		}
	}
	return out
}

// addComment records a comment a person (or the agent) wrote, as the sync service holds it.
func (f *fakeOps) addComment(id, author, taskID, body string, at int64) {
	f.mu.Lock()
	defer f.mu.Unlock()
	fields := map[string]any{"task_id": taskID, "body": body, "author_id": author, "created_at": at, "deleted_at": nil}
	for name, v := range fields {
		f.applied = append(f.applied, opsync.Op{Entity: "comment", EntityID: id, Field: name, Value: opsync.JSONOf(v)})
	}
}

// TaskComments returns the comments on a task, as the sync service returns them.
func (f *fakeOps) TaskComments(_ context.Context, _ string, taskID string) ([]opsync.Entity, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	byID := map[string]opsync.Entity{}
	for _, op := range f.applied {
		if op.Entity != "comment" {
			continue
		}
		e := byID[op.EntityID]
		if e == nil {
			e = opsync.Entity{"id": opsync.JSONOf(op.EntityID)}
			byID[op.EntityID] = e
		}
		e[op.Field] = op.Value
	}
	var out []opsync.Entity
	for _, e := range byID {
		if opsync.StringOf(e["task_id"]) == taskID {
			out = append(out, e)
		}
	}
	return out, nil
}

// taskWrites counts ops that touch a task: an agent's reply must never change one.
func (f *fakeOps) taskWrites() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	n := 0
	for _, op := range f.applied {
		if op.Entity != "comment" {
			n++
		}
	}
	return n
}

type clock struct{ t time.Time }

func (c *clock) Now() time.Time { return c.t }

type env struct {
	db    *sql.DB
	ops   *fakeOps
	w     *a2a.Worker
	st    *a2a.Store
	ag    *a2atest.Agent
	clock *clock
	dir   string
}

// setup builds a migrated database, a fake agent with a connection to it, and a
// worker with the owner switch on.
func setup(t *testing.T) *env {
	t.Helper()
	dir := t.TempDir()
	db, err := store.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	insertUsers(t, db, agent, owner)
	ag := a2atest.New(t)
	clk := &clock{t: time.Date(2026, 12, 8, 9, 0, 0, 0, time.UTC)}
	ops := &fakeOps{entities: map[string]opsync.Entity{}}
	w := a2a.NewWorker(db, dir, ops, func(context.Context) bool { return true }, nil)
	w.SetClock(clk.Now)
	if err := w.Tokens.Set(agent, "tok"); err != nil {
		t.Fatal(err)
	}
	st := a2a.NewStore(db)
	st.SetClock(clk.Now)
	if err := st.SaveConnection(context.Background(), a2a.Connection{AgentUserID: agent, CardURL: ag.CardURL(), EndpointURL: ag.Endpoint(),
		CredentialSet: true, Enabled: true, CreatedAt: clk.Now().UnixMilli()}); err != nil {
		t.Fatal(err)
	}
	return &env{db: db, ops: ops, w: w, st: st, ag: ag, clock: clk, dir: dir}
}

func insertUsers(t *testing.T, db *sql.DB, ids ...string) {
	t.Helper()
	for i, id := range ids {
		if _, err := db.Exec(`INSERT INTO users(id,email,name,password_hash,role,created_at) VALUES (?,?,?,?,?,?)`,
			id, id+"@example.com", id, "hash", "member", i+1); err != nil {
			t.Fatal(err)
		}
	}
}

func (e *env) advance(d time.Duration) { e.clock.t = e.clock.t.Add(d) }

// assign makes a delegation of task to the agent, through the sink, as an assignment would.
func (e *env) assign(t *testing.T, task string) {
	t.Helper()
	sink := &a2a.Sink{Store: e.st, Enabled: func(context.Context) bool { return true }}
	sink.Assigned(context.Background(), notify.Assigned{AssigneeID: agent, ActorID: owner, TaskID: task})
}

func (e *env) runOnce() { e.w.RunOnce(context.Background()) }

func TestSinkQueuesOnlyWithSwitchOnAndOneOpenPerTask(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	off := &a2a.Sink{Store: e.st, Enabled: func(context.Context) bool { return false }}
	off.Assigned(ctx, notify.Assigned{AssigneeID: agent, ActorID: owner, TaskID: "t1"})
	if open, _ := e.st.OpenForTask(ctx, "t1"); len(open) != 0 {
		t.Fatalf("switch off queued %d delegations", len(open))
	}

	on := &a2a.Sink{Store: e.st, Enabled: func(context.Context) bool { return true }}
	on.Assigned(ctx, notify.Assigned{AssigneeID: agent, ActorID: owner, TaskID: "t1"})
	on.Assigned(ctx, notify.Assigned{AssigneeID: agent, ActorID: owner, TaskID: "t1"})
	if open, _ := e.st.OpenForTask(ctx, "t1"); len(open) != 1 {
		t.Fatalf("reassigning to the same agent queued %d delegations, want 1", len(open))
	}
	// An agent's own assignment is never delegated back to it.
	on.Assigned(ctx, notify.Assigned{AssigneeID: agent, ActorID: agent, TaskID: "t2"})
	if open, _ := e.st.OpenForTask(ctx, "t2"); len(open) != 0 {
		t.Fatal("an agent's own assignment was delegated")
	}
}

func TestDelegationSendsThenStatusComesBackAsComments(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	e.ops.setTask("t1", map[string]any{"title": "Book the dentist", "assignee_id": agent, "due": map[string]string{"date": "2026-12-20"}})
	e.assign(t, "t1")

	e.runOnce()
	sends := e.ag.Sends()
	if len(sends) != 1 {
		t.Fatalf("agent received %d messages, want 1", len(sends))
	}
	if !strings.Contains(sends[0].Parts[0].Text, "Task: Book the dentist") || !strings.Contains(sends[0].Parts[0].Text, "Due: 2026-12-20") {
		t.Fatalf("message text %q", sends[0].Parts[0].Text)
	}
	open, _ := e.st.OpenForTask(ctx, "t1")
	if len(open) != 1 || open[0].State != a2a.StateSubmitted || open[0].ID != sends[0].MessageID {
		t.Fatalf("delegation after send = %+v, want submitted with messageId %q", open, sends[0].MessageID)
	}

	// Unchanged polls wait longer each time.
	e.advance(a2a.PollBase)
	e.runOnce()
	open, _ = e.st.OpenForTask(ctx, "t1")
	if open[0].PollWaitMs <= a2a.PollBase.Milliseconds() {
		t.Fatalf("unchanged poll wait %dms did not grow past %v", open[0].PollWaitMs, a2a.PollBase)
	}

	// Input required is written back as a comment; the task itself is untouched.
	e.ag.SetState(open[0].A2ATaskID, a2a.StateInputRequired, "Which dentist: Rossi or Bianchi?")
	e.advance(time.Hour)
	e.runOnce()
	if got := e.ops.comments(); len(got) != 1 || !strings.Contains(got[0], "Which dentist") {
		t.Fatalf("comments = %q", got)
	}
	open, _ = e.st.OpenForTask(ctx, "t1")
	if len(open) != 1 || open[0].State != a2a.StateInputRequired {
		t.Fatalf("input-required should keep the delegation open: %+v", open)
	}

	// Completed closes the delegation; the agent's answer is a comment, not a completion.
	e.ag.SetState(open[0].A2ATaskID, a2a.StateCompleted)
	e.advance(time.Hour)
	e.runOnce()
	if open, _ := e.st.OpenForTask(ctx, "t1"); len(open) != 0 {
		t.Fatal("completed delegation stayed open")
	}
	if got := e.ops.comments(); len(got) != 2 || got[1] != "Done." {
		t.Fatalf("comments = %q, want a second \"Done.\"", got)
	}
	if n := e.ops.taskWrites(); n != 0 {
		t.Fatalf("agent results wrote %d task ops; they must never change a task", n)
	}
	for _, d := range e.ops.devices {
		if d != opsync.A2ADevice(agent) {
			t.Fatalf("comment device = %q, want %q", d, opsync.A2ADevice(agent))
		}
	}
}

func TestJSONRPCOnlyAgentCompletesAsCommentWithoutCompletingTask(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	e.ag.JSONRPCOnly = true
	if _, err := e.w.Connect(ctx, agent, e.ag.CardURL(), nil); err != nil {
		t.Fatalf("connect JSON-RPC-only card: %v", err)
	}
	conn, err := e.st.Connection(ctx, agent)
	if err != nil || conn == nil || conn.ProtocolBinding != a2a.JSONRPCBinding {
		t.Fatalf("connection = %+v, %v; want JSONRPC", conn, err)
	}
	e.ops.setTask("t-jsonrpc", map[string]any{"title": "Prepare a report", "assignee_id": agent})
	e.assign(t, "t-jsonrpc")
	e.runOnce()
	open, _ := e.st.OpenForTask(ctx, "t-jsonrpc")
	if len(open) != 1 || open[0].A2ATaskID == "" {
		t.Fatalf("delegation after JSON-RPC send = %+v", open)
	}
	e.ag.SetState(open[0].A2ATaskID, a2a.StateCompleted, "Report is ready.")
	e.advance(a2a.PollBase)
	e.runOnce()
	if open, _ := e.st.OpenForTask(ctx, "t-jsonrpc"); len(open) != 0 {
		t.Fatalf("completed JSON-RPC delegation stayed open: %+v", open)
	}
	if got := e.ops.comments(); len(got) != 1 || got[0] != "Report is ready." {
		t.Fatalf("comments = %q, want the agent result", got)
	}
	if n := e.ops.taskWrites(); n != 0 {
		t.Fatalf("agent result wrote %d task ops; it must remain a comment", n)
	}
}

func TestEncryptedProjectIsNotSent(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	e.ops.setTask("t1", map[string]any{"title": e2ee.Prefix + "AAAA", "assignee_id": agent})
	e.assign(t, "t1")
	e.runOnce()
	if n := len(e.ag.Sends()); n != 0 {
		t.Fatalf("agent received %d messages from an encrypted task", n)
	}
	var reason string
	if err := e.db.QueryRowContext(ctx, `SELECT last_error FROM a2a_delegations WHERE task_id='t1'`).Scan(&reason); err != nil {
		t.Fatal(err)
	}
	if reason != "not sent: encrypted project" {
		t.Fatalf("reason = %q", reason)
	}
}

func TestUnassignedTaskCancelsSentDelegation(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	e.ops.setTask("t1", map[string]any{"title": "Ship it", "assignee_id": agent})
	e.assign(t, "t1")
	e.runOnce()
	open, _ := e.st.OpenForTask(ctx, "t1")
	if len(open) != 1 {
		t.Fatal("no open delegation after send")
	}
	e.ops.setTask("t1", map[string]any{"title": "Ship it", "assignee_id": "someone-else"})
	e.advance(time.Hour)
	e.runOnce()
	if got := e.ag.Canceled(); len(got) != 1 || got[0] != open[0].A2ATaskID {
		t.Fatalf("agent canceled %v, want [%s]", got, open[0].A2ATaskID)
	}
	if left, _ := e.st.OpenForTask(ctx, "t1"); len(left) != 0 {
		t.Fatal("cancelled delegation stayed open: polling would continue")
	}
}

func TestRefusedCancellationIsRecorded(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	e.ops.setTask("t1", map[string]any{"title": "Ship it", "assignee_id": agent})
	e.assign(t, "t1")
	e.runOnce()
	e.ag.RejectCancel = true
	if err := e.w.CancelAgent(ctx, agent, "connection disabled"); err != nil {
		t.Fatal(err)
	}
	var reason string
	if err := e.db.QueryRowContext(ctx, `SELECT last_error FROM a2a_delegations WHERE task_id='t1'`).Scan(&reason); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(reason, "could not cancel") {
		t.Fatalf("reason = %q, want a could-not-cancel record", reason)
	}
}

func TestRetryAfterLostAnswerReusesDelegationID(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	e.ops.setTask("t1", map[string]any{"title": "Book the dentist", "assignee_id": agent})
	e.assign(t, "t1")
	e.ag.DropNextSend = true
	e.runOnce()
	open, _ := e.st.OpenForTask(ctx, "t1")
	if len(open) != 1 || open[0].Attempts != 1 || open[0].Sent() {
		t.Fatalf("after a lost answer: %+v, want one failed attempt, still queued", open)
	}
	if wait := open[0].NextDueAt - e.clock.t.UnixMilli(); wait < a2a.PollBase.Milliseconds() {
		t.Fatalf("retry due in %dms, want the backoff", wait)
	}
	e.advance(a2a.PollBase)
	e.runOnce()
	sends := e.ag.Sends()
	if len(sends) != 2 || sends[0].MessageID != sends[1].MessageID {
		t.Fatalf("sends = %+v, want two attempts with one messageId", sends)
	}
}

func TestPollingStopsAfterRepeatedFailures(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	e.ops.setTask("t1", map[string]any{"title": "Ship it", "assignee_id": agent})
	e.assign(t, "t1")
	e.runOnce()
	// The agent starts refusing the stored credential: every poll fails.
	e.ag.Token = "changed-by-agent"
	for range a2a.MaxPollFailures {
		e.advance(a2a.PollCap)
		e.runOnce()
	}
	var reason string
	var closed sql.NullInt64
	if err := e.db.QueryRowContext(ctx, `SELECT last_error, closed_at FROM a2a_delegations WHERE task_id='t1'`).Scan(&reason, &closed); err != nil {
		t.Fatal(err)
	}
	if !closed.Valid || !strings.HasPrefix(reason, "stopped after repeated failures") {
		t.Fatalf("closed=%v reason=%q, want polling stopped", closed.Valid, reason)
	}
}

func TestLimitsKeepQueuedWorkAndAdmitAfterASlotFrees(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	now := e.clock.t.UnixMilli()
	// Ten sent delegations fill the agent's limit; the eleventh waits.
	for i := range a2a.MaxOpenPerAgent {
		e.assign(t, fmt.Sprintf("sent-%d", i))
	}
	for i := range a2a.MaxOpenPerAgent {
		if _, err := e.db.Exec(`UPDATE a2a_delegations SET state = ? WHERE task_id = ?`, a2a.StateWorking, fmt.Sprintf("sent-%d", i)); err != nil {
			t.Fatal(err)
		}
	}
	e.assign(t, "queued")
	due, err := e.st.Due(ctx, a2a.MaxDue)
	if err != nil {
		t.Fatal(err)
	}
	admitted, err := e.st.Admit(ctx, due)
	if err != nil {
		t.Fatal(err)
	}
	for _, d := range admitted {
		if d.TaskID == "queued" {
			t.Fatal("the eleventh delegation was admitted over the per-agent limit")
		}
	}
	if len(admitted) != a2a.MaxOpenPerAgent {
		t.Fatalf("admitted %d, want the %d sent ones", len(admitted), a2a.MaxOpenPerAgent)
	}
	// Closing one sent delegation frees a slot for the queued one. It is kept, not dropped.
	if _, err := e.db.Exec(`UPDATE a2a_delegations SET closed_at = ? WHERE task_id = 'sent-0'`, now); err != nil {
		t.Fatal(err)
	}
	due, _ = e.st.Due(ctx, a2a.MaxDue)
	admitted, _ = e.st.Admit(ctx, due)
	found := false
	for _, d := range admitted {
		found = found || d.TaskID == "queued"
	}
	if !found {
		t.Fatal("the queued delegation was not admitted after a slot freed")
	}
}

func TestSwitchOffSendsNothing(t *testing.T) {
	e := setup(t)
	e.ops.setTask("t1", map[string]any{"title": "Ship it", "assignee_id": agent})
	e.assign(t, "t1")
	e.w.Enabled = func(context.Context) bool { return false }
	e.runOnce()
	if n := len(e.ag.Sends()); n != 0 {
		t.Fatalf("switch off sent %d messages", n)
	}
}

func TestMessageEnvelopeIsOnlyTheBrief(t *testing.T) {
	msg, err := a2a.BuildMessage("id-1", a2a.Brief{Title: "x", Encrypted: false})
	if err != nil {
		t.Fatal(err)
	}
	if msg.TaskID != "" || msg.ContextID != "" {
		t.Fatal("message must not carry task or context ids")
	}
}

// Spec "Human replies": a person's comment on an input-required task is sent as a
// reply in the same task and context; the agent's own comments are never echoed.
func TestHumanReplyOnInputRequiredIsSentAndAgentCommentsAreNot(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	e.ops.setTask("t1", map[string]any{"title": "Book the dentist", "assignee_id": agent})
	e.assign(t, "t1")
	e.runOnce()
	open, _ := e.st.OpenForTask(ctx, "t1")
	taskID := open[0].A2ATaskID

	// The agent asks a question: that comment is written by the agent account and queues nothing.
	e.ag.SetState(taskID, a2a.StateInputRequired, "Which dentist: Rossi or Bianchi?")
	e.advance(time.Hour)
	e.runOnce()
	if n := len(e.ag.Sends()); n != 1 {
		t.Fatalf("agent received %d messages after its own comment, want 1", n)
	}

	// A person answers; the next poll sends the answer as a reply in the same task.
	e.advance(time.Second)
	e.ops.addComment("c-human", "owner", "t1", "Rossi, the one in Via Roma.", e.clock.t.UnixMilli())
	e.advance(a2a.PollBase)
	e.runOnce()
	sends := e.ag.Sends()
	if len(sends) != 2 {
		t.Fatalf("agent received %d messages, want the reply as the second", len(sends))
	}
	reply := sends[1]
	if reply.TaskID != taskID || reply.ContextID == "" || !strings.Contains(reply.Parts[0].Text, "Rossi, the one in Via Roma.") {
		t.Fatalf("reply = %+v, want the answer in task %q", reply, taskID)
	}
	if strings.Contains(reply.Parts[0].Text, "Which dentist") {
		t.Fatalf("the agent's own question was echoed back: %q", reply.Parts[0].Text)
	}

	// Nothing new to say: no further message.
	e.advance(a2a.PollBase)
	e.runOnce()
	if n := len(e.ag.Sends()); n != 2 {
		t.Fatalf("agent received %d messages with nothing new, want 2", n)
	}
}

// Spec "Cancellation": turning a connection off cancels its open delegations and stops
// polling the agent.
func TestDisablingTheConnectionCancelsOpenDelegations(t *testing.T) {
	e := setup(t)
	ctx := context.Background()
	e.ops.setTask("t1", map[string]any{"title": "Book the dentist", "assignee_id": agent})
	e.assign(t, "t1")
	e.runOnce()
	open, _ := e.st.OpenForTask(ctx, "t1")
	taskID := open[0].A2ATaskID

	if err := e.w.SetEnabled(ctx, agent, false); err != nil {
		t.Fatal(err)
	}
	if got := e.ag.Canceled(); len(got) != 1 || got[0] != taskID {
		t.Fatalf("agent canceled %q, want %q", got, taskID)
	}
	if open, _ := e.st.OpenForTask(ctx, "t1"); len(open) != 0 {
		t.Fatal("delegation stayed open after the connection was disabled")
	}
	versions := len(e.ag.Versions())
	e.advance(time.Hour)
	e.runOnce()
	if n := len(e.ag.Versions()); n != versions {
		t.Fatalf("polled a disabled connection: %d requests after, %d before", n, versions)
	}
}

// A disabled agent account, or one whose owner was deactivated, sends nothing:
// its open delegations wait until it is enabled again.
func TestDisabledAgentSendsNothing(t *testing.T) {
	e := setup(t)
	e.ops.setTask("t1", map[string]any{"title": "Book the dentist", "assignee_id": agent})
	e.assign(t, "t1")
	if _, err := e.db.Exec(`INSERT INTO user_status(user_id, deactivated_at) VALUES(?, 1)`, agent); err != nil {
		t.Fatal(err)
	}
	e.runOnce()
	if n := len(e.ag.Sends()); n != 0 {
		t.Fatalf("a disabled agent sent %d messages", n)
	}
	if _, ok, err := e.st.NextDue(context.Background()); err != nil || ok {
		t.Fatalf("NextDue for a disabled agent = %v, %v; want none", ok, err)
	}
}
