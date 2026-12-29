package cli

import (
	"bytes"
	"encoding/json"
	"strings"
	"sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee/crypt"
)

// Content values that ot writes through the REST API and MCP (ot notes, ot
// task note, ot objectives, ot mcp --decrypt) are sealed here (OpenSpec change
// e2ee-rollback, design D3). From the writer release a value is a v2 envelope
// whose stamp becomes the timestamp of the op the server stores. When the
// field's current op is not older than the stamp (this machine's clock is
// behind, or another device wrote a moment ago), the server refuses the write
// with stale_ciphertext and the field's currentTs; ot seals every value of
// that request again with max(now, currentTs + 1) and sends it once more.

// stampNow is the clock ot stamps with; tests move it.
var stampNow = func() int64 { return time.Now().UnixMilli() }

// sealV2 is crypt.WriteV2; tests turn it on before the writer release.
var sealV2 = crypt.WriteV2

// stamper seals content values and remembers what each envelope holds, so
// that a refused request can be sealed again with a later stamp.
type stamper struct {
	key    []byte
	mu     sync.Mutex
	sealed map[string]sealedValue // envelope → its plaintext and binding
}

// maxAheadMs is the server's sync.MaxFutureSkewMs: how far ahead of its
// clock a stamp may be.
const maxAheadMs = 5 * 60 * 1000

type sealedValue struct{ entity, id, field, plaintext string }

func newStamper(key []byte) *stamper {
	return &stamper{key: key, sealed: map[string]sealedValue{}}
}

// seal encrypts one content value stamped now.
func (s *stamper) seal(entity, id, field, plaintext string) (string, error) {
	return s.sealAt(stampNow(), entity, id, field, plaintext)
}

func (s *stamper) sealAt(stamp int64, entity, id, field, plaintext string) (string, error) {
	var v string
	var err error
	if sealV2 {
		v, err = crypt.SealV2(s.key, stamp, entity, id, field, plaintext)
	} else {
		v, err = crypt.Seal(s.key, entity, id, field, plaintext)
	}
	if err != nil {
		return "", err
	}
	s.mu.Lock()
	s.sealed[v] = sealedValue{entity, id, field, plaintext}
	s.mu.Unlock()
	return v, nil
}

// reseal returns msg (a request body or an MCP message, JSON) with every
// envelope this stamper made sealed again with a stamp after currentTs. ok is
// false when msg holds none of them: the refusal is not about a value ot sealed.
// Envelopes are base64url after their prefix, so they appear in JSON unescaped.
func (s *stamper) reseal(msg []byte, currentTs int64) ([]byte, bool, error) {
	stamp := max(stampNow(), currentTs+1)
	if stamp > time.Now().UnixMilli()+maxAheadMs {
		// The server would refuse it as clock_skew: a currentTs this far ahead
		// is not one an honest server keeps, so ot does not follow it.
		return msg, false, nil
	}
	s.mu.Lock()
	found := map[string]sealedValue{}
	for env, sv := range s.sealed {
		if bytes.Contains(msg, []byte(`"`+env+`"`)) {
			found[env] = sv
		}
	}
	s.mu.Unlock()
	if len(found) == 0 {
		return msg, false, nil
	}
	out := string(msg)
	for env, sv := range found {
		v, err := s.sealAt(stamp, sv.entity, sv.id, sv.field, sv.plaintext)
		if err != nil {
			return nil, false, err
		}
		out = strings.ReplaceAll(out, `"`+env+`"`, `"`+v+`"`)
	}
	return []byte(out), true, nil
}

// forget drops what the stamper remembers, once the request that carried its
// values was answered (the MCP bridge runs for a whole session).
func (s *stamper) forget() {
	s.mu.Lock()
	clear(s.sealed)
	s.mu.Unlock()
}

// staleCurrentTs reads currentTs from a REST stale_ciphertext refusal.
func staleCurrentTs(raw []byte) (int64, bool) {
	var env struct {
		Error struct {
			Code      string `json:"code"`
			CurrentTs int64  `json:"currentTs"`
		} `json:"error"`
	}
	if json.Unmarshal(raw, &env) != nil || env.Error.Code != "stale_ciphertext" {
		return 0, false
	}
	return env.Error.CurrentTs, true
}

// mcpStaleCurrentTs reads currentTs from a tools/call result refused with
// stale_ciphertext (agenttools: {"error":"stale_ciphertext","items":[{"currentTs":…}]}).
// With several items it takes the latest, so one retry clears them all.
func mcpStaleCurrentTs(response []byte) (int64, bool) {
	var m struct {
		Result struct {
			IsError           bool `json:"isError"`
			StructuredContent struct {
				Error string `json:"error"`
				Items []struct {
					CurrentTs int64 `json:"currentTs"`
				} `json:"items"`
			} `json:"structuredContent"`
		} `json:"result"`
	}
	if json.Unmarshal(response, &m) != nil || !m.Result.IsError || m.Result.StructuredContent.Error != "stale_ciphertext" {
		return 0, false
	}
	var cur int64
	for _, it := range m.Result.StructuredContent.Items {
		cur = max(cur, it.CurrentTs)
	}
	return cur, true
}
