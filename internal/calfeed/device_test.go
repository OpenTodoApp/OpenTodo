package calfeed

import (
	"context"
	"errors"
	"fmt"
	"testing"
)

func ptr(s string) *string { return &s }

func meeting(uid, date, clock string) UploadOccurrence {
	end := clock[:1] + string(clock[1]+1) + clock[2:] // an hour later, for clocks below 09:00
	return UploadOccurrence{UID: uid, Instance: date + "T" + clock, Summary: "Meeting " + uid,
		Start: When{Date: date, Time: ptr(clock), TZ: ptr("America/New_York")},
		End:   When{Date: date, Time: ptr(end), TZ: ptr("America/New_York")}}
}

func upload(hash string, occ ...UploadOccurrence) *Upload {
	return &Upload{From: "2026-09-15", To: "2027-01-13", Hash: hash, Occurrences: occ}
}

// device-calendars D1: a device subscription counts toward the limit, and the
// same calendar from the same device is one subscription.
func TestCreateDevice(t *testing.T) {
	s, _ := newStore(t)
	ctx := context.Background()
	d := Device{ID: "dev1", Name: "iPhone", CalendarID: "cal-work", BusyOnly: true}
	sub, created, err := s.CreateDevice(ctx, "u1", "Work", "blue", "", d)
	if err != nil || !created {
		t.Fatalf("create = %v, %v", created, err)
	}
	if sub.Source != SourceDevice || sub.DeviceName != "iPhone" || !sub.BusyOnly || sub.URL != "" {
		t.Fatalf("sub = %+v", sub)
	}
	again, created, err := s.CreateDevice(ctx, "u1", "Work 2", "red", "", d)
	if err != nil || created || again.ID != sub.ID {
		t.Fatalf("again = %v, %v, %v", again, created, err)
	}
	// Another account with the same device and calendar ids is its own.
	if _, created, err := s.CreateDevice(ctx, "u2", "Work", "", "", d); err != nil || !created {
		t.Fatalf("other user = %v, %v", created, err)
	}
	for i := range MaxSubscriptions - 1 {
		if _, err := s.Create(ctx, "u1", fmt.Sprintf("https://cal.example/%d.ics", i), "", "", ""); err != nil {
			t.Fatal(err)
		}
	}
	if _, _, err := s.CreateDevice(ctx, "u1", "Family", "", "", Device{ID: "dev1", CalendarID: "cal-family"}); !errors.Is(err, ErrLimit) {
		t.Fatalf("eleventh = %v", err)
	}
	list, _ := s.List(ctx, Reader{UserID: "u1"})
	devices := 0
	for _, l := range list {
		if l.Source == SourceDevice {
			devices++
			if l.ID != sub.ID {
				t.Fatalf("device row = %+v", l)
			}
		}
	}
	if len(list) != MaxSubscriptions || devices != 1 {
		t.Fatalf("list = %d rows, %d devices", len(list), devices)
	}
}

func TestReplaceWindow(t *testing.T) {
	s, _ := newStore(t)
	ctx := context.Background()
	sub, _, err := s.CreateDevice(ctx, "u1", "Work", "", "", Device{ID: "dev1", CalendarID: "c"})
	if err != nil {
		t.Fatal(err)
	}
	changed, err := s.ReplaceWindow(ctx, "u1", sub.ID, "dev1", upload("h1", meeting("a", "2026-10-15", "08:00"), meeting("b", "2026-10-16", "07:30")))
	if err != nil || !changed {
		t.Fatalf("first = %v, %v", changed, err)
	}
	ev, _ := s.Events(ctx, Reader{UserID: "u1"}, "2026-10-15", "2026-10-16")
	if len(ev) != 2 || ev[0].Summary != "Meeting a" || *ev[0].Start.Time != "08:00" || *ev[0].Start.TZ != "America/New_York" {
		t.Fatalf("events = %+v", ev)
	}
	// The same hash writes nothing.
	if changed, err := s.ReplaceWindow(ctx, "u1", sub.ID, "dev1", upload("h1")); err != nil || changed {
		t.Fatalf("same hash = %v, %v", changed, err)
	}
	if ev, _ := s.Events(ctx, Reader{UserID: "u1"}, "2026-10-15", "2026-10-16"); len(ev) != 2 {
		t.Fatalf("after same hash = %d events", len(ev))
	}
	// A deleted meeting is gone after the next upload.
	if _, err := s.ReplaceWindow(ctx, "u1", sub.ID, "dev1", upload("h2", meeting("b", "2026-10-16", "07:30"))); err != nil {
		t.Fatal(err)
	}
	got, _ := s.Get(ctx, Reader{UserID: "u1"}, sub.ID)
	if got.EventCount != 1 || got.UploadHash != "h2" || got.LastSuccessAt == nil {
		t.Fatalf("sub after = %+v", got)
	}
	// Wrong device, another user, a URL subscription.
	if _, err := s.ReplaceWindow(ctx, "u1", sub.ID, "laptop", upload("h3")); !errors.Is(err, ErrWrongDevice) {
		t.Fatalf("wrong device = %v", err)
	}
	if _, err := s.ReplaceWindow(ctx, "u2", sub.ID, "dev1", upload("h3")); !errors.Is(err, ErrNotFound) {
		t.Fatalf("other user = %v", err)
	}
	feed, _ := s.Create(ctx, "u1", "https://cal.example/x.ics", "", "", "")
	if _, err := s.ReplaceWindow(ctx, "u1", feed.ID, "dev1", upload("h3")); !errors.Is(err, ErrNotDevice) {
		t.Fatalf("url sub = %v", err)
	}
	// Disabled: no uploads.
	off := false
	if _, err := s.Update(ctx, Reader{UserID: "u1"}, sub.ID, Patch{Enabled: &off}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.ReplaceWindow(ctx, "u1", sub.ID, "dev1", upload("h3")); !errors.Is(err, ErrNotDevice) {
		t.Fatalf("disabled = %v", err)
	}
}

// device-calendars D4: busy only refuses titles, and turning it on clears the
// hash so the next upload is not skipped.
func TestBusyOnly(t *testing.T) {
	s, _ := newStore(t)
	ctx := context.Background()
	sub, _, _ := s.CreateDevice(ctx, "u1", "Work", "", "", Device{ID: "dev1", CalendarID: "c", BusyOnly: true})
	if _, err := s.ReplaceWindow(ctx, "u1", sub.ID, "dev1", upload("h1", meeting("a", "2026-10-15", "08:00"))); !isField(err, "summary") {
		t.Fatalf("titles = %v", err)
	}
	busy := meeting("a", "2026-10-15", "08:00")
	busy.Summary = ""
	if _, err := s.ReplaceWindow(ctx, "u1", sub.ID, "dev1", upload("h1", busy)); err != nil {
		t.Fatal(err)
	}
	off := false
	got, err := s.Update(ctx, Reader{UserID: "u1"}, sub.ID, Patch{BusyOnly: &off})
	if err != nil || got.BusyOnly || got.UploadHash != "" {
		t.Fatalf("patched = %+v, %v", got, err)
	}
}

func TestUploadValidate(t *testing.T) {
	allDay := UploadOccurrence{UID: "x", Instance: "1", AllDay: true, Start: When{Date: "2026-10-15"}, End: When{Date: "2026-10-16"}}
	floating := UploadOccurrence{UID: "f", Instance: "1", Start: When{Date: "2026-10-15", Time: ptr("23:00")}, End: When{Date: "2026-10-16", Time: ptr("00:30")}}
	if occ, err := upload("h", allDay, floating).Validate(false); err != nil || len(occ) != 2 || !occ[0].Start.AllDay || occ[1].Start.Zone != "" {
		t.Fatalf("valid = %+v, %v", occ, err)
	}
	many := make([]UploadOccurrence, MaxOccurrences+1)
	for i := range many {
		many[i] = allDay
		many[i].UID = fmt.Sprint(i)
	}
	cases := []struct {
		name  string
		u     *Upload
		field string
	}{
		{"window too wide", &Upload{From: "2026-01-01", To: "2026-07-20", Hash: "h"}, "to"},
		{"to before from", &Upload{From: "2026-02-01", To: "2026-01-01", Hash: "h"}, "to"},
		{"no hash", &Upload{From: "2026-10-01", To: "2026-10-02"}, "hash"},
		{"too many", upload("h", many...), "occurrences"},
		{"twice", upload("h", allDay, allDay), "occurrences"},
		{"outside", upload("h", UploadOccurrence{UID: "o", Instance: "1", AllDay: true, Start: When{Date: "2027-06-01"}, End: When{Date: "2027-06-02"}}), "occurrences"},
		{"bad zone", upload("h", UploadOccurrence{UID: "z", Instance: "1", Start: When{Date: "2026-10-15", Time: ptr("09:00"), TZ: ptr("Mars/Olympus")}, End: When{Date: "2026-10-15", Time: ptr("10:00")}}), "start"},
		{"bad time", upload("h", UploadOccurrence{UID: "t", Instance: "1", Start: When{Date: "2026-10-15", Time: ptr("9:5")}, End: When{Date: "2026-10-15", Time: ptr("10:00")}}), "start"},
		{"end before start", upload("h", UploadOccurrence{UID: "e", Instance: "1", Start: When{Date: "2026-10-15", Time: ptr("10:00")}, End: When{Date: "2026-10-15", Time: ptr("09:00")}}), "end"},
		{"no uid", upload("h", UploadOccurrence{Instance: "1", AllDay: true, Start: When{Date: "2026-10-15"}, End: When{Date: "2026-10-16"}}), "uid"},
	}
	for _, c := range cases {
		if _, err := c.u.Validate(false); !isField(err, c.field) {
			t.Errorf("%s: %v, want field %s", c.name, err, c.field)
		}
	}
}

// A device subscription is never fetched (calendar-feeds "Subscription fields").
func TestWorkerSkipsDeviceSubscriptions(t *testing.T) {
	s, _ := newStore(t)
	ctx := context.Background()
	if _, _, err := s.CreateDevice(ctx, "u1", "Work", "", "", Device{ID: "dev1", CalendarID: "c"}); err != nil {
		t.Fatal(err)
	}
	due, err := s.Due(ctx, 50)
	if err != nil || len(due) != 0 {
		t.Fatalf("due = %+v, %v", due, err)
	}
}

func isField(err error, field string) bool {
	ue, ok := errors.AsType[*UploadError](err)
	return ok && ue.Field == field
}
