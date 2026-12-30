package main

import (
	"context"
	"testing"
	"time"
)

// The preview's account is the demo's: the same named projects, views and
// tasks, owned by Alex, with Sam a member of the shared project.
func TestSampleAccount(t *testing.T) {
	s, err := run(context.Background(), t.TempDir(), time.Now())
	if err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{"home", "work", "side", "label:errand", "pr42"} {
		if s.IDs[key] == "" {
			t.Errorf("no id for %q", key)
		}
	}
	if s.Owner == "" || s.Member == "" || s.Owner == s.Member {
		t.Fatalf("accounts: %+v", s)
	}
}

func TestRefusesAnUsedDataDirectory(t *testing.T) {
	dir := t.TempDir()
	if _, err := run(context.Background(), dir, time.Now()); err != nil {
		t.Fatal(err)
	}
	if _, err := run(context.Background(), dir, time.Now()); err == nil {
		t.Fatal("a second run on the same directory should be refused")
	}
}
