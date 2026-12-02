package caldav

import "testing"

func TestSameExtra(t *testing.T) {
	alarm := "BEGIN:VALARM\r\nACTION:AUDIO\r\nTRIGGER:-PT5M\r\nREPEAT:3\r\nEND:VALARM"
	for _, c := range []struct {
		a, b string
		same bool
	}{
		{"", "", true},
		{"X-A:1\r\nX-B:2", "X-B:2\r\nX-A:1", true},
		{"X-A:1\r\n" + alarm, alarm + "\r\nX-A:1", true},
		{alarm, "BEGIN:VALARM\r\nREPEAT:3\r\nTRIGGER:-PT5M\r\nACTION:AUDIO\r\nEND:VALARM", true},
		// A kept alarm's UID is renewed by some clients on every save.
		{"BEGIN:VALARM\r\nUID:k1\r\nX-WR-ALARMUID:k1\r\nACTION:AUDIO\r\nEND:VALARM", "BEGIN:VALARM\r\nACTION:AUDIO\r\nUID:k2\r\nEND:VALARM", true},
		{"UID:k1", "UID:k2", false},
		{"X-A:1\r\nX-B:2", "X-A:1\r\nX-B:3", false},
		{"X-A:1", "X-A:1\r\nX-A:1", false},
		{"X-A:1", "", false},
		// A property moved into or out of a component is a change.
		{"X-A:1\r\n" + alarm, "BEGIN:VALARM\r\nX-A:1\r\nACTION:AUDIO\r\nTRIGGER:-PT5M\r\nREPEAT:3\r\nEND:VALARM", false},
		{"BEGIN:VALARM\r\nX-A:1", "X-A:1\r\nBEGIN:VALARM", false},
	} {
		if got := SameExtra(c.a, c.b); got != c.same {
			t.Errorf("SameExtra(%q, %q) = %v", c.a, c.b, got)
		}
	}
}
