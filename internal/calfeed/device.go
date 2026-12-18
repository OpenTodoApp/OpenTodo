package calfeed

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"time"
)

// Upload limits of a device calendar (device-calendars D2). The device sends 30
// days back and 90 ahead; the server takes up to MaxUploadDays.
const (
	MaxUploadDays  = 130
	MaxUploadBytes = 2 << 20
	maxIDLen       = 1024
	maxTextLen     = 1000
	maxHashLen     = 128
)

var (
	// ErrNotDevice: the subscription is not a device subscription, or is disabled.
	ErrNotDevice = errors.New("not a device subscription")
	// ErrWrongDevice: another device uploads this subscription.
	ErrWrongDevice = errors.New("another device uploads this calendar")
)

// UploadError names the field of an upload that is invalid.
type UploadError struct{ Field, Message string }

func (e *UploadError) Error() string { return e.Field + ": " + e.Message }

// Upload is one device calendar's occurrences for a window (D2). The device
// has expanded recurrences already. Truncated says it kept only the earliest
// MaxOccurrences.
type Upload struct {
	From        string             `json:"from"`
	To          string             `json:"to"`
	Hash        string             `json:"hash"`
	Truncated   bool               `json:"truncated,omitempty"`
	Occurrences []UploadOccurrence `json:"occurrences"`
}

// UploadOccurrence is one occurrence as a device sends it, its ends shaped
// like the events route serves them.
type UploadOccurrence struct {
	UID      string `json:"uid"`
	Instance string `json:"instance"`
	Summary  string `json:"summary,omitempty"`
	Location string `json:"location,omitempty"`
	Start    When   `json:"start"`
	End      When   `json:"end"`
	AllDay   bool   `json:"allDay,omitempty"`
	Free     bool   `json:"free,omitempty"`
}

var clockRe = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)

// point reads one end of an uploaded occurrence.
func (w When) point(allDay bool, field string) (Point, error) {
	d, err := time.Parse("2006-01-02", w.Date)
	if err != nil {
		return Point{}, &UploadError{field, "date must be YYYY-MM-DD"}
	}
	if allDay {
		if w.Time != nil || w.TZ != nil {
			return Point{}, &UploadError{field, "an all-day end has a date only"}
		}
		return Point{T: d, AllDay: true}, nil
	}
	if w.Time == nil || !clockRe.MatchString(*w.Time) {
		return Point{}, &UploadError{field, "time must be HH:MM"}
	}
	t, _ := time.Parse("2006-01-02 15:04", w.Date+" "+*w.Time)
	if w.TZ == nil {
		return Point{T: t}, nil // floating: a wall time read as UTC
	}
	loc, ok := Resolve(*w.TZ)
	if !ok {
		return Point{}, &UploadError{field, "unknown time zone"}
	}
	zt := time.Date(t.Year(), t.Month(), t.Day(), t.Hour(), t.Minute(), 0, 0, loc)
	return Point{T: zt, Zone: loc.String(), Wall: t}, nil
}

// Validate checks an upload against the limits and the subscription's busy
// only setting, and returns its occurrences ready to store.
func (u *Upload) Validate(busyOnly bool) ([]Occurrence, error) {
	from, err := time.Parse("2006-01-02", u.From)
	if err != nil {
		return nil, &UploadError{"from", "must be YYYY-MM-DD"}
	}
	to, err := time.Parse("2006-01-02", u.To)
	if err != nil || to.Before(from) {
		return nil, &UploadError{"to", "must be a date on or after from"}
	}
	if to.Sub(from) > MaxUploadDays*24*time.Hour {
		return nil, &UploadError{"to", fmt.Sprintf("the window is at most %d days", MaxUploadDays)}
	}
	if u.Hash == "" || len(u.Hash) > maxHashLen {
		return nil, &UploadError{"hash", "is required"}
	}
	if len(u.Occurrences) > MaxOccurrences {
		return nil, &UploadError{"occurrences", fmt.Sprintf("at most %d", MaxOccurrences)}
	}
	// Overlap is checked by date with a day of slack, so a zoned event near
	// midnight in any zone is kept.
	lo, hi := from.AddDate(0, 0, -1), to.AddDate(0, 0, 2)
	out := make([]Occurrence, 0, len(u.Occurrences))
	seen := make(map[[2]string]bool, len(u.Occurrences))
	for _, o := range u.Occurrences {
		switch {
		case o.UID == "" || len(o.UID) > maxIDLen:
			return nil, &UploadError{"uid", "is required, at most 1024 characters"}
		case o.Instance == "" || len(o.Instance) > maxIDLen:
			return nil, &UploadError{"instance", "is required, at most 1024 characters"}
		case busyOnly && o.Summary != "":
			return nil, &UploadError{"summary", "a busy-only calendar sends no titles"}
		case busyOnly && o.Location != "":
			return nil, &UploadError{"location", "a busy-only calendar sends no locations"}
		case len(o.Summary) > maxTextLen || len(o.Location) > maxTextLen:
			return nil, &UploadError{"summary", "at most 1000 characters"}
		}
		key := [2]string{o.UID, o.Instance}
		if seen[key] {
			return nil, &UploadError{"occurrences", "an occurrence is listed twice"}
		}
		seen[key] = true
		start, err := o.Start.point(o.AllDay, "start")
		if err != nil {
			return nil, err
		}
		end, err := o.End.point(o.AllDay, "end")
		if err != nil {
			return nil, err
		}
		if end.T.Before(start.T) {
			return nil, &UploadError{"end", "is before start"}
		}
		if end.T.Before(lo) || start.T.After(hi) {
			return nil, &UploadError{"occurrences", "an occurrence is outside the window"}
		}
		out = append(out, Occurrence{UID: o.UID, Instance: o.Instance, Summary: o.Summary, Location: o.Location,
			Start: start, End: end, AllDay: o.AllDay, Free: o.Free})
	}
	return out, nil
}

// ReplaceWindow stores a device's upload as the subscription's occurrences, in
// one transaction (D2). The uploaded window is the whole of a device
// calendar: occurrences outside it are removed, as a fetch replaces a feed's.
// An upload whose hash the subscription holds writes nothing and reports
// changed false (D3). Only the device named by the subscription may upload.
func (s *Store) ReplaceWindow(ctx context.Context, userID, id, deviceID string, u *Upload) (changed bool, err error) {
	sub, err := s.Own(ctx, Reader{UserID: userID}, id)
	if err != nil {
		return false, err
	}
	if sub.Source != SourceDevice || !sub.Enabled {
		return false, ErrNotDevice
	}
	if sub.DeviceID != deviceID {
		return false, ErrWrongDevice
	}
	occ, err := u.Validate(sub.BusyOnly)
	if err != nil {
		return false, err
	}
	if u.Hash == sub.UploadHash {
		return false, nil
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `DELETE FROM calendar_events WHERE subscription_id = ?`, id); err != nil {
		return false, err
	}
	if err := insertOccurrences(ctx, tx, id, occ); err != nil {
		return false, err
	}
	var warns []string
	if u.Truncated {
		warns = append(warns, fmt.Sprintf("this calendar has more than %d events in the shown period; the later ones are left out", MaxOccurrences))
	}
	wj, _ := json.Marshal(nonNil(warns))
	now := s.now().UnixMilli()
	if _, err := tx.ExecContext(ctx, `UPDATE calendar_subscriptions SET last_fetch_at = ?, last_success_at = ?, last_error = '', stopped_reason = NULL,
		warnings = ?, event_count = ?, updated_at = ? WHERE id = ?`, now, now, string(wj), len(occ), now, id); err != nil {
		return false, err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE calendar_device_sources SET upload_hash = ? WHERE subscription_id = ?`, u.Hash, id); err != nil {
		return false, err
	}
	return true, tx.Commit()
}

// insertOccurrences writes occurrences of one subscription.
func insertOccurrences(ctx context.Context, tx *sql.Tx, id string, occ []Occurrence) error {
	stmt, err := tx.PrepareContext(ctx, `INSERT OR REPLACE INTO calendar_events(subscription_id,uid,instance,summary,location,start_date,start_time,start_tz,end_date,end_time,end_tz,all_day,free,start_ms,end_ms)
		VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
	if err != nil {
		return err
	}
	defer stmt.Close()
	for _, o := range occ {
		sd, st, sz := pointParts(o.Start)
		ed, et, ez := pointParts(o.End)
		if _, err := stmt.ExecContext(ctx, id, o.UID, o.Instance, o.Summary, o.Location, sd, st, sz, ed, et, ez, o.AllDay, o.Free, pointMs(o.Start), pointMs(o.End)); err != nil {
			return err
		}
	}
	return nil
}
