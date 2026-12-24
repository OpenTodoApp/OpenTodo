package importer

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// TickTick's habit export (OpenSpec change ticktick-habits-import). The
// fixture testdata/ticktick-habits/Habits.xlsx is synthetic: built by
// tickTickHabitsWorkbook below from the layout a TickTick user posted in
// issue #2699 (one sheet per habit: the basic information in A1, the date
// range in A2, the log from row 3). UPDATE_XLSX_FIXTURE=1 rewrites it.

const habitsFixture = "testdata/ticktick-habits/Habits.xlsx"

// testSheet is one sheet: its rows of cells from column A; a cell that starts
// with "=n:" is written as a number.
type testSheet struct {
	name string
	rows [][]string
}

func tickTickInfo(lines ...string) string { return "Basic Information\n" + strings.Join(lines, "\n") }

func tickTickHabitsSheets() []testSheet {
	header := []string{"Date", "Time", "Status", "Total check-ins", "Mood", "Habit Log"}
	return []testSheet{
		{"Read", [][]string{
			{tickTickInfo("Habit Name: Read", "Quote: One page is enough", "Habit Status: ARCHIVED", "Goal: 1 Count/day", "Section: Night", "Reminder: 20:00 ", "Frequency: every day")},
			{"Date:2024-03-29~2024-04-08"},
			header,
			{"2024-04-08", "20:32", "Completed", "=n:1", "happy", "Finished the chapter"},
			{"2024-04-07", "08:34", "Completed", "=n:1"},
			{"2024-03-30", "13:22", "Completed", "=n:1"},
			{"2024-03-29", "00:48", "Uncompleted", "=n:0"},
		}},
		{"Walk", [][]string{
			{tickTickInfo("Habit Name: Walk", "Quote: ", "Habit Status: NORMAL", "Goal: 1 Count/day", "Section: Other section", "Reminder: ", "Frequency: every day")},
			{"Date:2026-12-04~2026-12-07"},
			header,
			{"2026-12-07", "09:10", "Completed", "=n:1"},
			{"2026-12-06", "21:34", "Completed", "=n:2"},
			{"2026-12-04", "16:59", "Completed", "=n:1"},
		}},
		{"Water", [][]string{
			{tickTickInfo("Habit Name: Water", "Habit Status: NORMAL", "Goal: 8 Glass/day", "Reminder: ", "Frequency: 3 days per week")},
			{"Date:2026-12-05~2026-12-06"},
			header,
			{"2026-12-06", "22:00", "Completed", "=n:8", "", "Hot day"},
			{"2026-12-05", "21:00", "Uncompleted", "=n:5"},
		}},
	}
}

// buildXLSX writes sheets as an .xlsx workbook the way Excel lays one out:
// text in the shared string table, numbers inline, A1 merged across the
// table's width.
func buildXLSX(t testing.TB, sheets []testSheet) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	put := func(name, body string) {
		w, err := zw.CreateHeader(&zip.FileHeader{Name: name, Method: zip.Deflate, Modified: time.Date(2026, 12, 7, 0, 0, 0, 0, time.UTC)})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := w.Write([]byte(xml.Header + body)); err != nil {
			t.Fatal(err)
		}
	}
	esc := func(s string) string {
		var b bytes.Buffer
		_ = xml.EscapeText(&b, []byte(s))
		return b.String()
	}
	var shared []string
	index := map[string]int{}
	var types, wbSheets, rels strings.Builder
	for i, sh := range sheets {
		var rows strings.Builder
		for r, cells := range sh.rows {
			fmt.Fprintf(&rows, `<row r="%d">`, r+1)
			for c, v := range cells {
				if v == "" {
					continue
				}
				ref := fmt.Sprintf("%c%d", 'A'+c, r+1)
				if n, ok := strings.CutPrefix(v, "=n:"); ok {
					fmt.Fprintf(&rows, `<c r="%s"><v>%s</v></c>`, ref, n)
					continue
				}
				j, ok := index[v]
				if !ok {
					j = len(shared)
					index[v] = j
					shared = append(shared, v)
				}
				fmt.Fprintf(&rows, `<c r="%s" t="s"><v>%d</v></c>`, ref, j)
			}
			rows.WriteString(`</row>`)
		}
		put(fmt.Sprintf("xl/worksheets/sheet%d.xml", i+1),
			`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>`+rows.String()+
				`</sheetData><mergeCells count="1"><mergeCell ref="A1:F1"/></mergeCells></worksheet>`)
		fmt.Fprintf(&types, `<Override PartName="/xl/worksheets/sheet%d.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`, i+1)
		fmt.Fprintf(&wbSheets, `<sheet name="%s" sheetId="%d" r:id="rId%d"/>`, esc(sh.name), i+1, i+1)
		fmt.Fprintf(&rels, `<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet%d.xml"/>`, i+1, i+1)
	}
	put("[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`+types.String()+`</Types>`)
	put("_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`)
	put("xl/workbook.xml", `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>`+wbSheets.String()+`</sheets></workbook>`)
	fmt.Fprintf(&rels, `<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>`, len(sheets)+1)
	put("xl/_rels/workbook.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`+rels.String()+`</Relationships>`)
	var sst strings.Builder
	for _, s := range shared {
		fmt.Fprintf(&sst, `<si><t xml:space="preserve">%s</t></si>`, esc(s))
	}
	put("xl/sharedStrings.xml", fmt.Sprintf(`<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="%d" uniqueCount="%d">`, len(shared), len(shared))+sst.String()+`</sst>`)
	if err := zw.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

// The committed fixture is what the builder writes.
func TestTickTickHabitsFixture(t *testing.T) {
	want := buildXLSX(t, tickTickHabitsSheets())
	if os.Getenv("UPDATE_XLSX_FIXTURE") == "1" {
		if err := os.WriteFile(habitsFixture, want, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	got, err := os.ReadFile(habitsFixture)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, want) {
		t.Fatalf("%s is stale: run UPDATE_XLSX_FIXTURE=1 go test ./internal/importer -run TestTickTickHabitsFixture", habitsFixture)
	}
}

func TestTickTickHabitsParse(t *testing.T) {
	data, err := os.ReadFile(habitsFixture)
	if err != nil {
		t.Fatal(err)
	}
	p := parse(t, data, Options{TimeZone: "Europe/Rome"})
	if p.Format != tickTickHabitsFormat || len(p.Rows) != 3 {
		t.Fatalf("format %s, %d rows", p.Format, len(p.Rows))
	}
	read := p.Rows[0]
	if read.Title != "Read" || read.Description != "One page is enough" || read.Recurrence != "every day" || !read.Habit.Graduated || read.Habit.Amount != 0 {
		t.Fatalf("Read: %+v %+v", read, read.Habit)
	}
	if len(read.Habit.CheckIns) != 4 || !read.Habit.CheckIns[0].Done || read.Habit.CheckIns[0].Note != "Mood: happy\n\nFinished the chapter" {
		t.Fatalf("Read check-ins %+v", read.Habit.CheckIns)
	}
	rome, _ := time.LoadLocation("Europe/Rome")
	if at := read.Habit.CheckIns[0].At; at != time.Date(2024, 4, 8, 20, 32, 0, 0, rome).UnixMilli() {
		t.Errorf("logged at %d", at)
	}
	if last := read.Habit.CheckIns[3]; last.Date != "2024-03-29" || !last.Skipped || last.Done {
		t.Errorf("uncompleted day %+v", last)
	}
	water := p.Rows[2].Habit
	if water.Amount != 8 || water.Unit != "Glass" || water.Target != 3 || water.Period != "week" {
		t.Fatalf("Water %+v", water)
	}
	if partial := water.CheckIns[1]; partial.Done || partial.Skipped || partial.Count != 5 {
		t.Errorf("partial day %+v", partial)
	}
	if len(p.Notes) != 1 || !strings.Contains(p.Notes[0], "reminders") {
		t.Errorf("notes %v", p.Notes)
	}
	if DetectedFormat(data, 1<<20) != tickTickHabitsFormat {
		t.Errorf("detected %q", DetectedFormat(data, 1<<20))
	}
}

func TestTickTickHabitsImport(t *testing.T) {
	h := newHarness(t)
	h.fixedNow(time.Date(2026, 12, 7, 15, 0, 0, 0, time.UTC))
	data, err := os.ReadFile(habitsFixture)
	if err != nil {
		t.Fatal(err)
	}
	job := h.run(string(data), Options{})
	if job.Status != StatusDone || job.Totals.Create != 3 || job.Totals.Error != 0 {
		t.Fatalf("job %+v", job)
	}
	tasks := h.list("task", false)
	series := map[string]opsync.Entity{}
	for _, e := range tasks {
		if habits.IsHabit(e) {
			series[e.String("title")] = e
		}
	}
	if len(series) != 3 {
		t.Fatalf("habits %v", series)
	}
	walk, read, water := series["Walk"], series["Read"], series["Water"]
	// Today is logged, so the habit is next due tomorrow.
	if d := habitDueOf(walk); d != "2026-12-08" || walk.String("recurrence") != "every day" {
		t.Errorf("Walk due %s rule %s", d, walk.String("recurrence"))
	}
	if !habits.IsGraduated(read) || opsync.IsNull(read["habit_graduated_at"]) {
		t.Errorf("Read not graduated: %s", read["habit_graduated_at"])
	}
	if water.Number("habit_amount") != 8 || water.String("habit_unit") != "Glass" || water.Number("habit_target") != 3 || water.String("habit_period") != "week" {
		t.Errorf("Water %v", water)
	}
	stats := habits.Compute(walk.String("id"), walk, tasks, "2026-12-07")
	if stats.Current != 2 {
		t.Errorf("Walk streak %+v", stats)
	}
	days := habits.Days(read.String("id"), read, tasks, "2024-03-29", "2024-04-08", "2026-12-07")
	states := map[string]string{}
	for _, d := range days {
		states[d.Date] = d.State
	}
	if states["2024-04-08"] != habits.Done || states["2024-03-29"] != habits.Skipped || states["2024-04-01"] != habits.Missed {
		t.Errorf("Read days %v", states)
	}
	rec := findEntity(tasks, opsync.OccurrenceID(read.String("id"), "2024-04-08"))
	if rec == nil || rec.String("description") != "Mood: happy\n\nFinished the chapter" {
		t.Errorf("record %v", rec)
	}
	tallies := h.list(KindHabitTally, false)
	if len(tallies) != 2 {
		t.Fatalf("tallies %v", tallies)
	}
	amounts := habits.AmountsOf(map[string]bool{water.String("id"): true}, tallies)
	if amounts["2026-12-06"] != 8 || amounts["2026-12-05"] != 5 {
		t.Errorf("amounts %v", amounts)
	}
	if findEntity(tasks, opsync.OccurrenceID(water.String("id"), "2026-12-05")) != nil {
		t.Errorf("a partial day has no record")
	}

	// Importing again skips every habit; undo removes them with their log.
	plan, err := h.svc.Preview(context.Background(), h.uid, data, Options{})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Totals.Skip != 3 || plan.Totals.Create != 0 {
		t.Errorf("re-preview %+v", plan.Totals)
	}
	if _, err := h.svc.Undo(context.Background(), h.uid, job.ID); err != nil {
		t.Fatal(err)
	}
	if n := len(h.list("task", false)); n != 0 {
		t.Errorf("%d tasks after undo", n)
	}
	if n := len(h.list(KindHabitTally, false)); n != 0 {
		t.Errorf("%d tallies after undo", n)
	}
}

func habitDueOf(e opsync.Entity) string {
	var d Due
	_ = json.Unmarshal(e["due"], &d)
	return d.Date
}

func findEntity(list []opsync.Entity, id string) opsync.Entity {
	for _, e := range list {
		if e.String("id") == id {
			return e
		}
	}
	return nil
}

// A workbook that is not TickTick's habit export, a crafted cell and a format
// chosen against the file are refused or bounded, never a panic.
func TestTickTickHabitsUntrusted(t *testing.T) {
	other := buildXLSX(t, []testSheet{{"Budget", [][]string{{"Item", "Cost"}, {"Rent", "=n:900"}}}})
	if _, err := parseWith(t, other, nil); err == nil || !strings.Contains(err.Error(), "no habit sheets") {
		t.Errorf("other workbook: %v", err)
	}
	data, _ := os.ReadFile(habitsFixture)
	if _, err := parseWith(t, data, func(o *Options) { o.Format = "ticktick-csv" }); err == nil || !strings.Contains(err.Error(), "Excel workbook") {
		t.Errorf("wrong format: %v", err)
	}
	if _, err := parseWith(t, []byte("Date,Time\n"), func(o *Options) { o.Format = tickTickHabitsFormat }); err == nil {
		t.Errorf("a CSV read as habits")
	}
	long := strings.Repeat("é", xlsxMaxCell)
	wide := buildXLSX(t, []testSheet{{"X", [][]string{
		{tickTickInfo("Habit Name: " + long)},
		{"Date", "Time", "Status"},
		{"=n:46000", "=n:0.5", "Completed"},
	}}})
	p, err := parseWith(t, wide, nil)
	if err != nil {
		t.Fatal(err)
	}
	if r := p.Rows[0]; len(r.Title) > xlsxMaxCell || r.Habit.CheckIns[0].Date != "2025-12-09" {
		t.Errorf("title %d bytes, check-ins %+v", len(r.Title), r.Habit.CheckIns)
	}
	if c, ok := xlsxColumn("XFD1"); !ok || c != 16383 {
		t.Errorf("XFD1 → %d", c)
	}
}

// TickTick's own spellings from a real export (#3574): a target written
// "every week 3 days", several reminder times, a custom count unit and a
// "null" quote.
func TestTickTickHabitsExportSpellings(t *testing.T) {
	sheet := func(info string) xlsxSheet {
		return xlsxSheet{Name: "H", Rows: []xlsxRow{{N: 1, Cells: []string{"Basic Information\n" + info}}}}
	}
	for _, c := range []struct {
		info, rule, period string
		target             int
		amount             float64
		unit, quote        string
		reminder           bool
	}{
		{"Habit Name: A\nQuote: \nHabit Status: NORMAL\nGoal: 1 Count/day\nReminder: \nFrequency: every week 3 days", "every day", "week", 3, 0, "", "", false},
		{"Habit Name: B\nQuote: null\nGoal: 1 Count/day\nReminder: 10:30 12:30 \nFrequency: every 5 days", "every 5 days", "", 0, 0, "", "", true},
		{"Habit Name: C\nQuote: null\nGoal: 4 click/day\nReminder: 10:30 \nFrequency: every day", "every day", "", 0, 4, "click", "", true},
		{"Habit Name: D\nQuote: Keep going\nFrequency: every month 10 days", "every day", "month", 10, 0, "", "Keep going", false},
	} {
		row, reminder, ok := tickTickHabitSheet(sheet(c.info), time.UTC)
		if !ok || row.Err != "" {
			t.Fatalf("%q: ok %v, %+v", c.info, ok, row)
		}
		h := row.Habit
		if row.Recurrence != c.rule || h.Period != c.period || h.Target != c.target || h.Amount != c.amount || h.Unit != c.unit || row.Description != c.quote || reminder != c.reminder || len(row.Warnings) != 0 {
			t.Errorf("%q: rule %q target %d/%q amount %v %q quote %q reminder %v warnings %v", c.info, row.Recurrence, h.Target, h.Period, h.Amount, h.Unit, row.Description, reminder, row.Warnings)
		}
	}
}
