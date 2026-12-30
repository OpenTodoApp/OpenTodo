package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strconv"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The REST write path (non-negotiable 2): every REST write applies its ops as
// one strict batch (all or nothing) and wakes the user's devices when anything
// applied.

// applyAs applies ops as uid in one strict batch and, when anything applied,
// wakes every device but device.
func (s *Server) applyAs(ctx context.Context, uid, device string, ops []opsync.Op) (opsync.ApplyResult, error) {
	res, err := s.sync.ApplyStrict(ctx, uid, ops)
	if err == nil && res.Applied > 0 {
		s.sync.NotifyApplied(res, device)
		s.afterProjectOps(ctx, uid, ops)
	}
	return res, err
}

// refusals answers the refusal reasons a REST write explains itself, by
// RejectedError.Reason; otherRefusal answers every reason not listed.
type refusals map[string]func(w http.ResponseWriter, rej *opsync.RejectedError)

// otherRefusal is the refusals key of every reason without its own entry.
const otherRefusal = "*"

// refuse is a refusal answered with a fixed error.
func refuse(status int, code, message string) func(http.ResponseWriter, *opsync.RejectedError) {
	return func(w http.ResponseWriter, _ *opsync.RejectedError) { writeError(w, status, code, message) }
}

// applyREST is applyAs from the server device for a REST request. It answers
// the error itself and then reports false: a write limit as writeLimited does,
// an invalid op 400 invalid_input, a series moved onto one of its records 409
// series_date_taken, a refusal listed in reasons as listed, any
// other refusal as reasons[otherRefusal] or else 403 forbidden with the
// sentence forbidden, anything else 500.
func (s *Server) applyREST(w http.ResponseWriter, ctx context.Context, uid string, ops []opsync.Op, forbidden string, reasons refusals) (opsync.ApplyResult, bool) {
	// REST writes come from no browser device, so every connected device is woken.
	res, err := s.applyAs(ctx, uid, serverDevice, ops)
	if err == nil {
		return res, true
	}
	var rej *opsync.RejectedError
	isRej := errors.As(err, &rej)
	switch {
	case writeLimited(w, err):
	case bodyChanged(w, err):
	case errors.Is(err, opsync.ErrInvalidOp):
		writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
	// A token limited to workspaces (token-workspaces D3): outside reads as missing.
	case isRej && rej.Reason == opsync.ReasonOutOfReach:
		writeError(w, http.StatusNotFound, "not_found", "not found")
	case isRej && rej.Reason == opsync.ReasonReachLimit:
		writeError(w, http.StatusForbidden, "token_restricted", "this token is limited to other workspaces")
	// A series moved onto a date with one of its records (server-series-move).
	case isRej && rej.Reason == opsync.ReasonSeriesDateTaken:
		writeError(w, http.StatusConflict, "series_date_taken", opsync.SeriesDateMessage(rej))
	// A v2 ciphertext's stamp is the op's timestamp (e2ee-rollback D3): one that
	// would not win is sealed again by the writer with a later stamp.
	case isRej && rej.Reason == opsync.ReasonStaleCiphertext:
		cur, _ := strconv.ParseInt(rej.Detail, 10, 64)
		writeErrorWith(w, http.StatusConflict, "stale_ciphertext", "the encrypted value is stamped before the field's current value; seal it again with a later stamp", map[string]any{"currentTs": cur})
	// A v1 ciphertext from an account that encrypts, from the writer release
	// (e2ee-rollback D5): the writer is older than the release.
	case isRej && rej.Reason == opsync.ReasonCiphertextOutdated:
		writeError(w, http.StatusConflict, "ciphertext_outdated", "this encrypted value uses an older format; update the app, ot or the plugin")
	// A replacement of a note whose document is ahead of its text (note-followups D2).
	case isRej && rej.Reason == opsync.ReasonNoteAhead:
		writeError(w, http.StatusConflict, "note_ahead", opsync.NoteAheadMessage)
	case isRej && rej.Reason == opsync.ReasonClockSkew:
		writeErrorWith(w, http.StatusBadRequest, "clock_skew", "the encrypted value is stamped too far ahead of the server's clock", map[string]any{"serverTime": s.now().UnixMilli()})
	case isRej && reasons[rej.Reason] != nil:
		reasons[rej.Reason](w, rej)
	case isRej && reasons[otherRefusal] != nil:
		reasons[otherRefusal](w, rej)
	case isRej:
		writeError(w, http.StatusForbidden, "forbidden", forbidden)
	default:
		s.internal(w, err)
	}
	return res, false
}
