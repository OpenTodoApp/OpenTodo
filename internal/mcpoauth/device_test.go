package mcpoauth

import (
	"context"
	"database/sql"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"
)

// A grant keeps the device's cleaned name, its scope and its workspace limit,
// and a refresh token that resolves to it.
func TestDeviceGrantCreate(t *testing.T) {
	s, _ := appStore(t)
	ctx := context.Background()
	g, refresh, err := s.CreateDeviceGrant(ctx, "u1", " Kitchen\n", DeviceScopeRead, []string{"w2", "w1"}, 0)
	if err != nil {
		t.Fatal(err)
	}
	if g.Device != "Kitchen" || g.Scope != DeviceScopeRead {
		t.Fatalf("grant = %+v", g)
	}
	got, err := s.DeviceGrantByRefresh(ctx, refresh)
	if err != nil || got.ID != g.ID || !slices.Equal(got.Workspaces, []string{"w1", "w2"}) {
		t.Fatalf("by refresh: %+v %v", got, err)
	}
	var stored string
	if err := s.db.QueryRow(`SELECT refresh_hash FROM device_sign_in_grant`).Scan(&stored); err != nil || stored == refresh {
		t.Fatalf("the refresh token is stored in the clear: %v", err)
	}
	all, _, err := s.CreateDeviceGrant(ctx, "u1", "Hall", DeviceScopeFull, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	if got, _ := s.DeviceGrantByID(ctx, all.ID); got.Workspaces != nil || got.Scope != DeviceScopeFull {
		t.Fatalf("an unlimited grant: %+v", got)
	}
	for _, scope := range []string{"", "admin", "agent", "app"} {
		if _, _, err := s.CreateDeviceGrant(ctx, "u1", "x", scope, nil, 0); !errors.Is(err, ErrInvalidScope) {
			t.Fatalf("scope %q: %v", scope, err)
		}
	}
	if _, _, err := s.CreateDeviceGrant(ctx, "u1", "x", DeviceScopeRead, []string{}, 0); err == nil {
		t.Fatal("an empty workspace limit was accepted")
	}
}

// Rotation hands out a new token, remembers the old one and a returning old
// one is reported as reused; the workspace limit survives a refresh.
func TestDeviceRotationAndReuse(t *testing.T) {
	s, _ := appStore(t)
	ctx := context.Background()
	g, first, err := s.CreateDeviceGrant(ctx, "u1", "Kitchen", DeviceScopeFull, []string{"w1"}, 0)
	if err != nil {
		t.Fatal(err)
	}
	second, err := s.RotateDeviceRefresh(ctx, g.ID, first)
	if err != nil || second == first {
		t.Fatalf("rotate: %q %v", second, err)
	}
	if _, err := s.DeviceGrantByRefresh(ctx, first); !errors.Is(err, ErrNotFound) {
		t.Fatalf("the old token still resolves: %v", err)
	}
	used, err := s.DeviceGrantByUsedRefresh(ctx, first)
	if err != nil || used.ID != g.ID {
		t.Fatalf("used lookup: %+v %v", used, err)
	}
	if _, err := s.RotateDeviceRefresh(ctx, g.ID, first); !errors.Is(err, ErrReused) {
		t.Fatalf("second exchange of the old token: %v", err)
	}
	now, err := s.DeviceGrantByRefresh(ctx, second)
	if err != nil || !slices.Equal(now.Workspaces, []string{"w1"}) || now.Scope != DeviceScopeFull {
		t.Fatalf("after a refresh: %+v %v", now, err)
	}
	if _, err := s.RotateDeviceRefresh(ctx, "gone", second); !errors.Is(err, ErrNotFound) {
		t.Fatalf("an unknown grant: %v", err)
	}
}

// A refresh token expires after RefreshTTL, and expired grants are cleared
// when the person's next one starts.
func TestDeviceExpiry(t *testing.T) {
	s, now := appStore(t)
	ctx := context.Background()
	g, _, err := s.CreateDeviceGrant(ctx, "u1", "Kitchen", DeviceScopeRead, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	if err := s.LiveDevice(g); err != nil {
		t.Fatal(err)
	}
	*now = now.Add(RefreshTTL + time.Minute)
	if err := s.LiveDevice(g); !errors.Is(err, ErrExpired) {
		t.Fatalf("expired grant: %v", err)
	}
	if list, _ := s.DeviceGrants(ctx, "u1"); len(list) != 0 {
		t.Fatalf("an expired grant is listed: %v", list)
	}
	if _, _, err := s.CreateDeviceGrant(ctx, "u1", "Hall", DeviceScopeRead, nil, 0); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DeviceGrantByID(ctx, g.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("the expired grant was kept: %v", err)
	}
}

// A deactivated account gets no grant.
func TestDeviceGrantDeactivated(t *testing.T) {
	s, _ := appStore(t)
	ctx := context.Background()
	if _, err := s.db.Exec(`INSERT INTO user_status(user_id,deactivated_at) VALUES('u1',1)`); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.CreateDeviceGrant(ctx, "u1", "Kitchen", DeviceScopeRead, nil, 0); !errors.Is(err, ErrNotFound) {
		t.Fatalf("deactivated: %v", err)
	}
	if _, _, err := s.CreateDeviceGrant(ctx, "deleted", "Kitchen", DeviceScopeRead, nil, 0); !errors.Is(err, ErrNotFound) {
		t.Fatalf("deleted: %v", err)
	}
}

// Swapping the access token succeeds only while the grant holds the previous
// one, and revoking removes the grant for good. Both delete the token the grant
// held in the same commit, and change nothing when that fails.
func TestDeviceSwapAndRevoke(t *testing.T) {
	s, _ := appStore(t)
	ctx := context.Background()
	g, refresh, err := s.CreateDeviceGrant(ctx, "u1", "Kitchen", DeviceScopeRead, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	var deleted []string
	drop := func(_ *sql.Tx, id string) error { deleted = append(deleted, id); return nil }
	broken := errors.New("the disk is full")
	fail := func(*sql.Tx, string) error { return broken }
	if ok, err := s.SwapDeviceToken(ctx, g.ID, "", "t1", drop); err != nil || !ok {
		t.Fatalf("first swap: %v %v", ok, err)
	}
	if ok, _ := s.SwapDeviceToken(ctx, g.ID, "", "t2", drop); ok || len(deleted) != 0 {
		t.Fatalf("a swap from a token the grant no longer holds: %v, deleted %v", ok, deleted)
	}
	if ok, err := s.SwapDeviceToken(ctx, g.ID, "t1", "t2", fail); ok || !errors.Is(err, broken) {
		t.Fatalf("a swap that could not delete the old token: %v %v", ok, err)
	}
	if ok, err := s.SwapDeviceToken(ctx, g.ID, "t1", "t2", drop); err != nil || !ok || !slices.Equal(deleted, []string{"t1"}) {
		t.Fatalf("second swap: %v %v, deleted %v", ok, err, deleted)
	}
	if err := s.RevokeDeviceGrant(ctx, "u2", g.ID, drop); !errors.Is(err, ErrNotFound) {
		t.Fatalf("another person's revoke: %v", err)
	}
	if err := s.RevokeDeviceGrant(ctx, "u1", g.ID, fail); !errors.Is(err, broken) {
		t.Fatalf("a revoke that could not delete the token: %v", err)
	}
	if _, err := s.DeviceGrantByRefresh(ctx, refresh); err != nil {
		t.Fatalf("a failed revoke ended the grant: %v", err)
	}
	if err := s.RevokeDeviceGrant(ctx, "u1", g.ID, drop); err != nil || !slices.Equal(deleted, []string{"t1", "t2"}) {
		t.Fatalf("revoke: %v, deleted %v", err, deleted)
	}
	if _, err := s.DeviceGrantByRefresh(ctx, refresh); !errors.Is(err, ErrNotFound) {
		t.Fatalf("refresh after revoke: %v", err)
	}
	if n := countRows(t, s, `SELECT COUNT(*) FROM device_sign_in_grant_workspaces`); n != 0 {
		t.Fatalf("workspace rows left: %d", n)
	}
}

// A device grant is not an app grant: the app's lookups do not see it.
func TestDeviceGrantIsNotAnAppGrant(t *testing.T) {
	s, _ := appStore(t)
	ctx := context.Background()
	_, refresh, err := s.CreateDeviceGrant(ctx, "u1", "Kitchen", DeviceScopeRead, nil, 0)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.AppGrantByRefresh(ctx, refresh); !errors.Is(err, ErrNotFound) {
		t.Fatalf("an app lookup found a device grant: %v", err)
	}
}

func countRows(t *testing.T, s *Store, query string) int {
	t.Helper()
	var n int
	if err := s.db.QueryRow(query).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

// A device's name loses control and format characters, which hold the
// direction overrides and the invisible ones; an app's name keeps today's rules.
func TestCleanDeviceName(t *testing.T) {
	for in, want := range map[string]string{
		" Kitchen\n":                "Kitchen",
		"Kit\u202echen":             "Kitchen",
		"\u200bKit\u200dchen\ufeff": "Kitchen",
		"Kit\u0085chen\u007f":       "Kitchen",
		"Küche ✓":                   "Küche ✓",
		"\u202e\u200b":              "",
		"\u3164\u115f\u2800\u034f":  "",
		"":                          "",
	} {
		if got := CleanDeviceName(in); got != want {
			t.Errorf("CleanDeviceName(%q) = %q, want %q", in, got, want)
		}
	}
	if got := CleanDeviceName(strings.Repeat("a", MaxDevice+50)); len(got) != MaxDevice {
		t.Errorf("a long name is %d bytes, want %d", len(got), MaxDevice)
	}
	if got := CleanDevice("Kit\u202echen"); got != "Kit\u202echen" {
		t.Errorf("CleanDevice changed: %q", got)
	}
}

// A grant is created only while the account's ending counter has the value
// the approval kept (design D5): after an ending the approval is refused.
func TestDeviceGrantRefusedAfterAnEnding(t *testing.T) {
	s, _ := appStore(t)
	ctx := context.Background()
	if _, _, err := s.CreateDeviceGrant(ctx, "u1", "Kitchen", DeviceScopeRead, nil, 0); err != nil {
		t.Fatalf("counter 0: %v", err)
	}
	if _, err := s.db.Exec(`INSERT INTO device_sign_in_ended(user_id,n) VALUES('u1',1)`); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.CreateDeviceGrant(ctx, "u1", "Kitchen", DeviceScopeRead, nil, 0); !errors.Is(err, ErrNotFound) {
		t.Fatalf("an approval older than an ending: %v", err)
	}
	if n := countRows(t, s, `SELECT COUNT(*) FROM device_sign_in_grant`); n != 1 {
		t.Fatalf("%d grants, want the one from before", n)
	}
	if _, _, err := s.CreateDeviceGrant(ctx, "u1", "Kitchen", DeviceScopeRead, nil, 1); err != nil {
		t.Fatalf("an approval given after the ending: %v", err)
	}
}
