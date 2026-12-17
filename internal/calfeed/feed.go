package calfeed

import (
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/caldav"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/zoned"
)

// FeedTask is one task as the feed renders it.
type FeedTask struct {
	ID string
	// UID is the event's UID when it is not the task's id (a CalDAV client's
	// own UID, caldav-events); "" uses ID.
	UID         string
	Title       string
	Description string
	Date        string  // due date, YYYY-MM-DD
	Time        *string // HH:MM, nil for a date-only due
	TZ          *string // IANA zone of a zoned due
	Estimate    int     // minutes; 0 means the default block
	RRULE       string  // the task's rule as an RRULE value, "" when none
	// Start is the first day of a task drawn as a span (OpenSpec change
	// multi-day-tasks), "" otherwise: the event is then all-day from Start to
	// Date, whatever the due time. RRULE of a span gives its first days;
	// RDates lists them instead when no RRULE can (rules by month or year).
	Start    string
	RDates   []string
	Labels   []string
	Priority int
	Modified int64 // Unix ms, for DTSTAMP and LAST-MODIFIED
	// Places is where the task is, nearest first: its CalDAV calendar id (a
	// project id or an Inbox's) and then the project's ancestors; calendar sync
	// writes its event to the calendar matched to the first matched place
	// (calsync-project-calendars).
	Places []string
	// Habit marks a habit (task-habits); the task feed may leave habits out
	// (feed-without-habits).
	Habit bool
}

// SpanStart is a task's first day when it is drawn as a span (OpenSpec change
// multi-day-tasks, design D1): the flag set, start a date and its do-on date
// later; "" for every other task, which draws on its do-on date only.
func SpanStart(span bool, start, dueDate string) string {
	d, err := time.Parse(time.DateOnly, start)
	if !span || err != nil || d.Format(time.DateOnly) != start || start >= dueDate {
		return ""
	}
	return start
}

// FeedOptions tune the feed.
type FeedOptions struct {
	Now time.Time
	// BaseURL, when set, gives each event a link to its task in the app.
	BaseURL string
	// Encrypted accounts show the placeholder title and no notes or labels.
	Encrypted bool
	// FloatingZone is the calendar's IANA zone: WriteEvent writes a floating
	// timed task at its wall time with this TZID, because some clients read a
	// floating time as UTC (GitHub issue 2084). "" keeps it floating.
	FloatingZone string
}

// FloatingIn is the zone a task's event is written in when it is a floating
// timed task (not a span) and zone is a known IANA zone; "" otherwise.
func FloatingIn(t FeedTask, zone string) string {
	if zone == "" || t.TZ != nil || t.Time == nil || t.Start != "" {
		return ""
	}
	if _, err := zoned.Load(zone); err != nil {
		return ""
	}
	return zone
}

// Feed window and the default length of a timed task (design D6).
const (
	FeedPastDays   = 30
	FeedFutureDays = 365
	DefaultBlock   = 30 * time.Minute
)

// WriteFeed renders the user's tasks as a calendar of VEVENTs that calendar
// apps subscribe to (Google Calendar, Outlook and Apple Calendar import events,
// not to-dos): one event per open task due in the window.
func WriteFeed(tasks []FeedTask, opts FeedOptions) []byte {
	cal := &caldav.Component{Name: "VCALENDAR"}
	add := func(c *caldav.Component, name, value string) {
		c.Props = append(c.Props, caldav.Prop{Name: name, Value: value})
	}
	add(cal, "VERSION", "2.0")
	add(cal, "PRODID", caldav.ProdID)
	add(cal, "CALSCALE", "GREGORIAN")
	add(cal, "METHOD", "PUBLISH")
	add(cal, "X-WR-CALNAME", "OpenTodo")
	add(cal, "X-PUBLISHED-TTL", "PT15M")
	cal.Props = append(cal.Props, caldav.Prop{Name: "REFRESH-INTERVAL", Params: []caldav.Param{{Name: "VALUE", Values: []string{"DURATION"}}}, Value: "PT15M"})
	from := opts.Now.UTC().AddDate(0, 0, -FeedPastDays).Format("2006-01-02")
	to := opts.Now.UTC().AddDate(0, 0, FeedFutureDays).Format("2006-01-02")
	zones := map[string]bool{}
	var events []*caldav.Component
	for _, t := range tasks {
		if t.Date == "" || t.Date < from || t.Date > to {
			continue
		}
		events = append(events, taskEvent(cal, zones, t, opts))
	}
	cal.Children = append(cal.Children, events...)
	return cal.Encode()
}

// WriteEvent renders one task as a calendar object of its own: the event a
// calendar sync connection writes into the user's calendar (OpenSpec change
// calendar-two-way, design D5). It is the feed's event without RRULE (a
// recurring task is its next occurrence), categories or priority, marked with
// X-OPENTODO-TASK, and a floating timed task in opts.FloatingZone.
func WriteEvent(t FeedTask, opts FeedOptions) []byte {
	cal := &caldav.Component{Name: "VCALENDAR"}
	cal.Props = append(cal.Props, caldav.Prop{Name: "VERSION", Value: "2.0"}, caldav.Prop{Name: "PRODID", Value: caldav.ProdID})
	t.Title = SyncTitle(t, opts.Encrypted)
	t.RRULE, t.RDates, t.Labels, t.Priority = "", nil, nil, 0
	if z := FloatingIn(t, opts.FloatingZone); z != "" {
		t.TZ = &z
	}
	ev := taskEvent(cal, map[string]bool{}, t, opts)
	ev.Props = append(ev.Props, caldav.Prop{Name: "X-OPENTODO-TASK", Value: t.ID})
	cal.Children = append(cal.Children, ev)
	return cal.Encode()
}

// TaskURL is the address of a task's page in the app (GitHub issue 1231): an
// event links to its task, not to the day.
func TaskURL(baseURL, taskID string) string {
	return baseURL + "/task/" + taskID
}

// EventNotes is the DESCRIPTION of a task's event: its notes, none for an
// encrypted account or encrypted notes.
func EventNotes(t FeedTask, encrypted bool) string {
	if encrypted || e2ee.IsCiphertext(t.Description) {
		return ""
	}
	return t.Description
}

// EventTitle is the SUMMARY of a task's event: its title, or the neutral
// placeholder for an encrypted account or an encrypted title.
func EventTitle(t FeedTask, encrypted bool) string {
	if encrypted || e2ee.IsCiphertext(t.Title) {
		return e2ee.Placeholder
	}
	return t.Title
}

// RepeatMarker leads the title of a repeating task's event written by
// calendar sync (OpenSpec change calsync-repeat-marker): the event is only the
// next occurrence, so the calendar shows no repeat icon of its own.
const RepeatMarker = "🔁"

// Repeats reports whether a task has a repeat rule.
func Repeats(t FeedTask) bool { return t.RRULE != "" || len(t.RDates) > 0 }

// Marked reports whether calendar sync marks a task's event as repeating:
// never for an encrypted account or an encrypted title.
func Marked(t FeedTask, encrypted bool) bool {
	return Repeats(t) && !encrypted && !e2ee.IsCiphertext(t.Title)
}

// SyncTitle is the SUMMARY of the event calendar sync writes for a task: its
// EventTitle, after RepeatMarker and a space when the task repeats.
func SyncTitle(t FeedTask, encrypted bool) string {
	if Marked(t, encrypted) {
		return RepeatMarker + " " + t.Title
	}
	return EventTitle(t, encrypted)
}

// StripRepeatMarker removes one leading RepeatMarker and the spaces after it.
func StripRepeatMarker(summary string) string {
	rest, ok := strings.CutPrefix(strings.TrimLeft(summary, " \t"), RepeatMarker)
	if !ok {
		return summary
	}
	return strings.TrimLeft(rest, " \t")
}

// taskEvent builds one task's VEVENT and adds the VTIMEZONE of a zoned due to
// cal once (zones remembers the ones already added).
func taskEvent(cal *caldav.Component, zones map[string]bool, t FeedTask, opts FeedOptions) *caldav.Component {
	add := func(c *caldav.Component, name, value string) {
		c.Props = append(c.Props, caldav.Prop{Name: name, Value: value})
	}
	ev := &caldav.Component{Name: "VEVENT"}
	uid := t.ID
	if t.UID != "" {
		uid = t.UID
	}
	add(ev, "UID", uid)
	stamp := time.UnixMilli(t.Modified).UTC().Format("20060102T150405Z")
	if t.Modified <= 0 {
		stamp = opts.Now.UTC().Format("20060102T150405Z")
	}
	add(ev, "DTSTAMP", stamp)
	add(ev, "LAST-MODIFIED", stamp)
	add(ev, "SUMMARY", caldav.EscapeText(EventTitle(t, opts.Encrypted)))
	if notes := EventNotes(t, opts.Encrypted); notes != "" {
		add(ev, "DESCRIPTION", caldav.EscapeText(notes))
	}
	start, end := eventTimes(t)
	ev.Props = append(ev.Props, start, end)
	if t.TZ != nil && t.Time != nil && t.Start == "" && !zones[*t.TZ] {
		if vt := caldav.VTimezone(*t.TZ, t.Date, *t.Time); vt != nil {
			zones[*t.TZ] = true
			cal.Children = append(cal.Children, vt)
		}
	}
	if t.RRULE != "" {
		add(ev, "RRULE", untilLikeStart(t.RRULE, start))
	}
	if len(t.RDates) > 0 {
		dates := make([]string, len(t.RDates))
		for i, d := range t.RDates {
			dates[i] = strings.ReplaceAll(d, "-", "")
		}
		ev.Props = append(ev.Props, caldav.Prop{Name: "RDATE", Params: []caldav.Param{{Name: "VALUE", Values: []string{"DATE"}}}, Value: strings.Join(dates, ",")})
	}
	if len(t.Labels) > 0 && !opts.Encrypted {
		var esc strings.Builder
		for i, l := range t.Labels {
			if i > 0 {
				esc.WriteString(",")
			}
			esc.WriteString(caldav.EscapeText(l))
		}
		add(ev, "CATEGORIES", esc.String())
	}
	if t.Priority > 0 {
		add(ev, "X-OPENTODO-PRIORITY", strconv.Itoa(t.Priority))
	}
	if opts.BaseURL != "" {
		add(ev, "URL", TaskURL(opts.BaseURL, t.ID))
	}
	return ev
}

// untilLikeStart gives a date-only UNTIL the value type of a timed DTSTART
// (RFC 5545 §3.3.10): the start's time of day on the UNTIL date, in UTC when
// DTSTART has a zone.
func untilLikeStart(rule string, start caldav.Prop) string {
	if len(start.Value) <= 8 {
		return rule
	}
	parts := strings.Split(rule, ";")
	for i, part := range parts {
		date, ok := strings.CutPrefix(part, "UNTIL=")
		if !ok || len(date) != 8 {
			continue
		}
		until := date + start.Value[8:]
		for _, p := range start.Params {
			if p.Name != "TZID" || len(p.Values) == 0 {
				continue
			}
			if loc, err := zoned.Load(p.Values[0]); err == nil {
				if wall, err := time.Parse("20060102T150405", until); err == nil {
					until = WallIn(wall, loc).UTC().Format("20060102T150405Z")
				}
			}
		}
		parts[i] = "UNTIL=" + until
	}
	return strings.Join(parts, ";")
}

// eventTimes gives DTSTART and DTEND: whole days from the first day of a span
// (multi-day-tasks) or for a date-only due, the estimate (or 30 minutes) from
// a timed one, in its zone when it has one. DTEND of whole days is exclusive.
func eventTimes(t FeedTask) (caldav.Prop, caldav.Prop) {
	date := t.Date
	// YYYY-MM-DD to YYYYMMDD; anything shorter only loses its dashes, never panics (GitHub issue 1717).
	compact := func(d string) string {
		if len(d) < 10 {
			return strings.ReplaceAll(d, "-", "")
		}
		return d[:4] + d[5:7] + d[8:10]
	}
	if t.Time == nil || t.Start != "" {
		first := date
		if t.Start != "" {
			first = t.Start
		}
		next := date
		if d, err := time.Parse("2006-01-02", date); err == nil {
			next = d.AddDate(0, 0, 1).Format("2006-01-02")
		}
		v := []caldav.Param{{Name: "VALUE", Values: []string{"DATE"}}}
		return caldav.Prop{Name: "DTSTART", Params: v, Value: compact(first)}, caldav.Prop{Name: "DTEND", Params: v, Value: compact(next)}
	}
	length := DefaultBlock
	if t.Estimate > 0 {
		length = time.Duration(t.Estimate) * time.Minute
	}
	loc := time.UTC
	var params []caldav.Param
	if t.TZ != nil {
		if l, err := zoned.Load(*t.TZ); err == nil {
			loc = l
			params = []caldav.Param{{Name: "TZID", Values: []string{*t.TZ}}}
		}
	}
	// DTSTART is the wall time as given, also in a daylight saving gap, which
	// clients read by RFC 5545 §3.3.5 (WallIn); DTEND is that instant plus
	// the length, in the same zone.
	wall, err := time.Parse("2006-01-02 15:04", date+" "+*t.Time)
	if err != nil {
		wall, _ = time.Parse("2006-01-02", date)
	}
	endT := WallIn(wall, loc).Add(length).In(loc)
	layout := "20060102T150405"
	return caldav.Prop{Name: "DTSTART", Params: params, Value: wall.Format(layout)}, caldav.Prop{Name: "DTEND", Params: params, Value: endT.Format(layout)}
}
