package zoned

import (
	"encoding/json"
	"testing"
	"time"
)

func due(date, clock string) *Due {
	d := &Due{Date: date}
	if clock != "" {
		d.Time = &clock
	}
	return d
}

func TestAtTimeOffset(t *testing.T) {
	for _, c := range []struct {
		name   string
		offset int64
		new    *Due
		want   int64
	}{
		{"a time is given to the due", 300, due("2027-01-02", "10:00"), 240},
		{"the date moves", 300, due("2027-01-05", ""), 300},
		{"the due time changes again", 240, due("2027-01-02", "16:30"), -150},
		{"the day before stays the day before", -1140, due("2027-01-02", "08:00"), -1080},
		{"the day after stays the day after", 1740, due("2027-01-02", "20:00"), 1080},
		{"typed at the due's own time", 0, due("2027-01-02", "11:00"), 180},
	} {
		if got := AtTimeOffset(c.offset, 840, c.new); got != c.want {
			t.Errorf("%s: got %d, want %d", c.name, got, c.want)
		}
	}
}

func TestKeptOffset(t *testing.T) {
	loc := time.FixedZone("", 7200)
	fire := func(h, m int) json.RawMessage {
		raw, _ := json.Marshal(time.Date(2027, 1, 2, h, m, 0, 0, loc).UnixMilli())
		return raw
	}
	at := json.RawMessage(`"14:00"`)
	if got, ok := KeptOffset("relative", at, fire(14, 0), json.RawMessage("300"), due("2027-01-02", "10:00"), loc); !ok || string(got) != "240" {
		t.Errorf("typed time: %s %v", got, ok)
	}
	if _, ok := KeptOffset("relative", at, fire(15, 0), json.RawMessage("360"), due("2027-01-02", "10:00"), loc); ok {
		t.Error("moved by an app without at_time: left as it is")
	}
	if _, ok := KeptOffset("relative", json.RawMessage("null"), fire(14, 0), json.RawMessage("300"), due("2027-01-02", "10:00"), loc); ok {
		t.Error("no at_time: follows the due")
	}
	if got, ok := KeptOffset("relative", at, json.RawMessage("null"), json.RawMessage("300"), due("2027-01-02", "10:00"), loc); !ok || string(got) != "240" {
		t.Errorf("no fire_at (due was cleared): %s %v", got, ok)
	}
	if _, ok := KeptOffset("relative", at, fire(14, 0), json.RawMessage("300"), nil, loc); ok {
		t.Error("no due: nothing to count from")
	}
}
