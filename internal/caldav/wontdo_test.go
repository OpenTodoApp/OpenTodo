package caldav

import (
	"strings"
	"testing"
)

// OpenSpec change wont-do, design D6: a task closed as won't do is served
// with STATUS:CANCELLED, and STATUS:CANCELLED comes in as won't do.
func TestWontDoStatus(t *testing.T) {
	at := int64(1798372800000)
	out := string(Encode(Task{UID: "u", Priority: 4, CompletedAt: &at, Skipped: true}))
	if !strings.Contains(out, "\r\nSTATUS:CANCELLED\r\n") || !strings.Contains(out, "\r\nCOMPLETED:") || strings.Contains(out, "PERCENT-COMPLETE") {
		t.Fatalf("won't do served: %s", out)
	}
	if out = string(Encode(Task{UID: "u", Priority: 4, CompletedAt: &at})); !strings.Contains(out, "\r\nSTATUS:COMPLETED\r\n") {
		t.Fatalf("done served: %s", out)
	}
	in, _ := Decode(vtodo("STATUS:CANCELLED"))
	if !in.Completed || !in.Cancelled {
		t.Fatalf("cancelled decoded: %+v", in)
	}
	in, _ = Decode(vtodo("STATUS:COMPLETED"))
	if !in.Completed || in.Cancelled {
		t.Fatalf("completed decoded: %+v", in)
	}
	in, _ = Decode(vtodo("STATUS:NEEDS-ACTION"))
	if in.Completed || in.Cancelled {
		t.Fatalf("open decoded: %+v", in)
	}
}
