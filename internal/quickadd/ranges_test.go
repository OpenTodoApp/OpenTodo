package quickadd

import (
	"reflect"
	"testing"
)

// TestTimeRangeMarks: a time range is one span that both the time and the
// estimate marks point at (quick-add-time-ranges D1).
func TestTimeRangeMarks(t *testing.T) {
	line := "Exam 6:25 pm - 9 PM"
	r, marks := ParseMarked(line, Context{Today: "2026-10-09", Now: "10:00", Languages: []string{"en"}})
	if r.Due == nil || r.Due.Time != "18:25" || r.EstimateMinutes != 155 || r.Title != "Exam" {
		t.Fatalf("got %+v", r)
	}
	span := Span{Start: 5, End: 19, Text: "6:25 pm - 9 PM"}
	want := []Mark{{"time", span}, {"estimate", span}}
	if !reflect.DeepEqual(marks, want) {
		t.Fatalf("marks %+v, want %+v", marks, want)
	}
}
