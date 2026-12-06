package httpapi

import (
	"strings"
	"testing"
)

// TestQuickAddChipFollowsTimeFormat (OpenSpec change
// quick-add-chip-time-format): a due chip writes its time on the account's
// clock; the parsed field stays "HH:MM".
func TestQuickAddChipFollowsTimeFormat(t *testing.T) {
	for _, c := range []struct{ in, format, want string }{
		{"21:00", "12h", "9:00 PM"},
		{"00:05", "12h", "12:05 AM"},
		{"12:30", "12h", "12:30 PM"},
		{"09:00", "12h", "9:00 AM"},
		{"21:00", "24h", "21:00"},
		{"21:00", "system", "21:00"},
		{"21:00", "", "21:00"},
		{"7:00", "12h", "7:00"},
	} {
		if got := clockText(c.in, c.format); got != c.want {
			t.Errorf("clockText(%q, %q) = %q, want %q", c.in, c.format, got, c.want)
		}
	}
	e := ownerEnv(t)
	e.syncOps("devA", rop("tf", "user_prefs", "me", "time_format", "12h", 1))
	c := e.bearerClient()
	resp, out := c.do("POST", parsePath, parseBody("Do the thing tomorrow 9pm"), bearer(e.token("full"))...)
	c.mustStatus(resp, 200, out)
	if d := out["fields"].(map[string]any)["due"].(map[string]any); d["time"] != "21:00" {
		t.Fatalf("due = %v, want the stored time 21:00", d)
	}
	due := ""
	for _, raw := range out["chips"].([]any) {
		if ch := raw.(map[string]any); ch["kind"] == "due" {
			due = ch["text"].(string)
		}
	}
	if !strings.HasSuffix(due, " 9:00 PM") {
		t.Fatalf("due chip = %q, want it to end in 9:00 PM", due)
	}
}
