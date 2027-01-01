package httpapi

import (
	"context"
	"testing"
	"time"
)

// server-zone-name: a reported zone name is kept while it agrees with the
// reported offset, and gives a date in another season that season's offset.
func TestZoneNameKeptWithItsOffset(t *testing.T) {
	e := registeredEnv(t)
	uid := e.userID()
	ctx := context.Background()
	rome, _ := time.LoadLocation("Europe/Rome")
	_, off := e.server.now().In(rome).Zone()
	sync := func(body map[string]any) {
		t.Helper()
		body["device"], body["cursor"], body["ops"] = "devA", 0, []any{}
		resp, out := e.do("POST", "/api/v1/sync", body)
		e.mustStatus(resp, 200, out)
	}

	sync(map[string]any{"tzOffset": off / 60, "tz": "Europe/Rome"})
	loc, ok := e.server.reportedZone(ctx, uid)
	if !ok || loc.String() != "Europe/Rome" {
		t.Fatalf("zone = %v %v, want Europe/Rome", loc, ok)
	}
	// Summer and winter each get their own offset.
	if _, o := time.Date(2027, 7, 1, 9, 0, 0, 0, loc).Zone(); o != 2*3600 {
		t.Fatalf("July offset = %d", o)
	}
	if _, o := time.Date(2027, 1, 10, 9, 0, 0, 0, loc).Zone(); o != 3600 {
		t.Fatalf("January offset = %d", o)
	}

	// An older app reports the offset only: the name stays while it agrees.
	sync(map[string]any{"tzOffset": off / 60})
	if loc, _ := e.server.reportedZone(ctx, uid); loc.String() != "Europe/Rome" {
		t.Fatalf("zone after offset-only report = %v", loc)
	}

	// A name that disagrees with its own offset, or no zone at all, is not kept.
	for _, bad := range []string{"America/New_York", "Not/AZone", "Local", "../../etc/passwd"} {
		sync(map[string]any{"tzOffset": off / 60, "tz": bad})
		if loc, _ := e.server.reportedZone(ctx, uid); loc.String() == bad {
			t.Fatalf("kept %q", bad)
		}
	}

	// The device travels and an older app reports another offset: the name
	// goes, the offset rules.
	sync(map[string]any{"tzOffset": off/60 - 360})
	loc, ok = e.server.reportedZone(ctx, uid)
	if !ok || loc.String() == "Europe/Rome" {
		t.Fatalf("zone after travel = %v", loc)
	}
	if _, o := e.server.now().In(loc).Zone(); o != off-360*60 {
		t.Fatalf("offset after travel = %d", o)
	}
	var stored string
	if found, _ := e.server.settings.Get(ctx, tzNameKey(uid), &stored); found {
		t.Fatalf("name still stored: %q", stored)
	}
}

func TestZoneNameNeedsItsOffset(t *testing.T) {
	now := time.Date(2027, 1, 10, 12, 0, 0, 0, time.UTC)
	name := func(s string) *string { return &s }
	cases := []struct {
		name   *string
		offset int
		want   string
	}{
		{name("Europe/Rome"), 60, "Europe/Rome"},
		{name("Europe/Rome"), 120, ""},
		{name("UTC"), 0, "UTC"},
		{name(""), 0, ""},
		{nil, 0, ""},
		{name("Local"), 0, ""},
		{name("Nowhere/Town"), 0, ""},
	}
	for _, c := range cases {
		if got, _ := zoneName(c.name, c.offset, now); got != c.want {
			t.Errorf("zoneName(%v, %d) = %q, want %q", c.name, c.offset, got, c.want)
		}
	}
}

// The proposal's scenario: a summer date gets summer time, whatever the season
// of the write.
func TestZoneNameSummerDate(t *testing.T) {
	e := registeredEnv(t)
	rome, _ := time.LoadLocation("Europe/Rome")
	_, off := e.server.now().In(rome).Zone()
	resp, out := e.do("POST", "/api/v1/sync", map[string]any{"device": "devA", "cursor": 0, "ops": []any{}, "tzOffset": off / 60, "tz": "Europe/Rome"})
	e.mustStatus(resp, 200, out)
	resp, task := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Swim", "due": map[string]any{"date": "2027-07-01", "time": "09:00"}})
	e.mustStatus(resp, 201, task)
	resp, rel := e.do("POST", "/api/v1/reminders", map[string]any{"task_id": task["id"], "kind": "relative", "offset_minutes": 0})
	e.mustStatus(resp, 201, rel)
	want := time.Date(2027, 7, 1, 7, 0, 0, 0, time.UTC).UnixMilli()
	if int64(rel["fire_at"].(float64)) != want {
		t.Fatalf("fire_at = %v, want %d", rel["fire_at"], want)
	}
}
