package a2a_test

import (
	"context"
	"slices"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/a2a"
)

// TestEveryTerminalStateWritesOneCommentAndCloses checks each state the agent can
// end a task in: one comment with the agent's words, the delegation closed, and
// no task op written.
func TestEveryTerminalStateWritesOneCommentAndCloses(t *testing.T) {
	cases := []struct {
		state, reply, want string
	}{
		{a2a.StateFailed, "disk full", "The agent could not finish the task.\n\ndisk full"},
		{a2a.StateRejected, "out of scope", "The agent declined the task.\n\nout of scope"},
		{a2a.StateCanceled, "", "The agent canceled the task."},
	}
	e := setup(t)
	ctx := context.Background()
	for _, c := range cases {
		e.ops.setTask("t-"+c.state, map[string]any{"title": c.state, "assignee_id": agent})
		e.assign(t, "t-"+c.state)
	}
	e.runOnce()
	for _, c := range cases {
		open, _ := e.st.OpenForTask(ctx, "t-"+c.state)
		if len(open) != 1 {
			t.Fatalf("%s: no open delegation after send", c.state)
		}
		if c.reply != "" {
			e.ag.SetState(open[0].A2ATaskID, c.state, c.reply)
		} else {
			e.ag.SetState(open[0].A2ATaskID, c.state)
		}
	}
	e.advance(a2a.PollCap)
	e.runOnce()
	got := e.ops.comments()
	for _, c := range cases {
		if !slices.Contains(got, c.want) {
			t.Fatalf("%s: comments %q do not include %q", c.state, got, c.want)
		}
		if open, _ := e.st.OpenForTask(ctx, "t-"+c.state); len(open) != 0 {
			t.Fatalf("%s: terminal state left the delegation open", c.state)
		}
	}
	if n := e.ops.taskWrites(); n != 0 {
		t.Fatalf("terminal states wrote %d task ops", n)
	}
}

// TestSwitchIsOffByDefault: nothing leaves the server until the owner turns it on.
func TestSwitchIsOffByDefault(t *testing.T) {
	e := setup(t)
	sw := a2a.NewSwitch(e.db, nil)
	if sw.On(context.Background()) {
		t.Fatal("integrations.a2a is on by default; it must be off")
	}
}
