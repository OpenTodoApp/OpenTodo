package sync

import (
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/activity"
)

// TitleOps reads titles only from scopes the reader can read
// (OpenSpec change activity-title-then, design D4).
func TestTitleOpsOnlyFromReadableScopes(t *testing.T) {
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	f.apply("bob", "B", f.op("task", "t1", "title", `"Whole milk"`))
	f.apply("alice", "A", f.op("task", "inbox", "title", `"Still private"`))

	titles := func(user string) map[string][]string {
		t.Helper()
		got, err := f.s.TitleOps(f.ctx, user, []string{"t1", "inbox", "nope"})
		if err != nil {
			t.Fatal(err)
		}
		out := map[string][]string{}
		for id, ops := range got {
			for _, op := range ops {
				out[id] = append(out[id], activity.TitleThen(activity.Event{Entity: "comment", TS: op.TS}, ops))
			}
		}
		return out
	}
	alice, bob, carol := titles("alice"), titles("bob"), titles("carol")
	if got := bob["t1"]; len(got) != 2 || got[0] != "Milk" || got[1] != "Whole milk" {
		t.Fatalf("bob t1 = %v", bob)
	}
	if _, ok := bob["inbox"]; ok {
		t.Fatalf("bob reads alice's personal titles: %v", bob)
	}
	if got := alice["inbox"]; len(got) != 2 || got[1] != "Still private" {
		t.Fatalf("alice inbox = %v", alice)
	}
	if len(carol) != 0 {
		t.Fatalf("carol = %v", carol)
	}
	if got, err := f.s.TitleOps(f.ctx, "bob", nil); err != nil || len(got) != 0 {
		t.Fatalf("no ids = %v, %v", got, err)
	}
}
