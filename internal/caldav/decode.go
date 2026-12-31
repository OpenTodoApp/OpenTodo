package caldav

import (
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/recurrence"
	"github.com/OpenTodoApp/opentodo/internal/sector"
	"github.com/OpenTodoApp/opentodo/internal/zoned"
)

// Decode reads a client's VCALENDAR body and maps its VTODO onto task fields.
// A VEVENT a calendar app sent is read the same way and becomes a task too
// (caldav-events-as-tasks D1): its start is the task's date and time, its
// length the estimate.
func Decode(body []byte) (*Inbound, error) {
	cal, err := Parse(body)
	if err != nil {
		return nil, err
	}
	master, uid, err := masterTask(cal)
	if err != nil {
		return nil, err
	}
	d := &decoder{in: &Inbound{UID: uid, Priority: 4, Overrides: overrides(cal)}, event: master.Name == "VEVENT"}
	for i := range master.Props {
		d.prop(master, i)
	}
	if d.err != nil {
		return nil, d.err
	}
	if d.event {
		d.eventTiming()
	}
	in := d.in
	in.Completed = d.status == "COMPLETED" || d.status == "CANCELLED" || (d.status == "" && in.CompletedAt != nil)
	in.Cancelled = d.status == "CANCELLED"
	if !in.Completed {
		in.CompletedAt = nil
	}
	d.dates()
	for _, ch := range master.Children {
		if ch.Name == "VALARM" {
			// Alarms are decided by the caller (caldav-interop D4): a mapped
			// one becomes a reminder, any other is kept as client data there.
			in.Alarms = append(in.Alarms, decodeAlarm(ch))
			continue
		}
		d.extra = append(d.extra, ch.Lines()...)
	}
	in.Extra = strings.Join(d.extra, "\r\n")
	return in, nil
}

// masterTask finds the calendar's one UID and the component that carries the
// task: a VTODO, or a VEVENT a calendar app sent (caldav-events-as-tasks D1).
// One object holds one kind; VTODO and VEVENT mixed is not a valid object.
// Per-occurrence overrides (RECURRENCE-ID) are read by overrides.
func masterTask(cal *Component) (*Component, string, error) {
	var master *Component
	uid, kind := "", ""
	for _, c := range cal.Children {
		switch c.Name {
		case "VTIMEZONE":
			continue
		case "VTODO", "VEVENT":
		case "VJOURNAL", "VFREEBUSY":
			return nil, "", ErrUnsupportedComponent
		default:
			continue
		}
		if kind != "" && c.Name != kind {
			return nil, "", fmt.Errorf("%w: VTODO and VEVENT in one object", ErrInvalidObject)
		}
		kind = c.Name
		u := c.Prop("UID")
		if u == nil || strings.TrimSpace(UnescapeText(u.Value)) == "" {
			return nil, "", fmt.Errorf("%w: %s without UID", ErrInvalidObject, c.Name)
		}
		if uid != "" && strings.TrimSpace(UnescapeText(u.Value)) != uid {
			return nil, "", fmt.Errorf("%w: more than one UID", ErrInvalidObject)
		}
		uid = strings.TrimSpace(UnescapeText(u.Value))
		// The master component carries the task.
		if c.Prop("RECURRENCE-ID") == nil && master == nil {
			master = c
		}
	}
	if uid == "" {
		return nil, "", fmt.Errorf("%w: no VTODO or VEVENT", ErrInvalidObject)
	}
	if master == nil {
		return nil, "", fmt.Errorf("%w: only occurrence overrides, no master %s", ErrInvalidObject, kind)
	}
	return master, uid, nil
}

// decoder is the state of one Decode call: the task fields read so far, the
// lines kept as client data (extra), and the properties read after the loop.
type decoder struct {
	in      *Inbound
	extra   []string
	dtstart *Prop
	rrule   *Prop
	exdates []Prop
	status  string
	err     error
	// event: the object is a VEVENT (caldav-events-as-tasks); dtend and
	// eventSeconds are its end and its DURATION, read for the estimate.
	event        bool
	dtend        *Prop
	eventSeconds int64
}

// keep stores a property the task fields do not model as client data.
func (d *decoder) keep(p Prop) { d.extra = append(d.extra, p.Line()) }

// prop reads master's property i.
func (d *decoder) prop(master *Component, i int) {
	in, p := d.in, master.Props[i]
	switch p.Name {
	case "UID", "DTSTAMP", "LAST-MODIFIED", "SEQUENCE":
	case "SUMMARY":
		in.Title = UnescapeText(p.Value)
	case "DESCRIPTION":
		in.Description = UnescapeText(p.Value)
	case "PRIORITY":
		n, err := strconv.Atoi(strings.TrimSpace(p.Value))
		if err != nil {
			d.keep(p)
			return
		}
		in.Priority = ICalToAppPriority(n)
	case "DUE":
		due, err := parseDue(p)
		if err != nil || in.Due != nil {
			d.keep(p)
			return
		}
		in.Due = due
	case "DTSTART":
		d.dtstart = &master.Props[i]
	case "RRULE":
		if d.rrule != nil {
			d.keep(p)
			return
		}
		d.rrule = &master.Props[i]
	case "STATUS":
		d.status = strings.ToUpper(strings.TrimSpace(p.Value))
		if d.status == "IN-PROCESS" {
			d.keep(p)
		}
	case "COMPLETED":
		if ms, err := instantOf(p); err == nil {
			in.CompletedAt = &ms
		}
	case "PERCENT-COMPLETE":
		if strings.TrimSpace(p.Value) != "100" {
			d.keep(p)
		}
	case "CATEGORIES":
		for _, c := range SplitText(p.Value) {
			if c = strings.TrimSpace(c); c != "" {
				in.Categories = append(in.Categories, c)
			}
		}
	case "RELATED-TO":
		d.relatedTo(p)
	case "EXDATE":
		d.exdates = append(d.exdates, p)
	case "CREATED":
		if ms, err := instantOf(p); err == nil {
			in.CreatedAt = &ms
		}
	case "X-OPENTODO-START", "X-OPENTODO-EVENING", "X-OPENTODO-SPAN", "X-OPENTODO-DAY-PART", "X-OPENTODO-ENERGY", "X-OPENTODO-SECTOR":
		d.opentodoProp(p)
	case "ESTIMATED-DURATION":
		d.estimate(p)
	case "DURATION":
		if d.event {
			// An event's length: read for the estimate (eventTiming), not kept.
			if sec, err := ParseDuration(p.Value); err == nil {
				d.eventSeconds = sec
			}
			return
		}
		// A scheduled block: it makes a DTSTART without DUE a due time, and is
		// kept as client data (caldav-interop D2).
		d.in.HasDuration = true
		d.keep(p)
	case "DTEND", "TRANSP":
		if !d.event {
			d.keep(p)
			return
		}
		// VEVENT only: DTEND gives the estimate; TRANSP means nothing on a
		// task and is not valid in the VTODO this server serves back.
		if p.Name == "DTEND" {
			d.dtend = &master.Props[i]
		}
	case "URL":
		// Kept as client data, and read for the origin (app-links D5).
		if d.in.URL == "" {
			d.in.URL = strings.TrimSpace(p.Value)
		}
		d.keep(p)
	case "X-OPENTODO-ALARMS":
		// The count this server served, echoed back; consumed, never stored.
		if n, err := strconv.Atoi(strings.TrimSpace(p.Value)); err == nil && n >= 0 {
			d.in.ServedAlarms = &n
		}
	default:
		d.keep(p)
	}
}

// eventTiming maps a VEVENT's timing (caldav-events-as-tasks D2): the
// DTSTART is the task's date, with its time when the event is timed, so the
// object reads like a scheduled block. A timed event's length, from DTEND or
// DURATION, is the estimate when it is positive and at most one week; an
// all-day event gets no estimate.
func (d *decoder) eventTiming() {
	if d.dtstart == nil {
		return
	}
	d.in.HasDuration = true
	start, err := parseDue(*d.dtstart)
	if err == nil && start.Time == nil && d.dtend != nil {
		// An all-day event over several days: its last day (DTEND is exclusive).
		if end, err := parseDue(*d.dtend); err == nil && end.Time == nil {
			if a, errA := time.Parse(time.DateOnly, start.Date); errA == nil {
				if b, errB := time.Parse(time.DateOnly, end.Date); errB == nil && b.Sub(a) > 24*time.Hour {
					d.in.EventLastDay = b.AddDate(0, 0, -1).Format(time.DateOnly)
				}
			}
		}
	}
	if err != nil || start.Time == nil || d.in.EstimateMinutes != nil {
		return
	}
	sec := d.eventSeconds
	if d.dtend != nil {
		if end, err := parseDue(*d.dtend); err == nil && end.Time != nil {
			a, errA := instantOf(*d.dtstart)
			b, errB := instantOf(*d.dtend)
			if errA == nil && errB == nil {
				sec = (b - a) / 1000
			}
		}
	}
	minutes := int((sec + 59) / 60)
	if sec > 0 && minutes <= MaxEstimateMinutes {
		d.in.EstimateMinutes = &minutes
	}
}

// relatedTo reads RELATED-TO: the first parent link and every DEPENDS-ON;
// anything else is client data.
func (d *decoder) relatedTo(p Prop) {
	in := d.in
	rt := strings.ToUpper(p.Param("RELTYPE"))
	if (rt == "" || rt == "PARENT") && in.ParentUID == "" && strings.TrimSpace(p.Value) != "" {
		in.ParentUID = UnescapeText(strings.TrimSpace(p.Value))
		return
	}
	if rt == "DEPENDS-ON" && strings.TrimSpace(p.Value) != "" {
		in.DependsOn = append(in.DependsOn, UnescapeText(strings.TrimSpace(p.Value)))
		return
	}
	d.keep(p)
}

// estimate reads ESTIMATED-DURATION (RFC 9253) into whole minutes, rounding
// seconds up; a negative, zero, unparseable or too long value refuses the
// whole object (caldav-interop "Estimate mapping").
func (d *decoder) estimate(p Prop) {
	sec, err := ParseDuration(p.Value)
	minutes := int((sec + 59) / 60)
	if err != nil || sec <= 0 || minutes > MaxEstimateMinutes {
		d.err = fmt.Errorf("%w: ESTIMATED-DURATION %q", ErrInvalidValue, p.Value)
		return
	}
	d.in.EstimateMinutes = &minutes
	d.in.HasDuration = true
}

// opentodoProp reads this server's own X-OPENTODO-START, X-OPENTODO-EVENING,
// X-OPENTODO-SPAN, X-OPENTODO-DAY-PART, X-OPENTODO-ENERGY and X-OPENTODO-SECTOR;
// a value it does not know is kept in ical_extra.
func (d *decoder) opentodoProp(p Prop) {
	in := d.in
	v := strings.ToUpper(strings.TrimSpace(p.Value))
	// X-OPENTODO-SECTOR (time-sectors D9): a valid period sets the sector; any
	// other value is kept in ical_extra and leaves it alone, like the start.
	if p.Name == "X-OPENTODO-SECTOR" {
		if sector.Valid(v) {
			in.Sector = &v
		} else {
			d.keep(p)
		}
		return
	}
	// X-OPENTODO-ENERGY (task-energy D7): a level, case ignored; any other value
	// is kept in ical_extra and leaves the energy alone.
	if p.Name == "X-OPENTODO-ENERGY" {
		in.EnergySent = true
		if e := strings.ToLower(v); e == "deep" || e == "medium" || e == "low" || e == "minimal" {
			in.Energy = &e
		} else {
			d.keep(p)
		}
		return
	}
	if p.Name == "X-OPENTODO-DAY-PART" {
		if part := strings.ToLower(v); part == "morning" || part == "afternoon" {
			in.DayPart = &part
		} else {
			d.keep(p)
		}
		return
	}
	if p.Name == "X-OPENTODO-START" {
		if v == "SOMEDAY" {
			s := "someday"
			in.Start = &s
		} else if date, err := isoDate(v); err == nil {
			in.Start = &date
		} else {
			d.keep(p)
		}
		return
	}
	// X-OPENTODO-EVENING and X-OPENTODO-SPAN (multi-day-tasks D7): TRUE or FALSE.
	flag := &in.Evening
	if p.Name == "X-OPENTODO-SPAN" {
		flag = &in.Span
	}
	switch v {
	case "TRUE", "FALSE":
		b := v == "TRUE"
		*flag = &b
	default:
		d.keep(p)
	}
}

// dates maps DTSTART, DUE and RRULE to a shape (design D6, caldav-interop
// D1): differing DTSTART and DUE are the planned day and the deadline (the date
// of DUE, any time dropped). Equal ones set the due date only; the DTSTART is
// the anchor this server writes on recurring tasks (Encode) and is kept as
// client data only when the rule stays unmapped. A DTSTART with a duration and
// no DUE is a scheduled time: Due is the DTSTART. A DTSTART without a DUE and
// without a duration, or one that does not parse, is client data.
func (d *decoder) dates() {
	in, dtstart, rrule := d.in, d.dtstart, d.rrule
	var start *Due
	if dtstart != nil {
		if st, err := parseDue(*dtstart); err == nil {
			start = st
		}
	}
	in.SentDue = in.Due
	switch {
	case in.Due != nil && start != nil && sameDue(start, in.Due):
		in.Shape = ShapeStartDueEqual
	case in.Due != nil && start != nil:
		in.Deadline = in.Due.Date
		in.Due = start
		in.Shape = ShapeStartDue
	case in.Due != nil:
		in.Shape = ShapeDueOnly
	case start != nil && in.HasDuration:
		in.Due = start
		in.Shape = ShapeStartDuration
	case start != nil:
		in.Shape = ShapeStartAlone
	default:
		in.Shape = ShapeNone
	}
	if rrule != nil {
		in.RRULE = strings.TrimSpace(rrule.Value)
		due := ""
		if in.Due != nil {
			due = in.Due.Date
		}
		if r, ok := recurrence.FromRRULE(in.RRULE, due); ok {
			in.Rule = r.Canonical()
		} else {
			d.extra = append(d.extra, rrule.Line())
		}
	}
	// EXDATE is read as exception dates of a mapped rule (series-exceptions
	// D10); beside an unmapped rule, or without a rule, it is client data.
	for _, p := range d.exdates {
		if rrule != nil && in.Rule != "" {
			in.HasExDate = true
			in.ExDates = append(in.ExDates, exdates(p)...)
		} else {
			d.extra = append(d.extra, p.Line())
		}
	}
	// A DTSTART equal to a timed DUE is what this server serves for a scheduled
	// time (Encode); echoed back it is not client data, or the copy would go
	// stale when a device moves the task. An equal DTSTART on a date-only DUE
	// (a "started" task in Thunderbird) is the client's and stays.
	servedStart := in.Shape == ShapeStartDueEqual && in.Due.Time != nil
	keepStart := in.Shape == ShapeStartAlone || (dtstart != nil && start == nil) ||
		(in.Shape == ShapeStartDueEqual && in.Rule == "" && !servedStart) || (in.Shape == ShapeDueOnly && dtstart != nil)
	if keepStart {
		d.extra = append([]string{dtstart.Line()}, d.extra...)
	}
}

func sameDue(a, b *Due) bool {
	eq := func(x, y *string) bool { return (x == nil && y == nil) || (x != nil && y != nil && *x == *y) }
	return a.Date == b.Date && eq(a.Time, b.Time) && eq(a.TZ, b.TZ)
}

// parseDue maps a DUE (or DTSTART) property onto a due value: VALUE=DATE is a
// floating date, a date-time without zone is floating, TZID with a known IANA
// zone (or a known suffix of a vendor path such as /mozilla.org/…/Europe/Berlin)
// is zoned, a UTC time is zoned in UTC, and an unknown TZID falls back to the
// floating wall time. Seconds are dropped.
func parseDue(p Prop) (*Due, error) {
	v := strings.TrimSpace(p.Value)
	if len(v) == 8 || strings.EqualFold(p.Param("VALUE"), "DATE") {
		if len(v) < 8 {
			return nil, fmt.Errorf("%w: bad date", ErrInvalid)
		}
		d, err := isoDate(v[:8])
		if err != nil {
			return nil, err
		}
		return &Due{Date: d}, nil
	}
	if len(v) < 13 || v[8] != 'T' {
		return nil, fmt.Errorf("%w: bad date-time", ErrInvalid)
	}
	d, err := isoDate(v[:8])
	if err != nil {
		return nil, err
	}
	hh, mm := v[9:11], v[11:13]
	if !digits(hh) || !digits(mm) || hh > "23" || mm > "59" {
		return nil, fmt.Errorf("%w: bad time", ErrInvalid)
	}
	clock := hh + ":" + mm
	due := &Due{Date: d, Time: &clock}
	switch {
	case strings.HasSuffix(v, "Z"):
		utc := "UTC"
		due.TZ = &utc
	case p.Param("TZID") != "":
		if tz := ianaZone(p.Param("TZID")); tz != "" {
			due.TZ = &tz
		}
	}
	return due, nil
}

// KeepZone reads the UTC times the client sent in the zone of the task's
// current due (issue #1028): a zoned due is served in UTC (Encode), so the same
// instant sent back is the current due exactly, and another instant is the
// wall time it falls on in that zone. A task without a zoned due time, or one
// fixed to UTC, keeps the UTC reading.
func (in *Inbound) KeepZone(current *Due) {
	in.Due = keepZone(in.Due, current)
	in.SentDue = keepZone(in.SentDue, current)
	for i := range in.Overrides {
		in.Overrides[i].Due = keepZone(in.Overrides[i].Due, current)
	}
}

func keepZone(d, current *Due) *Due {
	if d == nil || !isUTC(d) || current == nil || current.Time == nil || current.TZ == nil || isUTC(current) {
		return d
	}
	loc, err := zoned.Load(*current.TZ)
	if err != nil {
		return d
	}
	at, err := zoned.Instant(d.Date, *d.Time, time.UTC)
	if err != nil {
		return d
	}
	if cur, err := zoned.Instant(current.Date, *current.Time, loc); err == nil && cur.Equal(at) {
		clock, tz := *current.Time, *current.TZ
		return &Due{Date: current.Date, Time: &clock, TZ: &tz}
	}
	date, clock := zoned.Local(at, loc)
	tz := *current.TZ
	return &Due{Date: date, Time: &clock, TZ: &tz}
}

// ianaZone resolves a TZID to an IANA zone name, or "" when unknown.
func ianaZone(tzid string) string {
	tzid = strings.Trim(strings.TrimSpace(tzid), "/")
	if zoned.Valid(tzid) {
		return tzid
	}
	parts := strings.Split(tzid, "/")
	for i := 1; i < len(parts); i++ {
		if cand := strings.Join(parts[i:], "/"); zoned.Valid(cand) {
			return cand
		}
	}
	return ""
}

// instantOf reads a DATE-TIME property (COMPLETED, CREATED) as Unix
// milliseconds: UTC, a TZID wall time, or a floating time read as UTC.
func instantOf(p Prop) (int64, error) {
	d, err := parseDue(p)
	if err != nil {
		return 0, err
	}
	clock := "00:00"
	if d.Time != nil {
		clock = *d.Time
	}
	loc := time.UTC
	if d.TZ != nil {
		if l, err := zoned.Load(*d.TZ); err == nil {
			loc = l
		}
	}
	t, err := zoned.Instant(d.Date, clock, loc)
	if err != nil {
		return 0, err
	}
	sec := 0
	v := strings.TrimSpace(p.Value)
	if len(v) >= 15 && digits(v[13:15]) {
		sec, _ = strconv.Atoi(v[13:15])
	}
	return t.UnixMilli() + int64(sec)*1000, nil
}

func isoDate(v string) (string, error) {
	if !digits(v) || len(v) != 8 {
		return "", fmt.Errorf("%w: bad date", ErrInvalid)
	}
	d := v[:4] + "-" + v[4:6] + "-" + v[6:8]
	if _, err := time.Parse("2006-01-02", d); err != nil {
		return "", fmt.Errorf("%w: bad date", ErrInvalid)
	}
	return d, nil
}

func digits(s string) bool {
	for _, c := range s {
		if c < '0' || c > '9' {
			return false
		}
	}
	return s != ""
}
