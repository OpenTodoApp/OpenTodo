package calfeed

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/caldav"
)

const guestsICS = "BEGIN:VCALENDAR\r\n" +
	"BEGIN:VEVENT\r\nUID:w\r\nDTSTART:20261019T100000Z\r\nDTEND:20261019T110000Z\r\nRRULE:FREQ=WEEKLY;COUNT=3\r\nSUMMARY:Weekly\r\n" +
	"ORGANIZER;CN=Ines:mailto:Ines@Example.org\r\nATTENDEE;CN=\"Bianchi, Marco\":MAILTO:marco@example.org\r\n" +
	"ATTENDEE;CUTYPE=ROOM;CN=Room 4:mailto:room4@example.org\r\nATTENDEE;CN=ines@example.org:mailto:ines@example.org\r\nEND:VEVENT\r\n" +
	"BEGIN:VEVENT\r\nUID:w\r\nRECURRENCE-ID:20261026T100000Z\r\nDTSTART:20261026T120000Z\r\nDTEND:20261026T130000Z\r\nSUMMARY:Weekly, alone\r\nORGANIZER:mailto:ines@example.org\r\nEND:VEVENT\r\n" +
	"END:VCALENDAR\r\n"

func (s *Store) setPeople(t *testing.T, user, value string) {
	t.Helper()
	if _, err := s.db.Exec(`DELETE FROM scope_fields WHERE scope_id = ? AND field = 'people'`, "user:"+user); err != nil {
		t.Fatal(err)
	}
	if _, err := s.db.Exec(`INSERT INTO scope_fields(scope_id, entity, entity_id, field, value, ts, device) VALUES(?, 'user_prefs', 'me', 'people', ?, 1, 'd')`, "user:"+user, value); err != nil {
		t.Fatal(err)
	}
}

// people-in-meetings D1, D2: guests are kept only for someone with People on,
// read in full once for it, and forgotten when it is turned off.
func TestGuestsFollowPeople(t *testing.T) {
	s, c := newStore(t)
	ctx := context.Background()
	conditional, full := 0, 0
	srv := serve(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("ETag", `"1"`)
		if r.Header.Get("If-None-Match") != "" {
			conditional++
			w.WriteHeader(http.StatusNotModified)
			return
		}
		full++
		fmt.Fprint(w, guestsICS)
	})
	w := &Worker{Store: s, Fetcher: localFetcher()}
	w.Fetcher.now = c.now
	created, err := s.Create(ctx, "u1", srv.URL, "", "", "")
	if err != nil {
		t.Fatal(err)
	}
	refresh := func(wantConditional, wantFull int) {
		t.Helper()
		sub, err := s.byID(ctx, created.ID)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := w.Refresh(ctx, sub); err != nil {
			t.Fatal(err)
		}
		if conditional != wantConditional || full != wantFull {
			t.Fatalf("asked %d conditional, %d full; want %d, %d", conditional, full, wantConditional, wantFull)
		}
	}
	stored := func() (n int) {
		if err := s.db.QueryRow(`SELECT COUNT(*) FROM calendar_event_guests`).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	guests := func(r Reader) string {
		t.Helper()
		rows, err := s.Events(ctx, Reader{UserID: "u1"}, "2026-10-01", "2026-11-30")
		if err != nil || len(rows) != 3 {
			t.Fatalf("events = %d %v", len(rows), err)
		}
		if err := s.AddGuests(ctx, r, rows); err != nil {
			t.Fatal(err)
		}
		out := []string{}
		for _, e := range rows {
			out = append(out, fmt.Sprint(e.Guests))
		}
		return strings.Join(out, " ")
	}
	me := Reader{UserID: "u1"}
	refresh(0, 1)
	if stored() != 0 || guests(me) != "[] [] []" {
		t.Fatalf("People off keeps %d: %s", stored(), guests(me))
	}
	refresh(1, 1)
	s.setPeople(t, "u1", `"on"`)
	refresh(1, 2)
	both := "[{Ines ines@example.org} {Bianchi, Marco marco@example.org}]"
	if got, want := guests(me), both+" [] "+both; got != want || stored() != 2 {
		t.Fatalf("guests = %s (%d rows), want %s", got, stored(), want)
	}
	refresh(2, 2) // once is enough
	if got := guests(Reader{UserID: "u2"}); got != "[] [] []" {
		t.Fatalf("somebody else's reader = %s", got)
	}
	if got := guests(Reader{UserID: "u1", Workspaces: []string{"w"}}); got != "[] [] []" {
		t.Fatalf("limited reader = %s", got)
	}
	s.setPeople(t, "u1", `"off"`)
	if got := guests(me); got != "[] [] []" {
		t.Fatalf("switched off = %s", got)
	}
	refresh(3, 2)
	if stored() != 0 {
		t.Fatalf("%d lists kept after People was turned off", stored())
	}
	s.setPeople(t, "u1", `"on"`)
	refresh(3, 3)
	if err := s.Delete(ctx, me, created.ID); err != nil || stored() != 0 {
		t.Fatalf("a deleted calendar keeps %d: %v", stored(), err)
	}
}

// A connected calendar is read again once for its guests.
func TestManagedGuestsDue(t *testing.T) {
	s, _ := newStore(t)
	ctx := context.Background()
	if _, err := s.db.Exec(`INSERT INTO calsync_connections(id,user_id,provider,name,server_url,username,principal_url,home_url,calendars,enabled,next_sync_at,created_at,updated_at)
		VALUES('c','u1','caldav','C','https://x/','me','','','[]',1,0,1,1)`); err != nil {
		t.Fatal(err)
	}
	ensure := func() ManagedCalendar {
		m, err := s.EnsureManaged(ctx, "u1", "c", "https://x/cal/", "Cal", "")
		if err != nil {
			t.Fatal(err)
		}
		return m
	}
	m := ensure()
	store := func() {
		if err := s.StoreManaged(ctx, m.SubscriptionID, "st:1", nil, nil); err != nil {
			t.Fatal(err)
		}
	}
	store()
	if v := ensure().Version; v != "st:1" {
		t.Fatalf("People off: version %q", v)
	}
	s.setPeople(t, "u1", `"on"`)
	if v := ensure().Version; v != "" {
		t.Fatalf("People on: version %q", v)
	}
	store()
	if v := ensure().Version; v != "st:1" {
		t.Fatalf("read with guests: version %q", v)
	}
}

func TestGuestBounds(t *testing.T) {
	g, ok := NewGuest(strings.Repeat("é", 300)+"\r\nATTENDEE", "mailto:"+strings.Repeat("a", 300)+"@example.org")
	if !ok || g.Name != strings.Repeat("é", 200) || g.Email != "" {
		t.Fatalf("guest = %+v %v", g, ok)
	}
	if g, _ := NewGuest("Ma\u2028r\x00co\n", "tel:123"); g != (Guest{Name: "Marco"}) {
		t.Fatalf("guest = %+v", g)
	}
	if _, ok := NewGuest(" ", "urn:uuid:1"); ok {
		t.Fatal("nobody is a guest")
	}
	var b strings.Builder
	b.WriteString("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTART:20261019T100000Z\r\nORGANIZER:mailto:boss@example.org\r\n")
	for i := range 80 {
		fmt.Fprintf(&b, "ATTENDEE:mailto:%d@example.org\r\n", i)
	}
	b.WriteString("END:VEVENT\r\nEND:VCALENDAR\r\n")
	cal, err := ParseCalendar([]byte(b.String()))
	if err != nil {
		t.Fatal(err)
	}
	if list := cal.Events[0].GuestList; len(list) != MaxGuests || !slices.Contains(list, Guest{Email: "boss@example.org"}) {
		t.Fatalf("%d guests", len(list))
	}
	if _, ok := guestOf(caldav.Prop{Value: "mailto:r@example.org", Params: []caldav.Param{{Name: "CUTYPE", Values: []string{"resource"}}}}); ok {
		t.Fatal("a resource is a guest")
	}
}
