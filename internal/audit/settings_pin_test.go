package audit

import (
	"context"
	"database/sql"
	"testing"
	"time"
)

// The audit log's own settings, pinned: what missing, NULL, malformed and
// out-of-range rows read as, and that a change, its settings.changed event and
// the address scrub commit together, with no other event recorded.

func storedAuditSetting(t *testing.T, db *sql.DB, key string) (sql.NullString, int64) {
	t.Helper()
	var v sql.NullString
	var updated int64
	if err := db.QueryRow(`SELECT value, updated_at FROM settings WHERE key = ?`, key).Scan(&v, &updated); err != nil && err != sql.ErrNoRows {
		t.Fatal(err)
	}
	return v, updated
}

func TestAuditSettingsReadTheStoredValues(t *testing.T) {
	ctx := context.Background()
	r, db := newRecorder(t)
	for _, c := range []struct {
		name          string
		retention, ip any // nil: no row; sql.NullString{}: a NULL value
		wantRetention int
		wantIP        bool
	}{
		{"missing", nil, nil, DefaultRetentionDays, false},
		{"NULL", sql.NullString{}, sql.NullString{}, DefaultRetentionDays, false},
		{"malformed", "ninety", "yes", DefaultRetentionDays, false},
		{"too short", "6", "TRUE", DefaultRetentionDays, false},
		{"too long", "3651", " true", DefaultRetentionDays, false},
		{"JSON-quoted", `"30"`, `"true"`, DefaultRetentionDays, false},
		{"bounds", "7", "true", MinRetentionDays, true},
		{"upper bound", "3650", "false", MaxRetentionDays, false},
	} {
		if _, err := db.Exec(`DELETE FROM settings WHERE key IN (?,?)`, KeyRetentionDays, KeyLogIP); err != nil {
			t.Fatal(err)
		}
		for key, v := range map[string]any{KeyRetentionDays: c.retention, KeyLogIP: c.ip} {
			if v == nil {
				continue
			}
			if _, err := db.Exec(`INSERT INTO settings(key,value,updated_at) VALUES(?,?,0)`, key, v); err != nil {
				t.Fatal(err)
			}
		}
		set, err := r.Settings(ctx)
		if err != nil || set.RetentionDays != c.wantRetention || set.LogIP != c.wantIP {
			t.Errorf("%s: %+v, %v; want %d %v", c.name, set, err, c.wantRetention, c.wantIP)
		}
	}
	db.Close()
	if set, err := r.Settings(ctx); err == nil || set.RetentionDays != DefaultRetentionDays || set.LogIP {
		t.Fatalf("closed database: %+v, %v", set, err)
	}
}

func TestAuditUpdateSettingsWritesWithItsEvents(t *testing.T) {
	ctx := context.Background()
	r, db := newRecorder(t)
	at := time.Unix(1_760_000_000, 0)
	r.now = func() time.Time { return at }
	thirty, on := 30, true
	set, err := r.UpdateSettings(ctx, "o", SettingsPatch{RetentionDays: &thirty, LogIP: &on})
	if err != nil || set != (Settings{RetentionDays: 30, LogIP: true}) {
		t.Fatalf("update: %+v, %v", set, err)
	}
	for key, want := range map[string]string{KeyRetentionDays: "30", KeyLogIP: "true"} {
		if v, updated := storedAuditSetting(t, db, key); v.String != want || updated != at.UnixMilli() {
			t.Fatalf("%s stored %v at %d", key, v, updated)
		}
	}
	all, _, err := r.List(ctx, Filter{Limit: MaxLimit})
	if err != nil || len(all) != 2 || all[0].Name != SettingsChangedName || all[1].Name != SettingsChangedName {
		t.Fatalf("events %+v, %v", all, err)
	}

	// Unchanged values write nothing and record nothing.
	at = at.Add(time.Minute)
	if set, err := r.UpdateSettings(ctx, "o", SettingsPatch{RetentionDays: &thirty, LogIP: &on}); err != nil || set != (Settings{RetentionDays: 30, LogIP: true}) {
		t.Fatalf("same again: %+v, %v", set, err)
	}
	if _, updated := storedAuditSetting(t, db, KeyRetentionDays); updated != at.Add(-time.Minute).UnixMilli() {
		t.Fatalf("an unchanged value was written at %d", updated)
	}
	if all, _, _ := r.List(ctx, Filter{Limit: MaxLimit}); len(all) != 2 {
		t.Fatalf("%d events after an unchanged update", len(all))
	}

	// When the event cannot be recorded, neither value changes.
	if _, err := db.Exec(`CREATE TRIGGER no_audit BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'no audit'); END`); err != nil {
		t.Fatal(err)
	}
	ninety, off := 90, false
	if _, err := r.UpdateSettings(ctx, "o", SettingsPatch{RetentionDays: &ninety, LogIP: &off}); err == nil {
		t.Fatal("the change committed without its event")
	}
	if set, err := r.Settings(ctx); err != nil || set != (Settings{RetentionDays: 30, LogIP: true}) {
		t.Fatalf("after a failed event: %+v, %v", set, err)
	}
}
