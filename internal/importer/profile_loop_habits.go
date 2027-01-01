package importer

import (
	"bytes"
	"encoding/csv"
	"fmt"
	"io"
	"math"
	"path"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/origin"
)

// Loop Habit Tracker's export (issue #4051): the ZIP from Loop's Settings,
// "Export as CSV". Habits.csv lists the habits (position, name, type,
// question, description, frequency as a numerator over a denominator of days,
// unit and target of an amount habit, archived); each habit's folder, named
// with its position ("001 Read/"), holds Checkmarks.csv with one line per
// known day: Date, Value (YES_MANUAL, YES_AUTO, SKIP, NO, UNKNOWN, or an
// amount in thousandths) and Notes. Older exports name the frequency columns
// NumRepetitions and Interval and write the values as numbers.

const loopHabitsFormat = "loop-habits"

type loopHabitsProfile struct{}

func (loopHabitsProfile) Name() string { return loopHabitsFormat }
func (loopHabitsProfile) Description() string {
	return "Loop Habit Tracker: the ZIP from Settings, Export as CSV"
}

// Detect never claims a single file: the export is recognised as a ZIP by its
// Habits.csv (loopHabitsIndex).
func (loopHabitsProfile) Detect([]byte) bool { return false }

func (loopHabitsProfile) Read(io.Reader, Options) (*Parsed, error) {
	return nil, &FileError{"Loop Habit Tracker's export is a ZIP: upload the file from Settings, Export as CSV"}
}

// Loop's check-in values (its Entry constants), as words and as numbers.
const (
	loopNo        = 0
	loopYesAuto   = 1
	loopYesManual = 2
	loopSkip      = 3
)

// loopHabitsIndex is the archive's Habits.csv, when its header is Loop's.
func loopHabitsIndex(entries []archiveEntry) (archiveEntry, bool) {
	for _, e := range entries {
		if path.Base(e.name) != "Habits.csv" || strings.Count(e.name, "/") > 1 {
			continue
		}
		head := bytes.TrimPrefix(e.data, []byte("\xef\xbb\xbf"))
		if bytes.HasPrefix(head, []byte("Position,Name,")) {
			return e, true
		}
	}
	return archiveEntry{}, false
}

// parseLoopArchive reads every habit of the index with its check-ins.
func parseLoopArchive(index archiveEntry, entries []archiveEntry, opts Options) (*Parsed, error) {
	if opts.Format != "" && opts.Format != loopHabitsFormat {
		return nil, &FileError{fmt.Sprintf("format %s does not match the archive (a Loop Habit Tracker export)", opts.Format)}
	}
	rows, err := loopCSV(index.data)
	if err != nil || len(rows) == 0 {
		return nil, &FileError{"Habits.csv could not be read"}
	}
	if len(rows) > MaxRows {
		return nil, ErrTooManyRows
	}
	col := loopColumns(rows[0])
	root := path.Dir(index.name)
	// Each habit's Checkmarks.csv, by the position its folder starts with.
	marks := map[string][]byte{}
	for _, e := range entries {
		dir := path.Dir(e.name)
		if path.Base(e.name) != "Checkmarks.csv" || path.Dir(dir) != root {
			continue
		}
		if pos, _, ok := strings.Cut(path.Base(dir), " "); ok {
			marks[pos] = e.data
		}
	}
	out := &Parsed{Format: loopHabitsFormat}
	logs := 0
	for i, r := range rows[1:] {
		row := loopHabit(r, col, i+2, marks, opts.Location())
		if row.Habit != nil {
			logs += len(row.Habit.CheckIns)
		}
		if logs > MaxRows {
			return nil, ErrTooManyRows
		}
		out.Rows = append(out.Rows, row)
	}
	if len(out.Rows) == 0 {
		return nil, &FileError{"Habits.csv lists no habits"}
	}
	out.Notes = append(out.Notes, "Habit reminders and colours are not in Loop's CSV export, so they are not imported")
	return out, nil
}

func loopCSV(data []byte) ([][]string, error) {
	r := csv.NewReader(bytes.NewReader(bytes.TrimPrefix(data, []byte("\xef\xbb\xbf"))))
	r.FieldsPerRecord = -1
	r.LazyQuotes = true
	return r.ReadAll()
}

func loopColumns(header []string) map[string]int {
	col := map[string]int{}
	for i, h := range header {
		col[strings.ToLower(strings.TrimSpace(h))] = i
	}
	return col
}

func loopCell(r []string, col map[string]int, names ...string) string {
	for _, n := range names {
		if i, ok := col[n]; ok && i < len(r) {
			return strings.TrimSpace(r[i])
		}
	}
	return ""
}

// loopHabit is one line of Habits.csv as a habit row with its check-ins.
func loopHabit(r []string, col map[string]int, line int, marks map[string][]byte, loc *time.Location) Row {
	name := clip(loopCell(r, col, "name"), 500)
	pos := loopCell(r, col, "position")
	row := Row{Line: line, Kind: KindTask, Title: name, SourceID: "loop-habit:" + pos + ":" + name}
	if name == "" {
		row.fail("habit name is required")
		return row
	}
	row.Description = clip(firstNonEmpty(loopCell(r, col, "description"), loopCell(r, col, "question")), 2000)
	if o := (origin.Origin{Kind: origin.KindImport, Provider: "loop", ID: clip("habit:"+pos, origin.MaxID)}); o.Validate() == nil {
		row.Origin = &o
	}
	h := &Habit{Graduated: strings.EqualFold(loopCell(r, col, "archived?"), "true")}
	row.Habit = h
	num, _ := strconv.Atoi(loopCell(r, col, "frequencynumerator", "numrepetitions"))
	den, _ := strconv.Atoi(loopCell(r, col, "frequencydenominator", "interval"))
	row.Recurrence = loopFrequency(&row, num, den)
	numeric := strings.EqualFold(loopCell(r, col, "type"), "NUMERICAL")
	if numeric {
		target, err := strconv.ParseFloat(loopCell(r, col, "target value"), 64)
		if err != nil || math.IsNaN(target) || target <= 0 || target > 1e6 {
			target = 1
		}
		h.Amount, h.Unit = target, clip(loopCell(r, col, "unit"), 40)
		if strings.EqualFold(loopCell(r, col, "target type"), "AT_MOST") {
			row.warn("the goal is at most %s; imported as a goal to reach", strconv.FormatFloat(target, 'f', -1, 64))
		}
		if den > 1 {
			// An amount over a week or a month has no OpenTodo twin: the
			// amounts of each day come in, with the goal as one day's.
			h.Target, h.Period = 0, ""
			row.Recurrence = "every day"
			row.warn("the goal of %s every %d days is imported as a goal for each day", strconv.FormatFloat(target, 'f', -1, 64), den)
		}
	}
	data, ok := marks[pos]
	if !ok {
		return row
	}
	// Read once: a Habits.csv that repeats a position can't make the same file be parsed again per line.
	delete(marks, pos)
	lines, err := loopCSV(data)
	if err != nil || len(lines) == 0 {
		row.warn("its check-ins could not be read")
		return row
	}
	c := loopColumns(lines[0])
	seen := map[string]bool{}
	bad, lostNotes := 0, 0
	for _, l := range lines[1:] {
		date, ok := loopDate(loopCell(l, c, "date"))
		if !ok {
			bad++
			continue
		}
		if seen[date] {
			continue
		}
		seen[date] = true
		ci := CheckIn{Date: date, At: tickTickLogTime(date, "", loc), Note: clip(loopCell(l, c, "notes"), 2000)}
		value := loopCell(l, c, "value")
		if numeric {
			ci.Count, ci.Skipped = loopAmount(value)
			ci.Done = ci.Count >= h.Amount
		} else {
			switch loopState(value) {
			case loopYesManual:
				ci.Done = true
			case loopSkip:
				ci.Skipped = true
			}
		}
		if !ci.Done && !ci.Skipped && ci.Count == 0 {
			// No, automatic or unknown: no check-in, as in OpenTodo.
			if ci.Note != "" {
				lostNotes++
			}
			continue
		}
		h.CheckIns = append(h.CheckIns, ci)
	}
	if bad > 0 {
		row.warn("%d check-in %s without a readable date skipped", bad, plural(bad, "line", "lines"))
	}
	if lostNotes > 0 {
		row.warn("%d %s on days without a check-in not imported", lostNotes, plural(lostNotes, "note", "notes"))
	}
	return row
}

// loopFrequency is the habit's rule from Loop's frequency, num times every
// den days: every day, every N days, or every day with a target per week or
// month.
func loopFrequency(row *Row, num, den int) string {
	switch {
	case num <= 0 || den <= 0 || num >= den:
		if num <= 0 || den <= 0 {
			row.warn("frequency not understood; imported as every day")
		}
		return "every day"
	case num == 1 && den < 7:
		return fmt.Sprintf("every %d days", den)
	case den == 7:
		row.Habit.Target, row.Habit.Period = num, "week"
		return "every day"
	case den >= 28 && den <= 31 && num <= 31:
		row.Habit.Target, row.Habit.Period = num, "month"
		return "every day"
	case num == 1 && den <= 365:
		return fmt.Sprintf("every %d days", den)
	}
	row.warn("frequency %d times in %d days not understood; imported as every day", num, den)
	return "every day"
}

// loopDate reads Loop's 2024-04-08.
func loopDate(s string) (string, bool) {
	t, err := time.Parse(time.DateOnly, s)
	if err != nil || t.Year() < 1970 || t.Year() > 9999 {
		return "", false
	}
	return s, true
}

// loopState is a yes-or-no day's value, in words or as Loop's number; -1 for
// unknown.
func loopState(v string) int {
	switch strings.ToUpper(v) {
	case "YES_MANUAL", "2":
		return loopYesManual
	case "YES_AUTO", "1":
		return loopYesAuto
	case "SKIP", "3":
		return loopSkip
	case "NO", "0":
		return loopNo
	}
	return -1
}

// loopAmount is an amount day's value: Loop keeps thousandths ("8000" is 8).
func loopAmount(v string) (count float64, skipped bool) {
	switch strings.ToUpper(v) {
	case "SKIP":
		return 0, true
	case "NO", "UNKNOWN", "YES_AUTO", "YES_MANUAL", "":
		return 0, false
	}
	n, err := strconv.ParseFloat(v, 64)
	if err != nil || math.IsNaN(n) || math.IsInf(n, 0) || n <= 0 {
		return 0, false
	}
	return min(n/1000, 1e6), false
}
