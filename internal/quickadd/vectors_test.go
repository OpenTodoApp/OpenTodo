package quickadd

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"
)

// TestSharedVectors runs web/src/lib/nlp/quickadd.vectors.json, which the web
// parser runs too (quick-add-recurrence D5).
func TestSharedVectors(t *testing.T) {
	raw, err := os.ReadFile("../../web/src/lib/nlp/quickadd.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var file struct {
		Cases []struct {
			Name   string  `json:"name"`
			Line   string  `json:"line"`
			Ctx    Context `json:"ctx"`
			Expect struct {
				Title           string     `json:"title"`
				Due             *Due       `json:"due"`
				ProjectID       *string    `json:"projectId"`
				Labels          []string   `json:"labels"`
				Priority        *int       `json:"priority"`
				EstimateMinutes *int       `json:"estimateMinutes"`
				SpentMinutes    *int       `json:"spentMinutes"`
				Recurrence      *string    `json:"recurrence"`
				Reminders       []Reminder `json:"reminders"`
				Someday         *bool      `json:"someday"`
				// DayPart and Evening are compared when a case states them (day-parts).
				DayPart *string `json:"dayPart"`
				Evening *bool   `json:"evening"`
				// Energy is compared when a case states it (task-energy).
				Energy *string `json:"energy"`
				// Sector is compared when a case states it (time-sectors).
				Sector *string `json:"sector"`
				// Deadline is compared when a case states it (quick-add-by-deadline).
				Deadline *string `json:"deadline"`
				// StartDate and StartTime are compared when a case states the date (quick-add-start).
				StartDate *string `json:"startDate"`
				StartTime *string `json:"startTime"`
				// Links are compared when a case states them (quick-add-links).
				Links *[]string `json:"links"`
				// AssigneeID is compared when a case states it (quick-add-assignee).
				AssigneeID *string `json:"assigneeId"`
			} `json:"expect"`
		} `json:"cases"`
	}
	if err := json.Unmarshal(raw, &file); err != nil {
		t.Fatal(err)
	}
	deref := func(p *string) string {
		if p == nil {
			return ""
		}
		return *p
	}
	num := func(p *int) int {
		if p == nil {
			return 0
		}
		return *p
	}
	for _, c := range file.Cases {
		t.Run(c.Name, func(t *testing.T) {
			got := Parse(c.Line, c.Ctx)
			want := Result{Title: c.Expect.Title, Due: c.Expect.Due, ProjectID: deref(c.Expect.ProjectID), Labels: c.Expect.Labels,
				Priority: num(c.Expect.Priority), EstimateMinutes: num(c.Expect.EstimateMinutes), SpentMinutes: num(c.Expect.SpentMinutes), Recurrence: deref(c.Expect.Recurrence),
				Reminders: c.Expect.Reminders}
			if c.Expect.Someday != nil {
				want.Someday = *c.Expect.Someday
			} else {
				got.Someday = false
			}
			if c.Expect.Deadline != nil {
				want.Deadline = *c.Expect.Deadline
			} else {
				got.Deadline = ""
			}
			if c.Expect.StartDate != nil {
				want.StartDate, want.StartTime = *c.Expect.StartDate, deref(c.Expect.StartTime)
			} else {
				got.StartDate, got.StartTime = "", ""
			}
			if c.Expect.Evening != nil {
				want.Evening, want.DayPart = *c.Expect.Evening, deref(c.Expect.DayPart)
			} else {
				got.Evening, got.DayPart = false, ""
			}
			if c.Expect.Energy != nil {
				want.Energy = *c.Expect.Energy
			} else {
				got.Energy = ""
			}
			if c.Expect.Sector != nil {
				want.Sector = *c.Expect.Sector
			} else {
				got.Sector = ""
			}
			if c.Expect.Links != nil && len(*c.Expect.Links) > 0 {
				want.Links = *c.Expect.Links
			} else if c.Expect.Links == nil {
				got.Links = nil
			}
			if c.Expect.AssigneeID != nil {
				want.AssigneeID = *c.Expect.AssigneeID
			} else {
				got.AssigneeID = ""
			}
			if want.Reminders == nil {
				want.Reminders = []Reminder{}
			}
			if !reflect.DeepEqual(got, want) {
				g, _ := json.Marshal(got)
				w, _ := json.Marshal(want)
				t.Fatalf("\n got  %s\n want %s", g, w)
			}
		})
	}
}

func TestVocabularyLoads(t *testing.T) {
	for _, code := range Bundled {
		v := Vocabularies[code]
		if v == nil || len(v.Weekdays) != 7 || len(v.Months) != 12 || len(v.Every) == 0 || len(v.RemindWords) == 0 {
			t.Fatalf("%s: %+v", code, v)
		}
	}
	if got := ActiveLanguages([]string{"de-CH", "ja", "fr"}); len(got) != 3 || got[0] != "de" || got[2] != "en" {
		t.Fatalf("active = %v", got)
	}
}
