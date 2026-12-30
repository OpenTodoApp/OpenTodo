package agenttools

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Apply turns a ChangeSet into ops and applies them as one batch with
// ApplyStrict as the caller's user, device agent:<token-id> and one server
// timestamp, then wakes devices with NotifyApplied (design D4). Sharing roles,
// validation and comment rules are checked per op exactly as for REST writes;
// one refused op refuses the whole batch and nothing is stored.
func (r *Registry) Apply(ctx context.Context, c Caller, cs ChangeSet) (opsync.ApplyResult, error) {
	res, _, err := r.applyAt(ctx, c, cs)
	return res, err
}

// applyAt is Apply that also answers the timestamp the batch was written
// with, which with the device names the write (mcp-undo-write D1).
func (r *Registry) applyAt(ctx context.Context, c Caller, cs ChangeSet) (opsync.ApplyResult, int64, error) {
	if len(cs) == 0 {
		return opsync.ApplyResult{}, 0, nil
	}
	device := c.Device()
	ts := r.opTS()
	for _, ch := range cs {
		if ch.bodyVersion != "" {
			ctx = opsync.WithBodyVersion(ctx, ch.Entity, ch.EntityID, ch.bodyVersion)
		}
	}
	var ops []opsync.Op
	for _, ch := range cs {
		placeInReach(ctx, ch)
		fields := make([]string, 0, len(ch.Patch))
		for f := range ch.Patch {
			fields = append(fields, f)
		}
		sort.Strings(fields)
		for _, f := range fields {
			id := ids.New()
			if ch.opSeed != "" {
				id = ids.NameID("agent-op", ch.opSeed+":"+ch.Entity+":"+ch.EntityID+":"+f)
			}
			ops = append(ops, opsync.Op{ID: id, Entity: ch.Entity, EntityID: ch.EntityID, Field: f, Value: ch.Patch[f], TS: ts, Device: device})
		}
		if r.extraOps != nil {
			extra, err := r.extraOps(ctx, c.UserID, ch, ts, device)
			if err != nil {
				return opsync.ApplyResult{}, 0, err
			}
			ops = append(ops, extra...)
		}
	}
	res, err := r.sync.ApplyStrict(ctx, c.UserID, ops)
	if err != nil {
		return res, 0, applyError(err)
	}
	if res.Applied > 0 {
		r.sync.NotifyApplied(res, device)
		if r.applied != nil {
			r.applied(ctx, c.UserID, ops)
		}
	}
	return res, ts, nil
}

// applyError maps a refused batch onto a tool error the assistant can explain.
func applyError(err error) error {
	var rej *opsync.RejectedError
	var changed *opsync.BodyChangedError
	switch {
	case errors.As(err, &changed):
		return bodyChanged(changed.Current)
	case errors.As(err, &rej):
		item := map[string]any{"entity": rej.Op.Entity, "id": rej.Op.EntityID, "reason": rej.Reason}
		msg := "the change was refused and nothing was applied"
		switch rej.Reason {
		case opsync.ReasonForbidden:
			msg = "your role does not allow this change; nothing was applied"
		case opsync.ReasonScopeChange:
			msg = "a task cannot move between projects that are shared differently; nothing was applied"
		case opsync.ReasonTooManyAppends:
			msg = fmt.Sprintf("this note already holds %d appended texts that no device has merged yet; open it on a device first; nothing was applied", opsync.MaxPendingAppends)
		case opsync.ReasonAppendTaken:
			msg = "an append with this append_id exists already; choose another id; nothing was applied"
		case opsync.ReasonTooLarge:
			msg = "the note would become too long; nothing was applied"
		case opsync.ReasonNoteAhead:
			msg = opsync.NoteAheadMessage + "; nothing was applied"
		case opsync.ReasonSeriesDateTaken:
			// A series moved onto a date with one of its records (server-series-move).
			date, state := opsync.SeriesDateTaken(rej)
			item["date"], item["state"] = date, state
			msg = strings.TrimPrefix(opsync.SeriesDateMessage(rej), "task.due: ") + "; nothing was applied"
		case opsync.ReasonStaleCiphertext:
			// A v2 envelope's stamp is the op's timestamp (e2ee-rollback D3).
			cur, _ := strconv.ParseInt(rej.Detail, 10, 64)
			item["currentTs"] = cur
			msg = "the encrypted value is stamped before the field's current value; seal it again with a stamp after currentTs; nothing was applied"
		case opsync.ReasonCiphertextOutdated:
			msg = "the encrypted value uses the older enc:v1: format, which this account no longer accepts; seal it as enc:v2: (update ot for ot mcp --decrypt); nothing was applied"
		case opsync.ReasonClockSkew:
			msg = "the encrypted value is stamped too far ahead of the server's clock; nothing was applied"
		case opsync.ReasonRateLimited:
			msg = "too many comments in a short time; nothing was applied"
			return &ToolError{Code: "rate_limited", Message: msg, Data: map[string]any{"retry_after_seconds": 60, "items": []any{item}}}
		}
		return &ToolError{Code: rej.Reason, Message: msg, Data: map[string]any{"items": []any{item}}}
	case errors.Is(err, opsync.ErrWriteLimit):
		return toolErr("write_limit", "this account's write budget is used up; nothing was applied")
	case errors.Is(err, opsync.ErrInvalidOp):
		return argErr(strings.TrimPrefix(err.Error(), opsync.ErrInvalidOp.Error()+": "))
	}
	return err
}

// opTS issues timestamps for agent writes from the sync service's server clock,
// shared with REST and every other server writer: two calls within one
// millisecond must not tie under last-writer-wins. (Registry.now only decides
// calendar dates.)
func (r *Registry) opTS() int64 { return r.sync.ServerTS() }

// stamp is a wall-clock Unix millisecond value for created_at, completed_at
// and deleted_at fields.
func stamp() int64 { return time.Now().UnixMilli() }
