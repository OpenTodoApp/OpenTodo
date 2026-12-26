package sync

import (
	"context"
	"errors"
)

// Reads for undoing one assistant write (OpenSpec change mcp-undo-write).
// Both read the op log only; nothing here writes. The undo itself is ordinary
// new ops through ApplyStrict.

// MaxWriteOps bounds how many ops one write call may span for WriteOps (an
// assistant call writes at most PerCall items, each a few dozen fields).
const MaxWriteOps = 20000

// ErrWriteOpsRange: a seq window larger than MaxWriteOps.
var ErrWriteOpsRange = errors.New("write window too large")

// WriteOps returns the ops one write call stored: written by userID with
// device at timestamp ts, among the n ops ending at seq (a write's ops are
// stored in one transaction, so their seqs are contiguous and end at the
// ApplyResult.Seq it answered). Only ops in scopes the user can still read are
// returned, in seq order.
func (s *Service) WriteOps(ctx context.Context, userID, device string, ts, seq int64, n int) ([]Op, error) {
	if n <= 0 || n > MaxWriteOps || seq <= 0 {
		return nil, ErrWriteOpsRange
	}
	acc, err := loadAccess(ctx, s.db, userID)
	if err != nil {
		return nil, err
	}
	scopes := acc.scopes()
	return s.readOps(ctx, `SELECT DISTINCT o.seq,o.op_id,o.entity,o.entity_id,o.field,o.value,o.ts,o.device,o.user_id
		FROM ops o JOIN op_scopes s ON s.seq = o.seq
		WHERE o.user_id = ? AND o.seq <= ? AND o.seq > ? AND o.device = ? AND o.ts = ?
		AND s.scope_id IN (`+placeholders(len(scopes))+`) ORDER BY o.seq`,
		append([]any{userID, seq, seq - int64(n), device, ts}, anys(scopes)...)...)
}

// FieldOps returns every op on one field of one entity in scopes the user can
// read, in seq order: what last-writer-wins chose between.
func (s *Service) FieldOps(ctx context.Context, userID, entity, id, field string) ([]Op, error) {
	acc, err := loadAccess(ctx, s.db, userID)
	if err != nil {
		return nil, err
	}
	scopes := acc.scopes()
	return s.readOps(ctx, `SELECT DISTINCT o.seq,o.op_id,o.entity,o.entity_id,o.field,o.value,o.ts,o.device,o.user_id
		FROM ops o JOIN op_scopes s ON s.seq = o.seq
		WHERE o.entity_id = ? AND o.entity = ? AND o.field = ?
		AND s.scope_id IN (`+placeholders(len(scopes))+`) ORDER BY o.seq`,
		append([]any{id, entity, field}, anys(scopes)...)...)
}
