package calsync

import (
	"context"
	"hash/fnv"
	"regexp"
	"sort"
)

// A synced calendar's colour (GitHub issue #2180): the person's choice when
// there is one, else the provider's, else a palette colour picked from the
// calendar's address, so calendars a provider sends no colour for (Google over
// CalDAV) are told apart instead of all grey.

// Palette is the app's hue palette (web/src/ui/tokens/palette.ts HUES) without slate.
var Palette = []string{"#ef4444", "#f97316", "#eab308", "#84cc16", "#22c55e", "#14b8a6", "#06b6d4", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899"}

var hexColor = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

// ValidColor reports whether c is a colour a person may choose: #rrggbb.
func ValidColor(c string) bool { return hexColor.MatchString(c) }

// FallbackColor is the palette colour of a calendar the provider gives none.
func FallbackColor(calendarURL string) string {
	h := fnv.New32a()
	_, _ = h.Write([]byte(calendarURL))
	return Palette[int(h.Sum32()%uint32(len(Palette)))]
}

// ShownColor is the colour a calendar is drawn in.
func ShownColor(chosen, provider, calendarURL string) string {
	switch {
	case chosen != "":
		return chosen
	case provider != "":
		return provider
	}
	return FallbackColor(calendarURL)
}

// CalendarColors returns the colours chosen for the connection's calendars, by URL.
func (s *Store) CalendarColors(ctx context.Context, connID string) (map[string]string, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT calendar_url, color FROM calsync_calendar_colors WHERE connection_id = ?`, connID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var u, c string
		if err := rows.Scan(&u, &c); err != nil {
			return nil, err
		}
		out[u] = c
	}
	return out, rows.Err()
}

// SetCalendarColors applies chosen colours by calendar URL; "" forgets a choice
// (back to the provider's colour). Calendars not in colors keep theirs.
func (s *Store) SetCalendarColors(ctx context.Context, connID string, colors map[string]string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	urls := make([]string, 0, len(colors))
	for u := range colors {
		urls = append(urls, u)
	}
	sort.Strings(urls)
	for _, u := range urls {
		if colors[u] == "" {
			if _, err := tx.ExecContext(ctx, `DELETE FROM calsync_calendar_colors WHERE connection_id = ? AND calendar_url = ?`, connID, u); err != nil {
				return err
			}
			continue
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO calsync_calendar_colors(connection_id, calendar_url, color) VALUES(?,?,?)
			ON CONFLICT(connection_id, calendar_url) DO UPDATE SET color = excluded.color`, connID, u, colors[u]); err != nil {
			return err
		}
	}
	return tx.Commit()
}
