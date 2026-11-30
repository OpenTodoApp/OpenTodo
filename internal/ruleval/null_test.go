package ruleval

import (
	"encoding/json"
	"testing"
)

// isNullIgnoringSpace stays apart from opsync.IsNull (ruleval sits below sync):
// it trims space and reads an empty value as not null.
func TestIsNullIgnoringSpace(t *testing.T) {
	for in, want := range map[string]bool{"null": true, " null\n": true, "": false, `"null"`: false, "nul": false, "{}": false} {
		if got := isNullIgnoringSpace(json.RawMessage(in)); got != want {
			t.Errorf("isNullIgnoringSpace(%q) = %v, want %v", in, got, want)
		}
	}
}
