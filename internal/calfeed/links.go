package calfeed

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
)

// Links of events to the tasks that follow them (OpenSpec change
// event-linked-tasks, design D1).

// LinkID names an event to a task: the subscription, the UID and, for an
// occurrence of a repeating series, its instance (its RECURRENCE-ID). A single
// event's instance is its own start, so it is left out: the link stays the
// same when the event moves.
func LinkID(subscriptionID, uid, instance string, repeats bool) string {
	series := ""
	if repeats {
		series = instance
	}
	sum := sha256.Sum256([]byte("link\x00" + subscriptionID + "\x00" + uid + "\x00" + series))
	return hex.EncodeToString(sum[:12])
}

// writeSeries replaces a subscription's repeating UIDs with those of occ.
func writeSeries(ctx context.Context, tx *sql.Tx, subID string, occ []Occurrence) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM calendar_event_series WHERE subscription_id = ?`, subID); err != nil {
		return err
	}
	seen := map[string]bool{}
	for _, o := range occ {
		if !o.Repeats || seen[o.UID] {
			continue
		}
		seen[o.UID] = true
		if _, err := tx.ExecContext(ctx, `INSERT OR IGNORE INTO calendar_event_series(subscription_id, uid) VALUES(?, ?)`, subID, o.UID); err != nil {
			return err
		}
	}
	return nil
}

// LinkedStart is the start of the one stored occurrence a link names.
type LinkedStart struct {
	Start  When
	AllDay bool
	// Summary is the event's title, for logs only.
	Summary string
}

// LinkStarts reads a subscription's stored occurrences by link. A link that
// names more than one occurrence (a repeating series read before its UIDs
// were known as repeating) is left out: nothing follows an ambiguous event.
func (s *Store) LinkStarts(ctx context.Context, subscriptionID string) (map[string]LinkedStart, error) {
	rows, err := s.db.QueryContext(ctx, eventSelect+` WHERE e.subscription_id = ?`, subscriptionID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]LinkedStart{}
	twice := map[string]bool{}
	for rows.Next() {
		r, err := scanEvent(rows)
		if err != nil {
			return nil, err
		}
		if _, dup := out[r.Link]; dup {
			twice[r.Link] = true
		}
		out[r.Link] = LinkedStart{Start: r.Start, AllDay: r.AllDay, Summary: r.Summary}
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for l := range twice {
		delete(out, l)
	}
	return out, nil
}
