package agenttools

import "testing"

func TestEnvLimit(t *testing.T) {
	t.Setenv("OPENTODO_WRITE_PER_MINUTE", "7")
	if got := envLimit("OPENTODO_WRITE_PER_MINUTE", 30); got != 7 {
		t.Fatalf("env limit = %d, want 7", got)
	}
	t.Setenv("OPENTODO_WRITE_PER_MINUTE", "nope")
	if got := envLimit("OPENTODO_WRITE_PER_MINUTE", 30); got != 30 {
		t.Fatalf("invalid env limit = %d, want the default 30", got)
	}
	t.Setenv("OPENTODO_WRITE_PER_MINUTE", "")
	if got := envLimit("OPENTODO_WRITE_PER_MINUTE", 30); got != 30 {
		t.Fatalf("empty env limit = %d, want the default 30", got)
	}
}
