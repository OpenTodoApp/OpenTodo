package cli

import (
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/e2ee/crypt"
)

// OpenSpec change e2ee-rollback, task 4.2: ot's REST and MCP writers seal
// with a stamp that would not win (this machine's clock an hour behind), the
// server answers stale_ciphertext with currentTs, and ot seals the value
// again with currentTs + 1 and sends it once more.

// behindClock turns on v2 sealing with a clock an hour behind the server's.
func behindClock(t *testing.T) {
	t.Helper()
	prevV2, prevNow := sealV2, stampNow
	sealV2 = true
	stampNow = func() int64 { return time.Now().Add(-time.Hour).UnixMilli() }
	t.Cleanup(func() { sealV2, stampNow = prevV2, prevNow })
}

func count(log []string, req string) int {
	n := 0
	for _, r := range log {
		if r == req {
			n++
		}
	}
	return n
}

// checkStamped checks that stored is a v2 envelope of want, stamped after since.
func checkStamped(t *testing.T, dek []byte, entity, id, field, stored, want string, since int64) {
	t.Helper()
	stamp, ok := e2ee.Stamp(stored)
	if !ok || stamp < since {
		t.Fatalf("%s.%s stored %q: stamp %d, want v2 after %d", entity, field, stored, stamp, since)
	}
	if pt, err := crypt.Open(dek, entity, id, field, stored); err != nil || pt != want {
		t.Fatalf("%s.%s opens to %q, %v", entity, field, pt, err)
	}
}

func TestNotesRetriesStale(t *testing.T) {
	h := newHarness(t)
	h.login()
	dek := seqBytes(0x40, 32)
	h.encrypted(1, dek)
	h.seedSealedNotes(dek)
	h.mustRun("encryption", "unlock", "--passphrase-file", h.passphraseFile())
	behindClock(t)

	since := time.Now().Add(-time.Minute).UnixMilli()
	h.requestLog()
	h.mustRun("task", "note", "8c2a", "--set", "New plan")
	if n := count(h.requestLog(), "PATCH /api/v1/tasks/8c2a0001"); n != 2 {
		t.Fatalf("PATCH sent %d times, want the refused one and its retry", n)
	}
	checkStamped(t, dek, "task", "8c2a0001", "description", h.task("8c2a0001")["description"].(string), "New plan", since)

	h.mustRun("notes", "edit", "Passport", "--body", "Renew in June")
	checkStamped(t, dek, "note", "pass0001", "description", h.note("pass0001")["description"].(string), "Renew in June", since)
}

func TestMCPDecryptRetriesStale(t *testing.T) {
	h := newHarness(t)
	h.env["OPENTODO_URL"] = h.srv.URL
	h.env["OPENTODO_TOKEN"] = h.agentToken()
	dek := seqBytes(0x40, 32)
	h.encrypted(1, dek)
	h.put("task", "t1", map[string]any{"title": h.seal(dek, "task", "t1", "title", "Plant tomatoes")})
	h.mustRun("encryption", "unlock", "--passphrase-file", h.passphraseFile())
	behindClock(t)

	since := time.Now().Add(-time.Minute).UnixMilli()
	h.requestLog()
	code, lines, errb := h.bridge([]string{"--decrypt"},
		toolCall("update_tasks", map[string]any{"updates": []any{map[string]any{"id": "t1", "title": "Plant peppers"}}}))
	if code != 0 || len(lines) != 1 {
		t.Fatalf("bridge: %d %v %s", code, lines, errb)
	}
	structured(t, lines[0])
	if n := count(h.requestLog(), "POST /mcp"); n < 2 {
		t.Fatalf("tools/call sent %d times, want the refused one and its retry", n)
	}
	stored := h.task("t1")["title"].(string)
	checkStamped(t, dek, "task", "t1", "title", stored, "Plant peppers", since)
	if strings.Contains(stored, "enc:v1:") {
		t.Fatalf("title %q", stored)
	}
}

// A currentTs far ahead of this machine's clock is not followed: the server
// would refuse the stamp as clock_skew, and an honest one never sends it.
func TestResealIgnoresFarFutureCurrentTs(t *testing.T) {
	prev := sealV2
	sealV2 = true
	t.Cleanup(func() { sealV2 = prev })
	s := newStamper(seqBytes(0x40, 32))
	v, err := s.seal("task", "t1", "title", "Plant peppers")
	if err != nil {
		t.Fatal(err)
	}
	msg := []byte(`{"title":"` + v + `"}`)
	if _, found, err := s.reseal(msg, time.Now().Add(time.Hour).UnixMilli()); err != nil || found {
		t.Fatalf("resealed for a currentTs an hour ahead: %v %v", found, err)
	}
	again, found, err := s.reseal(msg, time.Now().UnixMilli())
	if err != nil || !found || strings.Contains(string(again), v) {
		t.Fatalf("reseal: %v %v %s", found, err, again)
	}
}
