package auth

import (
	"context"
	"database/sql"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
)

// The MFA policy's stored value, pinned: what a missing, NULL or malformed row
// reads as, and that a change and its settings.changed event commit together.

// storedSetting reads a settings row as it is, ok false when there is none.
func storedSetting(t *testing.T, db *sql.DB, key string) (value sql.NullString, updated int64, ok bool) {
	t.Helper()
	err := db.QueryRow(`SELECT value, updated_at FROM settings WHERE key = ?`, key).Scan(&value, &updated)
	if err == sql.ErrNoRows {
		return value, 0, false
	}
	if err != nil {
		t.Fatal(err)
	}
	return value, updated, true
}

func settingsChanged(t *testing.T, db *sql.DB) []audit.Entry {
	t.Helper()
	list, _, err := audit.New(db, nil).List(context.Background(), audit.Filter{Name: audit.SettingsChangedName, Limit: audit.MaxLimit})
	if err != nil {
		t.Fatal(err)
	}
	return list
}

func TestMFAPolicyReadsTheStoredValue(t *testing.T) {
	ctx := context.Background()
	s, db := newService(t, false)
	for _, c := range []struct {
		name   string
		stored any // nil: no row; sql.NullString{}: a NULL value
		want   Policy
	}{
		{"missing", nil, PolicyNone},
		{"NULL", sql.NullString{}, PolicyNone},
		{"malformed", "sometimes", PolicyNone},
		{"JSON-quoted", `"owner"`, PolicyOwner},
		{"empty", "", PolicyNone},
		{"owner", "owner", PolicyOwner},
		{"all", "all", PolicyAll},
	} {
		if _, err := db.Exec(`DELETE FROM settings WHERE key = ?`, KeyMFARequired); err != nil {
			t.Fatal(err)
		}
		if c.stored != nil {
			if _, err := db.Exec(`INSERT INTO settings(key,value,updated_at) VALUES(?,?,0)`, KeyMFARequired, c.stored); err != nil {
				t.Fatal(err)
			}
		}
		if p, err := s.MFAPolicy(ctx); err != nil || p != c.want {
			t.Errorf("%s: MFAPolicy = %q, %v; want %q", c.name, p, err, c.want)
		}
	}
	// A database that cannot be read is an error, with the policy none.
	db.Close()
	if p, err := s.MFAPolicy(ctx); err == nil || p != PolicyNone {
		t.Fatalf("closed database: %q, %v", p, err)
	}
}

func TestSetMFAPolicyWritesWithItsEvent(t *testing.T) {
	ctx := context.Background()
	s, db := newService(t, false)
	clk := &fakeClock{t: time.Unix(1_760_000_000, 0)}
	s.SetClock(clk.now)
	u := mustOwner(t, s)

	// A malformed stored value counts as none, so the change is from none.
	if _, err := db.Exec(`INSERT INTO settings(key,value,updated_at) VALUES(?,'sometimes',0)`, KeyMFARequired); err != nil {
		t.Fatal(err)
	}
	if p, err := s.SetMFAPolicy(ctx, u.ID, PolicyOwner); err != nil || p != PolicyOwner {
		t.Fatalf("set: %q, %v", p, err)
	}
	v, updated, ok := storedSetting(t, db, KeyMFARequired)
	if !ok || v.String != "owner" || updated != clk.t.UnixMilli() {
		t.Fatalf("stored %v %d %v", v, updated, ok)
	}
	events := settingsChanged(t, db)
	if len(events) != 1 || events[0].Details["setting"] != KeyMFARequired || events[0].Details["from"] != "none" || events[0].Details["to"] != "owner" || str(events[0].ActorID) != u.ID {
		t.Fatalf("events %+v", events)
	}

	// The same policy again writes nothing and records nothing.
	clk.advance(time.Minute)
	if p, err := s.SetMFAPolicy(ctx, u.ID, PolicyOwner); err != nil || p != PolicyOwner {
		t.Fatalf("set again: %q, %v", p, err)
	}
	if _, again, _ := storedSetting(t, db, KeyMFARequired); again != updated {
		t.Fatalf("an unchanged policy was written at %d", again)
	}
	if n := len(settingsChanged(t, db)); n != 1 {
		t.Fatalf("%d settings.changed events", n)
	}

	// When the event cannot be recorded, the policy is not changed either.
	if _, err := db.Exec(`CREATE TRIGGER no_audit BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'no audit'); END`); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SetMFAPolicy(ctx, u.ID, PolicyAll); err == nil {
		t.Fatal("the change committed without its event")
	}
	if v, again, _ := storedSetting(t, db, KeyMFARequired); v.String != "owner" || again != updated {
		t.Fatalf("after a failed event: %v %d", v, again)
	}
	if p, _ := s.MFAPolicy(ctx); p != PolicyOwner {
		t.Fatalf("policy after a failed event: %q", p)
	}
}

func str(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}
