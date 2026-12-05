package calsync

import (
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/calsync/calsynctest"
)

// TestChosenCalendarColorSticks (GitHub issue #2180): a colour the person
// chose wins over the provider's on every cycle, forgetting it brings the
// provider's back, and a calendar the provider gives no colour gets a palette
// colour instead of grey.
func TestChosenCalendarColorSticks(t *testing.T) {
	h := newHarness(t)
	h.srv.AddCalendar("family", &calsynctest.Calendar{Name: "Family", Color: "#FF0000"})
	h.srv.AddCalendar("plain", &calsynctest.Calendar{Name: "Plain"})
	c := h.connect(false)
	family, plain := h.srv.CalendarURL("family"), h.srv.CalendarURL("plain")
	reads := []string{family, plain}
	if _, err := h.w.Store.Update(h.ctx, "alice", c.ID, Patch{ReadURLs: &reads}); err != nil {
		t.Fatal(err)
	}
	colorOf := func(name string) string {
		t.Helper()
		managed, err := h.w.Feeds.Managed(h.ctx, "alice")
		if err != nil {
			t.Fatal(err)
		}
		for _, m := range managed {
			if m.Name == "Fake · "+name {
				return m.Color
			}
		}
		t.Fatalf("no managed calendar %q in %+v", name, managed)
		return ""
	}
	h.cycle(h.conn(c.ID))
	if got := colorOf("Family"); got != "#FF0000" {
		t.Fatalf("provider colour = %q", got)
	}
	if got := colorOf("Plain"); got != FallbackColor(plain) || got == "" {
		t.Fatalf("no provider colour gives %q, want the palette's %q", got, FallbackColor(plain))
	}
	if err := h.w.Store.SetCalendarColors(h.ctx, c.ID, map[string]string{family: "#3b82f6"}); err != nil {
		t.Fatal(err)
	}
	h.cycle(h.conn(c.ID))
	h.cycle(h.conn(c.ID))
	if got := colorOf("Family"); got != "#3b82f6" {
		t.Fatalf("chosen colour after two cycles = %q", got)
	}
	if err := h.w.Store.SetCalendarColors(h.ctx, c.ID, map[string]string{family: ""}); err != nil {
		t.Fatal(err)
	}
	h.cycle(h.conn(c.ID))
	if got := colorOf("Family"); got != "#FF0000" {
		t.Fatalf("forgotten choice = %q, want the provider's again", got)
	}
}
