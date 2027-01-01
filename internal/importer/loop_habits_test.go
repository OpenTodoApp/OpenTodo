package importer

import (
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/habits"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Loop Habit Tracker's CSV export (#4051). The files are synthetic, laid out
// as Loop's HabitsCSVExporter writes them: Habits.csv, then per habit a folder
// named with its position holding Scores.csv and Checkmarks.csv, and the
// all-habits Scores.csv and Checkmarks.csv at the root.
func loopExport(t *testing.T) []byte {
	t.Helper()
	return zipOf(t, map[string]string{
		"Habits.csv": "Position,Name,Type,Question,Description,FrequencyNumerator,FrequencyDenominator,Color,Unit,Target Type,Target Value,Archived?,Category\n" +
			"001,Walk,YES_NO,Did you walk today?,,1,1,#4CAF50,,,,false,\n" +
			"002,Gym,YES_NO,Did you go?,Legs and back,3,7,#F44336,,,,false,\n" +
			"003,Water,NUMERICAL,How many glasses?,,1,1,#2196F3,glasses,AT_LEAST,8.0,false,\n" +
			"004,\"Read, slowly\",YES_NO,,,1,1,#9C27B0,,,,true,\n",
		"001 Walk/Checkmarks.csv":        "Date,Value,Notes\n2026-12-07,YES_MANUAL,\n2026-12-06,YES_MANUAL,Rainy\n2026-12-05,SKIP,\n2026-12-04,NO,Too tired\n2026-12-03,YES_AUTO,\n",
		"001 Walk/Scores.csv":            "Date,Score\n2026-12-07,0.1000\n",
		"002 Gym/Checkmarks.csv":         "Date,Value,Notes\n2026-12-07,YES_MANUAL,\n2026-12-06,YES_AUTO,\n",
		"003 Water/Checkmarks.csv":       "Date,Value,Notes\n2026-12-07,8000,\n2026-12-06,5000,Hot day\n2026-12-05,UNKNOWN,\n",
		"004 Read slowly/Checkmarks.csv": "Date,Value,Notes\n2024-04-08,2,\n2024-04-07,0,\n",
		"Checkmarks.csv":                 "Date,Walk,Gym,Water,\"Read, slowly\",\n2026-12-07,YES_MANUAL,YES_MANUAL,8000,UNKNOWN,\n",
		"Scores.csv":                     "Date,Walk,Gym,Water,\"Read, slowly\",\n2026-12-07,0.1,0.1,0.1,0.1,\n",
	})
}

func TestLoopHabitsParse(t *testing.T) {
	data := loopExport(t)
	if f := DetectedFormat(data, 1<<20); f != loopHabitsFormat {
		t.Fatalf("detected %q", f)
	}
	p, err := parseWith(t, data, nil)
	if err != nil {
		t.Fatal(err)
	}
	if p.Format != loopHabitsFormat || len(p.Rows) != 4 {
		t.Fatalf("format %s, %d rows", p.Format, len(p.Rows))
	}
	walk, gym, water, read := p.Rows[0], p.Rows[1], p.Rows[2], p.Rows[3]
	if walk.Title != "Walk" || walk.Description != "Did you walk today?" || walk.Recurrence != "every day" || walk.Origin == nil || walk.Origin.Provider != "loop" {
		t.Errorf("Walk %+v", walk)
	}
	// Done and skipped days come in; no, automatic and unknown days do not, and
	// a note on such a day is named.
	if ci := walk.Habit.CheckIns; len(ci) != 3 || !ci[0].Done || ci[1].Note != "Rainy" || !ci[2].Skipped {
		t.Errorf("Walk check-ins %+v", ci)
	}
	if len(walk.Warnings) != 1 || !strings.Contains(walk.Warnings[0], "1 note") {
		t.Errorf("Walk warnings %v", walk.Warnings)
	}
	if gym.Description != "Legs and back" || gym.Habit.Target != 3 || gym.Habit.Period != "week" || len(gym.Habit.CheckIns) != 1 {
		t.Errorf("Gym %+v %+v", gym, gym.Habit)
	}
	w := water.Habit
	if w.Amount != 8 || w.Unit != "glasses" || len(w.CheckIns) != 2 || !w.CheckIns[0].Done || w.CheckIns[1].Done || w.CheckIns[1].Count != 5 || w.CheckIns[1].Note != "Hot day" {
		t.Errorf("Water %+v", w)
	}
	if read.Title != "Read, slowly" || !read.Habit.Graduated || len(read.Habit.CheckIns) != 1 || !read.Habit.CheckIns[0].Done {
		t.Errorf("Read %+v %+v", read, read.Habit)
	}
	if len(p.Notes) != 1 || !strings.Contains(p.Notes[0], "reminders") {
		t.Errorf("notes %v", p.Notes)
	}
}

func TestLoopHabitsFrequencies(t *testing.T) {
	for _, c := range []struct {
		num, den int
		rule     string
		target   int
		period   string
		warned   bool
	}{
		{1, 1, "every day", 0, "", false},
		{1, 2, "every 2 days", 0, "", false},
		{1, 7, "every day", 1, "week", false},
		{5, 7, "every day", 5, "week", false},
		{2, 30, "every day", 2, "month", false},
		{1, 14, "every 14 days", 0, "", false},
		{2, 3, "every day", 0, "", true},
		{0, 0, "every day", 0, "", true},
	} {
		row := Row{Habit: &Habit{}}
		if got := loopFrequency(&row, c.num, c.den); got != c.rule || row.Habit.Target != c.target || row.Habit.Period != c.period || (len(row.Warnings) > 0) != c.warned {
			t.Errorf("%d/%d: %q %d %q %v", c.num, c.den, got, row.Habit.Target, row.Habit.Period, row.Warnings)
		}
	}
}

func TestLoopHabitsImport(t *testing.T) {
	h := newHarness(t)
	h.fixedNow(time.Date(2026, 12, 7, 15, 0, 0, 0, time.UTC))
	job := h.run(string(loopExport(t)), Options{})
	if job.Status != StatusDone || job.Totals.Create != 4 || job.Totals.Error != 0 {
		t.Fatalf("job %+v", job)
	}
	tasks := h.list("task", false)
	series := map[string]opsync.Entity{}
	for _, e := range tasks {
		if habits.IsHabit(e) {
			series[e.String("title")] = e
		}
	}
	walk := series["Walk"]
	if walk == nil || habitDueOf(walk) != "2026-12-08" {
		t.Fatalf("Walk %v", walk)
	}
	if !habits.IsGraduated(series["Read, slowly"]) {
		t.Errorf("Read not graduated")
	}
	days := habits.Days(walk.String("id"), walk, tasks, "2026-12-04", "2026-12-07", "2026-12-07")
	states := map[string]string{}
	for _, d := range days {
		states[d.Date] = d.State
	}
	if states["2026-12-07"] != habits.Done || states["2026-12-05"] != habits.Skipped || states["2026-12-04"] == habits.Done {
		t.Errorf("Walk days %v", states)
	}
	water := series["Water"]
	amounts := habits.AmountsOf(map[string]bool{water.String("id"): true}, h.list(KindHabitTally, false))
	if amounts["2026-12-07"] != 8 || amounts["2026-12-06"] != 5 {
		t.Errorf("amounts %v", amounts)
	}
	// Again: every habit is skipped.
	plan, err := h.svc.Preview(t.Context(), h.uid, loopExport(t), Options{})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Totals.Skip != 4 || plan.Totals.Create != 0 {
		t.Errorf("re-preview %+v", plan.Totals)
	}
}

// A crafted export is bounded and refused cleanly, never a panic.
func TestLoopHabitsUntrusted(t *testing.T) {
	bad := zipOf(t, map[string]string{
		"Habits.csv":              "Position,Name\n001,\n002,\"unterminated\n",
		"001 /Checkmarks.csv":     "Date,Value\nnot a date,YES_MANUAL\n9999999-01-01,2\n",
		"../002 x/Checkmarks.csv": "Date,Value\n2026-01-01,1e400\n",
	})
	p, err := parseWith(t, bad, nil)
	if err != nil {
		if !strings.Contains(err.Error(), "..") && !strings.Contains(strings.ToLower(err.Error()), "habits") {
			t.Fatalf("unexpected %v", err)
		}
		return
	}
	for _, r := range p.Rows {
		if r.Title == "" && r.Err == "" {
			t.Errorf("a habit without a name was not refused: %+v", r)
		}
	}
	if _, err := parseWith(t, loopExport(t), func(o *Options) { o.Format = "ticktick-habits" }); err == nil {
		t.Errorf("a Loop export read as TickTick habits")
	}
	if got, skipped := loopAmount("1e400"); got != 0 || skipped {
		t.Errorf("overflowing amount %v", got)
	}
}

// A position repeated in Habits.csv reads its Checkmarks.csv once: the second
// habit gets no check-ins, so one file can't be parsed again for every line.
func TestLoopHabitsRepeatedPosition(t *testing.T) {
	data := zipOf(t, map[string]string{
		"Habits.csv":              "Position,Name,Type,FrequencyNumerator,FrequencyDenominator\n001,Walk,YES_NO,1,1\n001,Walk again,YES_NO,1,1\n",
		"001 Walk/Checkmarks.csv": "Date,Value,Notes\n2026-12-07,YES_MANUAL,\n",
	})
	p, err := parseWith(t, data, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(p.Rows) != 2 || len(p.Rows[0].Habit.CheckIns) != 1 || len(p.Rows[1].Habit.CheckIns) != 0 {
		t.Fatalf("rows %+v", p.Rows)
	}
}
