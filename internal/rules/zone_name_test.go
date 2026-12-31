package rules

import (
	"context"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/settings"
	"github.com/OpenTodoApp/opentodo/internal/store/storetest"
)

// server-zone-name: routines read today's offset from the kept zone name, so a
// change of season needs no device to report it.
func TestZoneOffsetFollowsTheSeason(t *testing.T) {
	db, err := storetest.OpenDir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	ctx := context.Background()
	st := settings.New(db)
	if _, ok := zoneOffsetNow(ctx, st, "u1", time.Now()); ok {
		t.Fatal("an offset without a kept name")
	}
	if err := st.Set(ctx, "tz_name:u1", "Europe/Rome"); err != nil {
		t.Fatal(err)
	}
	winter := time.Date(2027, 1, 10, 12, 0, 0, 0, time.UTC)
	summer := time.Date(2027, 7, 10, 12, 0, 0, 0, time.UTC)
	if off, ok := zoneOffsetNow(ctx, st, "u1", winter); !ok || off != 60 {
		t.Fatalf("winter = %d %v", off, ok)
	}
	if off, ok := zoneOffsetNow(ctx, st, "u1", summer); !ok || off != 120 {
		t.Fatalf("summer = %d %v", off, ok)
	}
}
