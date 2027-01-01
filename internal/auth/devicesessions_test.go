package auth

import (
	"context"
	"database/sql"
	"errors"
	"testing"
	"time"
)

// deviceGrant gives userID a signed-in device (device-sign-in): a grant and
// the access token it names, which carries no app marker.
func deviceGrant(t *testing.T, s *Service, db *sql.DB, userID, id string) string {
	t.Helper()
	ctx := context.Background()
	tok, plain, err := s.CreateTokenExpiring(ctx, userID, "Kitchen", ScopeRead, time.Now().Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO device_sign_in_grant(id,user_id,device,scope,refresh_hash,token_id,refresh_expires_at,created_at,last_used_at)
		VALUES(?,?,?,?,?,?,?,?,?)`, id, userID, "Kitchen", "read", "h-"+id, tok.ID, time.Now().Add(time.Hour).UnixMilli(), 0, 0); err != nil {
		t.Fatal(err)
	}
	return plain
}

func deviceGrants(t *testing.T, db *sql.DB, userID string) int {
	t.Helper()
	return countRows(t, db, "SELECT COUNT(*) FROM device_sign_in_grant WHERE user_id = ?", userID)
}

// Sign out everywhere ends a person's devices, their access tokens too, and
// leaves another person's device alone.
func TestSignOutEverywhereEndsDevices(t *testing.T) {
	ctx := context.Background()
	s, db := newService(t, false)
	owner := mustOwner(t, s)
	m := invited(t, s, owner, "m@example.com")
	tok := deviceGrant(t, s, db, m.ID, "g1")
	ownerTok := deviceGrant(t, s, db, owner.ID, "g2")
	if err := s.SignOutEverywhere(ctx, m.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.UserByToken(ctx, tok); !errors.Is(err, ErrNotFound) {
		t.Fatalf("the device's token survived: %v", err)
	}
	if n := deviceGrants(t, db, m.ID); n != 0 {
		t.Fatalf("grants left: %d", n)
	}
	if _, err := s.UserByToken(ctx, ownerTok); err != nil || deviceGrants(t, db, owner.ID) != 1 {
		t.Fatalf("another person's device ended: %v", err)
	}
}

// A password change ends a person's devices.
func TestChangePasswordEndsDevices(t *testing.T) {
	ctx := context.Background()
	s, db := newService(t, false)
	owner := mustOwner(t, s)
	tok := deviceGrant(t, s, db, owner.ID, "g1")
	if err := s.ChangePassword(ctx, owner.ID, "correct horse battery", "another long passphrase", ""); err != nil {
		t.Fatal(err)
	}
	if _, err := s.UserByToken(ctx, tok); !errors.Is(err, ErrNotFound) {
		t.Fatalf("the device's token survived: %v", err)
	}
	if n := deviceGrants(t, db, owner.ID); n != 0 {
		t.Fatalf("grants left: %d", n)
	}
}

func deviceEnded(t *testing.T, s *Service, userID string) int64 {
	t.Helper()
	var n int64
	if err := s.db.QueryRow(`SELECT COALESCE((SELECT n FROM device_sign_in_ended WHERE user_id = ?), 0)`, userID).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

// A password reset ends a person's devices and moves the ending counter.
func TestResetPasswordEndsDevices(t *testing.T) {
	ctx := context.Background()
	s, db := newService(t, false)
	owner := mustOwner(t, s)
	m := invited(t, s, owner, "m@example.com")
	tok := deviceGrant(t, s, db, m.ID, "g1")
	_, secret, err := s.IssuePasswordReset(ctx, owner.ID, m.ID, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.ResetPassword(ctx, secret, "a brand new passphrase"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.UserByToken(ctx, tok); !errors.Is(err, ErrNotFound) {
		t.Fatalf("the device's token survived: %v", err)
	}
	if n := deviceGrants(t, db, m.ID); n != 0 || deviceEnded(t, s, m.ID) != 1 {
		t.Fatalf("grants left %d, counter %d", n, deviceEnded(t, s, m.ID))
	}
}

// Deactivation ends a person's devices and moves the ending counter, and
// reactivating does not bring an approval back.
func TestDeactivateEndsDevices(t *testing.T) {
	ctx := context.Background()
	s, db := newService(t, false)
	owner := mustOwner(t, s)
	m := invited(t, s, owner, "m@example.com")
	tok := deviceGrant(t, s, db, m.ID, "g1")
	if _, err := s.Deactivate(ctx, owner.ID, m.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.UserByToken(ctx, tok); !errors.Is(err, ErrNotFound) {
		t.Fatalf("the device's token survived: %v", err)
	}
	if n := deviceGrants(t, db, m.ID); n != 0 || deviceEnded(t, s, m.ID) != 1 {
		t.Fatalf("grants left %d, counter %d", n, deviceEnded(t, s, m.ID))
	}
	if _, err := s.Reactivate(ctx, owner.ID, m.ID); err != nil {
		t.Fatal(err)
	}
	if deviceEnded(t, s, m.ID) != 1 {
		t.Fatalf("reactivating moved the counter to %d", deviceEnded(t, s, m.ID))
	}
}

// Each ending moves the counter by one; another person's counter stays; the
// counter is read only while the session is still there.
func TestDeviceEndedCount(t *testing.T) {
	ctx := context.Background()
	s, _ := newService(t, false)
	owner := mustOwner(t, s)
	m := invited(t, s, owner, "m@example.com")
	secret, _, err := s.CreateSession(ctx, m.ID, "test")
	if err != nil {
		t.Fatal(err)
	}
	if n, err := s.DeviceEndedCount(ctx, m.ID, SessionHash(secret)); err != nil || n != 0 {
		t.Fatalf("before: %d %v", n, err)
	}
	if err := s.SignOutEverywhere(ctx, m.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DeviceEndedCount(ctx, m.ID, SessionHash(secret)); !errors.Is(err, ErrSessionGone) {
		t.Fatalf("a session that was ended: %v", err)
	}
	secret2, _, err := s.CreateSession(ctx, m.ID, "test")
	if err != nil {
		t.Fatal(err)
	}
	if n, err := s.DeviceEndedCount(ctx, m.ID, SessionHash(secret2)); err != nil || n != 1 {
		t.Fatalf("after one ending: %d %v", n, err)
	}
	if err := s.ChangePassword(ctx, m.ID, pw, "another long passphrase", SessionHash(secret2)); err != nil {
		t.Fatal(err)
	}
	if n, err := s.DeviceEndedCount(ctx, m.ID, SessionHash(secret2)); err != nil || n != 2 {
		t.Fatalf("after a password change: %d %v", n, err)
	}
	if deviceEnded(t, s, owner.ID) != 0 {
		t.Fatal("another person's counter moved")
	}
	if _, err := s.DeviceEndedCount(ctx, owner.ID, SessionHash(secret2)); !errors.Is(err, ErrSessionGone) {
		t.Fatalf("a session of another account: %v", err)
	}
}
