package agenttools

import (
	"context"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/relay"
)

// staleRelay plays a device whose clock is far behind: it stamps its v2
// envelopes at 1, or past `after` when the server asks again.
type staleRelay struct{ asked [][]relay.Item }

func v2At(stamp int64, fill string) string {
	body := binary.BigEndian.AppendUint64(nil, uint64(stamp))
	body = append(body, []byte(strings.Repeat(fill, 32))...)
	return "enc:v2:" + base64.RawURLEncoding.EncodeToString(body)
}

func (s *staleRelay) Do(_ context.Context, _ relay.Op, items []relay.Item, _ relay.Call) ([]relay.Result, error) {
	s.asked = append(s.asked, items)
	out := make([]relay.Result, len(items))
	for i, it := range items {
		out[i] = relay.Result{Value: v2At(max(1, it.After+1), "s")}
	}
	return out, nil
}

// Task 4.6: a relayed write whose stamp would not win is sealed again by the
// device past the field's current timestamp, once, and then stored.
func TestRelayedWriteRetriesStale(t *testing.T) {
	f := newFixture(t)
	f.task("u1", "t1", "Plant tomatoes", nil)
	fr := &staleRelay{}
	c := agent("u1")
	c.Encrypted, c.Relay = true, fr
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "t1", "title": "Plant peppers"}}})
	if len(fr.asked) != 2 || fr.asked[0][0].After != 0 || fr.asked[1][0].After <= 1 {
		t.Fatalf("device asked %+v", fr.asked)
	}
	var stored string
	_ = json.Unmarshal(f.get("u1", "t1")["title"], &stored)
	if stamp, ok := e2ee.Stamp(stored); !ok || stamp != fr.asked[1][0].After+1 {
		t.Fatalf("stored title %q", stored)
	}
}
