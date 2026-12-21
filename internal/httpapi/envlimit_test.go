package httpapi

import "testing"

func TestEnvPositiveInt(t *testing.T) {
	t.Setenv("OPENTODO_ATTACHMENT_UPLOADS_PER_HOUR", "1000")
	if got := envPositiveInt("OPENTODO_ATTACHMENT_UPLOADS_PER_HOUR", 120); got != 1000 {
		t.Fatalf("env limit = %d, want 1000", got)
	}
	for _, bad := range []string{"0", "-5", "many", ""} {
		t.Setenv("OPENTODO_ATTACHMENT_UPLOADS_PER_HOUR", bad)
		if got := envPositiveInt("OPENTODO_ATTACHMENT_UPLOADS_PER_HOUR", 120); got != 120 {
			t.Fatalf("%q: env limit = %d, want the default 120", bad, got)
		}
	}
}
