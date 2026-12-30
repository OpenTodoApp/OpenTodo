package sync

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
)

// The stamp rule of the v2 ciphertext envelope (OpenSpec change e2ee-rollback,
// design D2 and D3): an op whose value is a v2 envelope of a content field has
// the envelope's stamp as its timestamp. Devices refuse a v2 value whose stamp
// differs from its op's timestamp (an older value served again), so the server
// never stores one: a device's op with another timestamp is refused as invalid,
// a server-side write (ApplyStrict, imports) takes the stamp as its timestamp
// and is refused when that would not win (ReasonStaleCiphertext), and a v2 op
// is never moved to another timestamp (no clamping of a clock far ahead). The
// server reads the clear stamp only; it never has the key.

// ReasonStaleCiphertext refuses a server-side write of a v2 envelope whose
// stamp would not win over the field's current op: the writer seals the value
// again with a later stamp (409 stale_ciphertext with currentTs).
const ReasonStaleCiphertext = "stale_ciphertext"

// ReasonCiphertextOutdated refuses a v1 envelope of a content field from an
// account that encrypts, from the writer release (e2ee.WriterRelease, design
// D5): every current writer seals v2, so a v1 write comes from an app, ot or
// plugin that needs updating (409 ciphertext_outdated). An import writes a v1
// value only where the field has none yet: one that overwrites a value would
// put an older version back.
const ReasonCiphertextOutdated = "ciphertext_outdated"

// isV1Op reports whether op carries a v1 envelope of a content field, however
// its JSON string is written.
func isV1Op(op Op) bool {
	if len(op.Value) == 0 || op.Value[0] != '"' || !e2ee.IsContentField(op.Entity, op.Field) {
		return false
	}
	var s string
	return json.Unmarshal(op.Value, &s) == nil && strings.HasPrefix(s, e2ee.PrefixV1) && e2ee.IsEnvelope(s)
}

// outdatedV1 reports whether the batch refuses op as an outdated v1 envelope.
func (b *applyBatch) outdatedV1(op Op, scope string) (bool, error) {
	if !b.encrypted || !isV1Op(op) {
		return false, nil
	}
	if !b.importing {
		return true, nil
	}
	var one int
	// A cleared field counts as a value too: old text written over it would
	// bring back what was deleted.
	err := b.tx.QueryRowContext(b.ctx, `SELECT 1 FROM scope_fields WHERE scope_id = ? AND entity = ? AND entity_id = ? AND field = ?`,
		scope, op.Entity, op.EntityID, op.Field).Scan(&one)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	return err == nil, err
}

// v2Stamp returns the stamp of op's value when it is a v2 envelope of a content
// field. v2 is true for an envelope-shaped value (e2ee.IsEnvelope) labelled v2,
// whether its stamp is valid or not; text that only starts with "enc:v2:", such
// as a title someone typed, is plain text and not v2.
func v2Stamp(op Op) (stamp int64, v2, ok bool) {
	// A JSON string that escapes a character is read in full, so that an escaped
	// "enc:v2:" is not taken for text.
	escaped := len(op.Value) > 0 && op.Value[0] == '"' && bytes.IndexByte(op.Value, '\\') >= 0
	if (!escaped && !bytes.HasPrefix(op.Value, []byte(`"`+e2ee.PrefixV2))) || !e2ee.IsContentField(op.Entity, op.Field) {
		return 0, false, false
	}
	var s string
	if json.Unmarshal(op.Value, &s) != nil || !strings.HasPrefix(s, e2ee.PrefixV2) || !e2ee.IsEnvelope(s) {
		return 0, false, false
	}
	stamp, ok = e2ee.Stamp(s)
	return stamp, true, ok
}

// IsEnvelopeOp reports whether op carries ciphertext of a content field, of
// any version, malformed included. Server-side writers that put back an earlier value
// (routine undo) leave these out: a v2 value is sealed for its own time, and
// from the writer release devices refuse a v1 value over one they hold as v2.
func IsEnvelopeOp(op Op) bool {
	if !e2ee.IsContentField(op.Entity, op.Field) {
		return false
	}
	// Unmarshalled, not compared as bytes: a stored value may be escaped.
	var s string
	return json.Unmarshal(op.Value, &s) == nil && e2ee.IsCiphertext(s)
}

// StampOf returns the stamp of op's value when it is a well-formed v2 envelope
// of a content field.
func StampOf(op Op) (int64, bool) {
	stamp, v2, ok := v2Stamp(op)
	return stamp, v2 && ok
}

// IsV2Op reports whether op carries a v2 envelope of a content field.
func IsV2Op(op Op) bool {
	_, v2, _ := v2Stamp(op)
	return v2
}

// checkStamp refuses a v2 value that is malformed or whose stamp is not the
// op's timestamp.
func checkStamp(op Op) error {
	stamp, v2, ok := v2Stamp(op)
	switch {
	case !v2:
		return nil
	case !ok:
		return fmt.Errorf("%w: %s.%s is not a well-formed enc:v2: envelope", ErrInvalidOp, op.Entity, op.Field)
	case stamp != op.TS:
		return fmt.Errorf("%w: stamp_mismatch: %s.%s was sealed for timestamp %d, not %d", ErrInvalidOp, op.Entity, op.Field, stamp, op.TS)
	}
	return nil
}

type stampKey struct{}

// WithStampTimestamps makes Apply give every v2 op the stamp of its envelope as
// its timestamp, as ApplyStrict always does: for server-side writers that pass
// on values clients sealed (imports).
func WithStampTimestamps(ctx context.Context) context.Context {
	return context.WithValue(ctx, stampKey{}, true)
}

// stampTimestamps returns ops with each well-formed v2 op's timestamp set to
// its stamp (a copy when anything changes).
func stampTimestamps(ops []Op) []Op {
	var out []Op
	for i, op := range ops {
		stamp, _, ok := v2Stamp(op)
		if !ok || stamp == op.TS {
			continue
		}
		if out == nil {
			out = append([]Op(nil), ops...)
		}
		out[i].TS = stamp
	}
	if out == nil {
		return ops
	}
	return out
}
