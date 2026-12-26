package partners

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/store/storetest"
)

func newService(t *testing.T) (*Service, *time.Time) {
	t.Helper()
	db, err := storetest.OpenDir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	for _, u := range []string{"ana", "ben", "cleo"} {
		if _, err := db.Exec(`INSERT INTO users(id,email,password_hash,created_at) VALUES(?,?,'x',1)`, u, u+"@example.com"); err != nil {
			t.Fatal(err)
		}
	}
	now := time.Date(2026, 10, 12, 12, 0, 0, 0, time.UTC)
	return New(db, func() time.Time { return now }), &now
}

// An address that gets an account later is asked once it is invited again; the
// inviter's row stays the same one.
func TestInviteLaterAccount(t *testing.T) {
	s, _ := newService(t)
	ctx := context.Background()
	p, created, err := s.Invite(ctx, "ana", "run", "", "Ben@Example.com", Watch)
	if err != nil || !created {
		t.Fatal(created, err)
	}
	if list, _ := s.List(ctx, "ben"); len(list) != 0 {
		t.Fatalf("a placeholder reached someone: %v", list)
	}
	again, created, err := s.Invite(ctx, "ana", "run", "ben", "ben@example.com", Watch)
	if err != nil || !created || again.ID != p.ID {
		t.Fatal(again, created, err)
	}
	if _, created, err = s.Invite(ctx, "ana", "run", "ben", "ben@example.com", Watch); err != nil || created {
		t.Fatal("announced twice", created, err)
	}
	if err := s.Accept(ctx, "ben", p.ID, "", "2026-10-12"); err != nil {
		t.Fatal(err)
	}
	if _, _, err = s.Invite(ctx, "ana", "run", "ben", "ben@example.com", Watch); !errors.Is(err, ErrAlready) {
		t.Fatal(err)
	}
}

func TestExpiryAndStrangers(t *testing.T) {
	s, now := newService(t)
	ctx := context.Background()
	p, _, err := s.Invite(ctx, "ana", "run", "ben", "ben@example.com", Together)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.Get(ctx, "cleo", p.ID); !errors.Is(err, ErrNotFound) {
		t.Fatal(err)
	}
	if err := s.End(ctx, "cleo", p); !errors.Is(err, ErrNotFound) {
		t.Fatal("a stranger ended it", err)
	}
	*now = now.Add(TTL)
	if err := s.Accept(ctx, "ben", p.ID, "x", "2026-10-26"); !errors.Is(err, ErrNotFound) {
		t.Fatal("accepted after it expired", err)
	}
	// An expired invitation makes room for a new one.
	if again, created, err := s.Invite(ctx, "ana", "run", "ben", "ben@example.com", Watch); err != nil || !created || again.ID == p.ID {
		t.Fatal(again, created, err)
	}
}

// Deleting an account takes its partnerships and cheers with it.
func TestAccountDeletion(t *testing.T) {
	s, _ := newService(t)
	ctx := context.Background()
	p, _, _ := s.Invite(ctx, "ana", "run", "ben", "ben@example.com", Watch)
	if err := s.Accept(ctx, "ben", p.ID, "", "2026-10-12"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Send(ctx, p.ID, "ben", Cheer, "Go", "2026-10-12", 0); err != nil {
		t.Fatal(err)
	}
	if _, err := s.db.Exec(`DELETE FROM users WHERE id = 'ben'`); err != nil {
		t.Fatal(err)
	}
	var n int
	if err := s.db.QueryRow(`SELECT (SELECT COUNT(*) FROM habit_partners) + (SELECT COUNT(*) FROM habit_cheers)`).Scan(&n); err != nil || n != 0 {
		t.Fatal(n, err)
	}
}
