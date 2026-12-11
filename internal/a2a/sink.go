package a2a

import (
	"context"
	"log/slog"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/notify"
)

// Sink queues a delegation for each assignment to an agent account that has a
// connection (OpenSpec change `a2a-dispatch`, design D1). It runs after commit,
// like every notify sink, so it can never fail a sync batch. It queues nothing
// while the owner switch is off (Enabled), which is the privacy gate: task text
// leaves the server only with the owner's consent.
type Sink struct {
	Store *Store
	// Enabled reports the owner switch. A nil Enabled queues nothing.
	Enabled func(ctx context.Context) bool
	Log     *slog.Logger
}

// Assigned implements notify.Sink.
func (k *Sink) Assigned(ctx context.Context, e notify.Assigned) {
	if k == nil || k.Enabled == nil || !k.Enabled(ctx) {
		return
	}
	// An agent's own assignment is not delegated back to it (spec "Delegation triggers").
	if e.AssigneeID == "" || e.AssigneeID == e.ActorID {
		return
	}
	c, err := k.Store.Connection(ctx, e.AssigneeID)
	if err != nil || c == nil || !c.Enabled {
		if err != nil {
			k.logger().Error("a2a: connection lookup", "err", err)
		}
		return
	}
	if _, err := k.Store.Enqueue(ctx, ids.New(), e.AssigneeID, e.TaskID); err != nil {
		k.logger().Error("a2a: queue delegation", "err", err)
	}
}

func (k *Sink) logger() *slog.Logger {
	if k.Log == nil {
		return slog.Default()
	}
	return k.Log
}

var _ notify.Sink = (*Sink)(nil)
