package rules

import (
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func v2Title(stamp int64) json.RawMessage {
	body := binary.BigEndian.AppendUint64(nil, uint64(stamp))
	body = append(body, []byte(strings.Repeat("d", 32))...)
	b, _ := json.Marshal("enc:v2:" + base64.RawURLEncoding.EncodeToString(body))
	return b
}

// Task 4.6: a device run's sealed value whose stamp would not win is refused
// before anything is written, with the field's current timestamp, and the run
// still waits; sealed again past it, the commit goes through.
func TestDeviceRunCommitStaleStamp(t *testing.T) {
	h, d := deviceHarness(t)
	cur := h.sync.ServerTSAt(h.clock.UnixMilli())
	if _, err := h.sync.ApplyStrict(h.ctx, "alice", []opsync.Op{
		{ID: "s1", Entity: "task", EntityID: "t9", Field: "title", Value: v2Title(cur), TS: cur, Device: "phone"},
		{ID: "s2", Entity: "task", EntityID: "t9", Field: "created_at", Value: json.RawMessage(`1`), TS: cur, Device: "phone"},
	}); err != nil {
		t.Fatal(err)
	}
	h.routine("alice", "g", "Groceries", `{"kind":"manual"}`, "", groceries)
	res := h.runNow("alice", "g", "", false)
	run := d.sent[0].RunID
	commit := func(stamp int64) DeviceCommit {
		return DeviceCommit{Steps: []StepRecord{{StepID: "a", Kind: "create_tasks", Status: StepOK, Items: 1}}, Outcome: OutcomeApplied,
			Changes: []DeviceChange{{Entity: "task", ID: "t9", Fields: map[string]json.RawMessage{"title": v2Title(stamp)}}}}
	}
	_, err := h.e.CommitDeviceRun(h.ctx, "alice", run, "sess-laptop", commit(cur-1000))
	var stale *StaleCiphertextError
	if !errors.As(err, &stale) || stale.CurrentTs != cur {
		t.Fatalf("stale commit: %v (run %+v)", err, res.Run)
	}
	if e, _ := h.sync.Get(h.ctx, "alice", "task", "t9"); string(e["title"]) != string(v2Title(cur)) {
		t.Fatalf("written: %s", e["title"])
	}
	done, err := h.e.CommitDeviceRun(h.ctx, "alice", run, "sess-laptop", commit(cur+1))
	if err != nil || done.Run.Outcome != OutcomeApplied {
		t.Fatalf("second commit: %+v %v", done.Run, err)
	}
	if e, _ := h.sync.Get(h.ctx, "alice", "task", "t9"); string(e["title"]) != string(v2Title(cur+1)) {
		t.Fatalf("after: %s", e["title"])
	}
}
