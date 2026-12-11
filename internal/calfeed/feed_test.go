package calfeed

import (
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/caldav"
)

func TestWriteFeed(t *testing.T) {
	now := time.Date(2026, 10, 15, 9, 0, 0, 0, time.UTC)
	tasks := []FeedTask{
		{ID: "t-dentist", Title: "Dentist", Date: "2026-10-16", Time: new("15:00"), Estimate: 45, Labels: []string{"health", "a,b"}, Priority: 1, Description: "Bring the card"},
		{ID: "t-standup", Title: "Standup", Date: "2026-10-19", Time: new("09:30"), TZ: new("Europe/Berlin"), RRULE: "FREQ=WEEKLY;BYDAY=MO"},
		{ID: "t-taxes", Title: "Taxes", Date: "2026-10-20"},
		{ID: "t-old", Title: "Long ago", Date: "2025-01-01"},
		{ID: "t-undated", Title: "Someday"},
	}
	out := string(WriteFeed(tasks, FeedOptions{Now: now, BaseURL: "https://todo.example"}))
	for _, want := range []string{
		"METHOD:PUBLISH", "X-WR-CALNAME:OpenTodo", "REFRESH-INTERVAL;VALUE=DURATION:PT15M",
		"UID:t-dentist", "DTSTART:20261016T150000", "DTEND:20261016T154500", "CATEGORIES:health,a\\,b", "DESCRIPTION:Bring the card",
		"DTSTART;TZID=Europe/Berlin:20261019T093000", "DTEND;TZID=Europe/Berlin:20261019T100000", "RRULE:FREQ=WEEKLY;BYDAY=MO", "BEGIN:VTIMEZONE",
		"DTSTART;VALUE=DATE:20261020", "DTEND;VALUE=DATE:20261021", "URL:https://todo.example/task/",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("feed lacks %q:\n%s", want, out)
		}
	}
	if strings.Contains(out, "t-old") || strings.Contains(out, "t-undated") {
		t.Fatalf("out-of-window or undated task in the feed:\n%s", out)
	}
	// The output folds and parses, and reads back as events.
	cal, err := ParseCalendar([]byte(out))
	if err != nil || len(cal.Events) != 3 {
		t.Fatalf("round trip: %v %d", err, len(cal.Events))
	}
	if _, err := caldav.Parse([]byte(out)); err != nil {
		t.Fatal(err)
	}
	enc := string(WriteFeed(tasks[:1], FeedOptions{Now: now, Encrypted: true}))
	if !strings.Contains(enc, "SUMMARY:Encrypted item") || strings.Contains(enc, "DESCRIPTION") || strings.Contains(enc, "CATEGORIES") {
		t.Fatalf("encrypted feed:\n%s", enc)
	}
}

// A repeat's UNTIL has the value type of DTSTART (RFC 5545 §3.3.10, GitHub
// issue 2643): a timed event ends its rule with a date-time, in UTC when the
// event has a zone; a whole-day event keeps the date.
func TestWriteFeedUntilMatchesDTSTART(t *testing.T) {
	now := time.Date(2026, 10, 15, 9, 0, 0, 0, time.UTC)
	tasks := []FeedTask{
		{ID: "t-floating", Title: "Floating", Date: "2026-10-16", Time: new("23:00"), RRULE: "FREQ=DAILY;UNTIL=20270105"},
		{ID: "t-zoned", Title: "Zoned", Date: "2026-10-19", Time: new("09:30"), TZ: new("Europe/Berlin"), RRULE: "FREQ=WEEKLY;BYDAY=MO;UNTIL=20261102"},
		{ID: "t-day", Title: "Day", Date: "2026-10-20", RRULE: "FREQ=DAILY;UNTIL=20261030"},
	}
	out := string(WriteFeed(tasks, FeedOptions{Now: now}))
	for _, want := range []string{
		"RRULE:FREQ=DAILY;UNTIL=20270105T230000\r\n",
		"RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20261102T083000Z\r\n",
		"RRULE:FREQ=DAILY;UNTIL=20261030\r\n",
	} {
		if !strings.Contains(out, want) {
			t.Errorf("feed lacks %q:\n%s", want, out)
		}
	}
}

// The feed shares the CalDAV zone definition (issue #1028): a zoned event's
// VTIMEZONE comes before the events and follows the zone's yearly rules, so a
// weekly event keeps its wall time after the year's last transition.
func TestWriteFeedZoneDefinition(t *testing.T) {
	now := time.Date(2026, 10, 15, 9, 0, 0, 0, time.UTC)
	out := string(WriteFeed([]FeedTask{
		{ID: "t-standup", Title: "Standup", Date: "2026-10-19", Time: new("09:30"), TZ: new("Europe/Berlin"), RRULE: "FREQ=WEEKLY;BYDAY=MO"},
		{ID: "t-sync", Title: "Sync", Date: "2026-10-20", Time: new("10:00"), TZ: new("Europe/Berlin")},
	}, FeedOptions{Now: now}))
	if strings.Count(out, "BEGIN:VTIMEZONE") != 1 || strings.Index(out, "BEGIN:VTIMEZONE") > strings.Index(out, "BEGIN:VEVENT") {
		t.Fatalf("one VTIMEZONE before the events:\n%s", out)
	}
	for _, want := range []string{"TZID:Europe/Berlin", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU"} {
		if !strings.Contains(out, want) {
			t.Errorf("feed lacks %q:\n%s", want, out)
		}
	}
}

// A task without a usable date never panics the event writer (GitHub issue
// 1717): the CalDAV event calendar once encoded an undated task and crashed on
// d[:4] of an empty string.
func TestWriteEventWithoutADateDoesNotPanic(t *testing.T) {
	for _, date := range []string{"", "2026", "2026-11"} {
		body := string(WriteEvent(FeedTask{ID: "t1", Title: "Someday", Date: date}, FeedOptions{Now: time.Unix(0, 0)}))
		if !strings.Contains(body, "BEGIN:VEVENT") {
			t.Fatalf("date %q: %s", date, body)
		}
	}
}
