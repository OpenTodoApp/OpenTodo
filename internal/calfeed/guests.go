package calfeed

import (
	"context"
	"database/sql"
	"encoding/json"
	"slices"
	"strings"
	"unicode"

	"github.com/OpenTodoApp/opentodo/internal/caldav"
	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// Guests of cached events (OpenSpec change people-in-meetings, design D1, D2):
// other people's names and addresses, so they are kept only while the person
// whose calendar it is has People on.

// Bounds of one event's guests.
const (
	MaxGuests     = 50
	maxGuestName  = 200
	maxGuestEmail = 254
)

// Guest is somebody in an event, as the calendar names them.
type Guest struct {
	Name  string `json:"name"`
	Email string `json:"email"`
}

// NewGuest cleans a name and an address; ok is false when neither is left.
func NewGuest(name, email string) (g Guest, ok bool) {
	g = Guest{Name: guestText(name, maxGuestName), Email: Address(guestText(email, maxGuestEmail+len("mailto:")))}
	if !strings.Contains(g.Email, "@") || len(g.Email) > maxGuestEmail {
		g.Email = ""
	}
	if strings.EqualFold(g.Name, g.Email) {
		g.Name = ""
	}
	return g, g.Name != "" || g.Email != ""
}

func guestText(s string, limit int) string {
	s = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || r == '\u2028' || r == '\u2029' || r == unicode.ReplacementChar {
			return -1
		}
		return r
	}, s)
	return strings.TrimSpace(textutil.TruncateRunes(strings.TrimSpace(s), limit, ""))
}

// GuestList is an event's guests with its organiser, who is in it too: nobody
// twice, at most MaxGuests, and nobody for an event without attendees.
func GuestList(attendees []Guest, organizer *Guest) []Guest {
	if len(attendees) == 0 {
		return nil
	}
	if organizer != nil {
		attendees = append([]Guest{*organizer}, attendees...)
	}
	seen := map[Guest]bool{}
	out := make([]Guest, 0, min(len(attendees), MaxGuests))
	for _, g := range attendees {
		id := g
		if g.Email != "" {
			id.Name = ""
		}
		if len(out) < MaxGuests && !seen[id] {
			seen[id] = true
			out = append(out, g)
		}
	}
	return out
}

// guestOf reads an ATTENDEE or ORGANIZER property; a room or a resource is nobody.
func guestOf(p caldav.Prop) (Guest, bool) {
	switch strings.ToUpper(p.Param("CUTYPE")) {
	case "ROOM", "RESOURCE":
		return Guest{}, false
	}
	return NewGuest(p.Param("CN"), p.Value)
}

func guestBytes(list []Guest) int {
	n := 0
	for _, g := range list {
		n += 48 + len(g.Name) + len(g.Email)
	}
	return n
}

// keepsGuests reports whether the owner of a subscription has People on
// (user_prefs.people, as the sync service materialises it).
const keepsGuests = `EXISTS(SELECT 1 FROM scope_fields p WHERE p.scope_id = 'user:' || cs.user_id
	AND p.entity = 'user_prefs' AND p.entity_id = 'me' AND p.field = 'people' AND p.value = '"on"')`

// guestsDue reports whether a calendar must be read in full for its guests:
// People is on and it was last read without them. With People off it forgets
// the ones it kept.
func (s *Store) guestsDue(ctx context.Context, id string) (bool, error) {
	var on, kept bool
	err := s.db.QueryRowContext(ctx, `SELECT `+keepsGuests+`, EXISTS(SELECT 1 FROM calendar_guests_kept k WHERE k.subscription_id = cs.id)
		FROM calendar_subscriptions cs WHERE cs.id = ?`, id).Scan(&on, &kept)
	if err != nil || on {
		return on && !kept, err
	}
	if !kept {
		return false, nil
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	if err := dropGuests(ctx, tx, id); err != nil {
		return false, err
	}
	return false, tx.Commit()
}

func dropGuests(ctx context.Context, tx *sql.Tx, id string) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM calendar_event_guests WHERE subscription_id = ?`, id); err != nil {
		return err
	}
	_, err := tx.ExecContext(ctx, `DELETE FROM calendar_guests_kept WHERE subscription_id = ?`, id)
	return err
}

// writeGuests replaces a subscription's guests with those of occ, or with
// nobody's while its owner has People off.
func writeGuests(ctx context.Context, tx *sql.Tx, id string, occ []Occurrence) error {
	if err := dropGuests(ctx, tx, id); err != nil {
		return err
	}
	res, err := tx.ExecContext(ctx, `INSERT INTO calendar_guests_kept(subscription_id) SELECT cs.id FROM calendar_subscriptions cs WHERE cs.id = ? AND `+keepsGuests, id)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil || n == 0 {
		return err
	}
	series := map[string][]Guest{}
	put := func(uid, instance string, list []Guest) error {
		if list == nil {
			list = []Guest{}
		}
		text, err := json.Marshal(list)
		if err != nil {
			return err
		}
		_, err = tx.ExecContext(ctx, `INSERT OR REPLACE INTO calendar_event_guests(subscription_id, uid, instance, guests) VALUES(?,?,?,?)`, id, uid, instance, string(text))
		return err
	}
	for _, o := range occ {
		instance := ""
		if first, known := series[o.UID]; !known {
			series[o.UID] = o.GuestList
			if len(o.GuestList) == 0 {
				continue
			}
		} else if slices.Equal(first, o.GuestList) {
			continue
		} else {
			instance = o.Instance
		}
		if err := put(o.UID, instance, o.GuestList); err != nil {
			return err
		}
	}
	return nil
}

// AddGuests sets the guests on the events of the reader's own calendars while
// they have People on. A calendar somebody shared with them never says who is
// in it, nor does a reader limited to workspaces learn it (D2).
func (s *Store) AddGuests(ctx context.Context, r Reader, events []EventRow) error {
	if r.Limited() || len(events) == 0 {
		return nil
	}
	rows, err := s.db.QueryContext(ctx, `SELECT g.subscription_id, g.uid, g.instance, g.guests FROM calendar_event_guests g
		JOIN calendar_subscriptions cs ON cs.id = g.subscription_id WHERE cs.user_id = ? AND `+keepsGuests, r.UserID)
	if err != nil {
		return err
	}
	defer rows.Close()
	type at struct{ sub, uid, instance string }
	asked := map[at]bool{}
	for _, e := range events {
		asked[at{e.SubscriptionID, e.UID, ""}] = true
	}
	lists := map[at][]Guest{}
	for rows.Next() {
		var k at
		var text string
		if err := rows.Scan(&k.sub, &k.uid, &k.instance, &text); err != nil {
			return err
		}
		if !asked[at{k.sub, k.uid, ""}] {
			continue
		}
		var list []Guest
		if json.Unmarshal([]byte(text), &list) == nil {
			lists[k] = list
		}
	}
	if err := rows.Err(); err != nil {
		return err
	}
	for i := range events {
		e := &events[i]
		list, own := lists[at{e.SubscriptionID, e.UID, e.instance}]
		if !own {
			list = lists[at{e.SubscriptionID, e.UID, ""}]
		}
		e.Guests = list
	}
	return nil
}
