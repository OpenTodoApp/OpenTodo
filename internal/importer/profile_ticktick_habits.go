package importer

import (
	"fmt"
	"io"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/origin"
	"github.com/OpenTodoApp/opentodo/internal/recurrence"
)

// TickTick's habit export (OpenSpec change ticktick-habits-import): an Excel
// workbook with one sheet per habit. A sheet starts with the habit's basic
// information ("Habit Name: …", "Habit Status: …", "Goal: …", "Frequency: …",
// one per line), a "Date:<from>~<to>" line, then a log table with the columns
// Date, Time, Status, Total check-ins, Mood and Habit Log. Each sheet becomes
// a habit with its check-ins as occurrence records.

const tickTickHabitsFormat = "ticktick-habits"

type tickTickHabitsProfile struct{}

func (tickTickHabitsProfile) Name() string { return tickTickHabitsFormat }
func (tickTickHabitsProfile) Description() string {
	return "TickTick habits: the habit export (.xlsx) from Settings, Habit"
}

// Detect reads the container only: any Excel workbook is offered to this
// profile, the one format that is a workbook.
func (tickTickHabitsProfile) Detect(data []byte) bool { return isXLSX(data) }

// Habit is a habit series read from a file, with its check-ins.
type Habit struct {
	// Target check-ins per Period ("week" or "month"); 0 for none.
	Target int
	Period string
	// Amount is the day's goal of an amount habit (8 glasses), with its Unit;
	// 0 for none.
	Amount float64
	Unit   string
	// Graduated marks a habit archived in the source app.
	Graduated bool
	CheckIns  []CheckIn
}

// CheckIn is one day of a habit's log.
type CheckIn struct {
	Date string // YYYY-MM-DD
	// At is when it was logged (Unix ms); 0 for the date's noon.
	At int64
	// Done: the day is complete. Skipped: marked not achieved. Neither: an
	// amount habit's partial day (its Count only).
	Done, Skipped bool
	// Count is the day's amount of an amount habit.
	Count float64
	Note  string
}

var (
	tickTickGoalRe = regexp.MustCompile(`^(\d+(?:\.\d+)?)\s*(.*?)\s*/\s*(day|daily)$`)
	tickTickPerRe  = regexp.MustCompile(`(\d+)\s*(?:days?|times?)\s*(?:per|a|/|each|every)\s*(week|month)`)
	// TickTick's own spelling of a target: "every week 3 days" (#3574).
	tickTickEveryRe  = regexp.MustCompile(`^every\s+(week|month)\s+(\d+)\s*(?:days?|times?)$`)
	tickTickTimeRe   = regexp.MustCompile(`^(\d{1,2}):(\d{2})(?::\d{2})?$`)
	tickTickHeaderRe = regexp.MustCompile(`(?i)^date$`)
)

func (tickTickHabitsProfile) Read(rd io.Reader, opts Options) (*Parsed, error) {
	data, err := io.ReadAll(rd)
	if err != nil {
		return nil, err
	}
	if !isXLSX(data) {
		return nil, &FileError{"not TickTick's habit export: an Excel workbook (.xlsx) is expected"}
	}
	sheets, err := readXLSX(data, opts.maxBytesOrDefault())
	if err != nil {
		return nil, err
	}
	out := &Parsed{}
	reminders, logs := false, 0
	for _, sh := range sheets {
		row, hasReminder, ok := tickTickHabitSheet(sh, opts.Location())
		if !ok {
			continue
		}
		reminders = reminders || hasReminder
		if row.Habit != nil {
			logs += len(row.Habit.CheckIns)
		}
		if logs > MaxRows {
			return nil, ErrTooManyRows
		}
		out.Rows = append(out.Rows, row)
	}
	if len(out.Rows) == 0 {
		return nil, &FileError{"no habit sheets found: TickTick's habit export has one sheet per habit, starting with Habit Name"}
	}
	if reminders {
		out.Notes = append(out.Notes, "Habit reminders are not imported")
	}
	return out, nil
}

// tickTickHabitSheet reads one sheet; ok is false for a sheet that is not a
// habit (no "Habit Name" line and no log header).
func tickTickHabitSheet(sh xlsxSheet, loc *time.Location) (row Row, reminder, ok bool) {
	header := -1
	info := map[string]string{}
	for i, r := range sh.Rows {
		if tickTickHeaderRe.MatchString(strings.TrimSpace(r.cell(0))) && strings.EqualFold(strings.TrimSpace(r.cell(2)), "Status") {
			header = i
			break
		}
		for _, c := range r.Cells {
			for line := range strings.SplitSeq(c, "\n") {
				k, v, found := strings.Cut(line, ":")
				if !found {
					continue
				}
				k = strings.ToLower(strings.TrimSpace(k))
				if _, seen := info[k]; !seen {
					info[k] = strings.TrimSpace(v)
				}
			}
		}
	}
	name := info["habit name"]
	if name == "" && header < 0 {
		return Row{}, false, false
	}
	if name == "" {
		name = strings.TrimSpace(sh.Name)
	}
	line := 1
	if len(sh.Rows) > 0 {
		line = sh.Rows[0].N
	}
	// TickTick writes "null" for a habit without a quote (#3574).
	quote := info["quote"]
	if strings.EqualFold(quote, "null") {
		quote = ""
	}
	row = Row{Line: line, Kind: KindTask, Title: name, SourceID: "ticktick-habit:" + name, Description: quote}
	if name == "" {
		row.fail("habit name is required")
		return row, false, true
	}
	if o := (origin.Origin{Kind: origin.KindImport, Provider: "ticktick", ID: "habit:" + name}); o.Validate() == nil {
		row.Origin = &o
	}
	h := &Habit{Graduated: strings.EqualFold(info["habit status"], "ARCHIVED")}
	row.Habit = h
	row.Recurrence = tickTickFrequency(&row, info["frequency"])
	if g := strings.TrimSpace(info["goal"]); g != "" {
		if m := tickTickGoalRe.FindStringSubmatch(strings.ToLower(g)); m != nil {
			n, _ := strconv.ParseFloat(m[1], 64)
			unit := strings.TrimSpace(tickTickGoalRe.FindStringSubmatch(g)[2])
			if strings.EqualFold(unit, "count") || strings.EqualFold(unit, "times") {
				unit = ""
			}
			if n > 1 && n <= 1e6 {
				h.Amount, h.Unit = n, clip(unit, 40)
			}
		} else {
			row.warn("goal %q not understood; imported as done once a day", g)
		}
	}
	reminder = strings.TrimSpace(info["reminder"]) != ""
	if header < 0 {
		return row, reminder, true
	}
	cols := map[string]int{}
	for i, c := range sh.Rows[header].Cells {
		cols[strings.ToLower(strings.TrimSpace(c))] = i
	}
	get := func(r xlsxRow, name string) string {
		if i, ok := cols[name]; ok {
			return strings.TrimSpace(r.cell(i))
		}
		return ""
	}
	byDate := map[string]int{}
	bad := 0
	for _, r := range sh.Rows[header+1:] {
		date, ok := tickTickLogDate(get(r, "date"))
		if !ok {
			bad++
			continue
		}
		ci := CheckIn{Date: date}
		count, _ := strconv.ParseFloat(get(r, "total check-ins"), 64)
		if math.IsNaN(count) || math.IsInf(count, 0) || count < 0 {
			count = 0
		}
		ci.Count = min(count, 1e6)
		switch strings.ToLower(get(r, "status")) {
		case "completed", "achieved", "done":
			ci.Done = true
		default:
			// Not achieved: an amount habit's progress stays a partial day.
			ci.Skipped = !(h.Amount > 0 && ci.Count > 0)
		}
		ci.At = tickTickLogTime(date, get(r, "time"), loc)
		ci.Note = tickTickLogNote(get(r, "mood"), get(r, "habit log"))
		if j, dup := byDate[date]; dup {
			// One record per day: a done entry wins, amounts add up, notes join.
			prev := &h.CheckIns[j]
			prev.Done = prev.Done || ci.Done
			prev.Skipped = prev.Skipped && ci.Skipped
			if prev.Done {
				prev.Skipped = false
			}
			prev.Count += ci.Count
			if ci.Note != "" {
				prev.Note = strings.TrimSpace(prev.Note + "\n\n" + ci.Note)
			}
			continue
		}
		byDate[date] = len(h.CheckIns)
		h.CheckIns = append(h.CheckIns, ci)
	}
	if bad > 0 {
		row.warn("%d log %s without a readable date skipped", bad, plural(bad, "entry", "entries"))
	}
	return row, reminder, true
}

// tickTickFrequency is the habit's rule: a calendar rule as written ("every
// day", "every mon, wed"), else a target per week or month on every day, else
// every day with a warning.
func tickTickFrequency(row *Row, freq string) string {
	f := strings.ToLower(strings.TrimSpace(freq))
	if f == "" || f == "daily" {
		return "every day"
	}
	if r, err := recurrence.Parse(f); err == nil && !r.AfterCompletion() {
		if c, err := recurrence.Canonicalize(f); err == nil {
			return c
		}
	}
	m := tickTickPerRe.FindStringSubmatch(f)
	if e := tickTickEveryRe.FindStringSubmatch(f); e != nil {
		m = []string{e[0], e[2], e[1]}
	}
	if m != nil {
		n, _ := strconv.Atoi(m[1])
		limit := 7
		if m[2] == "month" {
			limit = 31
		}
		if n >= 1 && n <= limit {
			row.Habit.Target, row.Habit.Period = n, m[2]
			return "every day"
		}
	}
	row.warn("frequency %q not understood; imported as every day", freq)
	return "every day"
}

// tickTickLogDate reads a log date: "2024-04-08" (or with slashes), or an
// Excel date serial when the cell holds a number.
func tickTickLogDate(s string) (string, bool) {
	s = strings.TrimSpace(s)
	if len(s) >= 10 {
		d := strings.ReplaceAll(s[:10], "/", "-")
		if t, err := time.Parse(time.DateOnly, d); err == nil && t.Year() >= 1970 && t.Year() <= 9999 {
			return d, true
		}
	}
	if f, err := strconv.ParseFloat(s, 64); err == nil && f >= 25569 && f < 2958466 {
		return excelTime(f).Format(time.DateOnly), true
	}
	return "", false
}

// excelTime is an Excel serial (days since 1899-12-30, the 1900 date system)
// as a wall time in UTC.
func excelTime(f float64) time.Time {
	return time.Date(1899, 12, 30, 0, 0, 0, 0, time.UTC).Add(time.Duration(math.Round(f*86400)) * time.Second)
}

// tickTickLogTime is when a check-in was logged: the date at the log's time
// ("20:32", or an Excel day fraction) in the import's time zone; noon when
// the time is missing.
func tickTickLogTime(date, clock string, loc *time.Location) int64 {
	d, _ := time.ParseInLocation(time.DateOnly, date, loc)
	h, m := 12, 0
	if mm := tickTickTimeRe.FindStringSubmatch(strings.TrimSpace(clock)); mm != nil {
		hh, _ := strconv.Atoi(mm[1])
		mi, _ := strconv.Atoi(mm[2])
		if hh < 24 && mi < 60 {
			h, m = hh, mi
		}
	} else if f, err := strconv.ParseFloat(strings.TrimSpace(clock), 64); err == nil && f >= 0 && f < 1 {
		t := excelTime(f)
		h, m = t.Hour(), t.Minute()
	}
	return time.Date(d.Year(), d.Month(), d.Day(), h, m, 0, 0, loc).UnixMilli()
}

// tickTickLogNote is a check-in's note: the mood, then the log text.
func tickTickLogNote(mood, log string) string {
	var parts []string
	if mood != "" {
		parts = append(parts, fmt.Sprintf("Mood: %s", mood))
	}
	if log != "" {
		parts = append(parts, log)
	}
	return clip(strings.Join(parts, "\n\n"), 2000)
}
