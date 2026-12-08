package httpapi

import (
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/quickadd"
)

// TestQuickAddChipFollowsTimeFormat (OpenSpec change
// quick-add-chip-time-format): a due chip writes its time on the account's
// clock; the parsed field stays "HH:MM".
func TestQuickAddChipFollowsTimeFormat(t *testing.T) {
	for _, c := range []struct{ format, lang, want string }{
		{"12h", "de", "9:00 PM"},
		{"24h", "en", "21:00"},
		{"system", "en", "9:00 PM"},
		{"", "en", "9:00 PM"},
		{"system", "de", "21:00"},
	} {
		if got := dueText(&quickadd.Due{Date: "2026-12-05", Time: "21:00"}, c.lang, c.format); !strings.HasSuffix(got, " "+c.want) {
			t.Errorf("dueText(21:00, %q, %q) = %q, want it to end in %q", c.lang, c.format, got, c.want)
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
