package sync

import (
	"encoding/json"
	"errors"
	"os"
	"slices"
	"strings"
	"testing"
)

// Several assignees on one task (OpenSpec change multiple-assignees).

func TestCoAssigneesAreCheckedAtReceipt(t *testing.T) {
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	f.add("alice", "carol", RoleEditor)
	if res := f.apply("alice", "A", f.op("task", "t1", "assignee_id", `"bob"`), f.op("task", "t1", "co_assignees", `["carol","alice"]`)); len(res.Rejected) != 0 {
		t.Fatalf("rejected %v", rejectedIDs(res))
	}
	if got := f.field("carol", "task", "t1", "co_assignees"); got != `["carol","alice"]` {
		t.Fatalf("carol sees %s", got)
	}
	bad := f.op("task", "t1", "co_assignees", `["carol","mallory"]`)
	res := f.apply("bob", "B", bad)
	if !slices.Equal(rejectedIDs(res), []string{bad.ID + ":" + ReasonNotAMember}) {
		t.Fatalf("rejected = %v", rejectedIDs(res))
	}
	if len(res.Restore) != 1 || string(res.Restore[0].Value) != `["carol","alice"]` {
		t.Fatalf("restore = %+v", res.Restore)
	}
	// An older client that writes only assignee_id leaves the others.
	f.apply("bob", "B", f.op("task", "t1", "assignee_id", `"alice"`))
	if got := f.field("alice", "task", "t1", "co_assignees"); got != `["carol","alice"]` {
		t.Fatalf("co_assignees after an assignee change = %s", got)
	}
	many := make([]string, MaxCoAssignees+1)
	for i := range many {
		many[i] = strings.Repeat("u", i+1)
	}
	if err := Validate(op("d", "task", "t1", "co_assignees", string(JSONOf(many)), 1, "A")); !errors.Is(err, ErrInvalidOp) {
		t.Fatalf("too many: %v", err)
	}
}

func TestCoAssigneeNotifications(t *testing.T) {
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	f.add("alice", "carol", RoleEditor)
	rec := &recordingSink{s: f.s}
	f.s.AddSink(rec)
	f.apply("alice", "A", f.op("task", "t1", "assignee_id", `"bob"`), f.op("task", "t1", "co_assignees", `["carol","alice"]`))
	got := []string{}
	for _, e := range rec.events {
		got = append(got, e.AssigneeID)
	}
	if !slices.Equal(got, []string{"bob", "carol"}) {
		t.Fatalf("notified %v", got)
	}
	// Swapping who is first assigns nobody new.
	f.apply("alice", "A", f.op("task", "t1", "assignee_id", `"carol"`), f.op("task", "t1", "co_assignees", `["bob"]`))
	if len(rec.events) != 2 {
		t.Fatalf("swap notified %+v", rec.events[2:])
	}
}

func TestDepartureOfAssigneeHandsToCoAssignee(t *testing.T) {
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	f.add("alice", "carol", RoleEditor)
	f.apply("alice", "A",
		f.op("task", "t1", "assignee_id", `"bob"`), f.op("task", "t1", "co_assignees", `["carol","alice"]`),
		f.op("task", "t2", "assignee_id", `"alice"`), f.op("task", "t2", "co_assignees", `["bob"]`),
	)
	if _, err := f.s.RemoveMember(f.ctx, "alice", "p", "bob"); err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct{ task, field, want string }{
		{"t1", "assignee_id", `"carol"`}, {"t1", "co_assignees", `["alice"]`},
		{"t2", "assignee_id", `"alice"`}, {"t2", "co_assignees", `[]`},
	} {
		if got := f.field("alice", "task", c.task, c.field); got != c.want {
			t.Fatalf("%s %s = %s, want %s", c.task, c.field, got, c.want)
		}
	}
}

func TestTaskPeopleVectors(t *testing.T) {
	raw, err := os.ReadFile("../../web/src/lib/people.vectors.json")
	if err != nil {
		t.Fatal(err)
	}
	var v struct {
		People []struct {
			Assignee json.RawMessage `json:"assignee_id"`
			Co       json.RawMessage `json:"co_assignees"`
			Want     []string        `json:"want"`
		} `json:"people"`
		OthersOnly []struct {
			Assignee json.RawMessage `json:"assignee_id"`
			Co       json.RawMessage `json:"co_assignees"`
			Me       string          `json:"me"`
			Want     bool            `json:"want"`
		} `json:"othersOnly"`
	}
	if err := json.Unmarshal(raw, &v); err != nil {
		t.Fatal(err)
	}
	for _, c := range v.People {
		if got := TaskPeople(c.Assignee, c.Co); !slices.Equal(got, c.Want) && len(got)+len(c.Want) > 0 {
			t.Fatalf("%s %s = %v, want %v", c.Assignee, c.Co, got, c.Want)
		}
	}
	for _, c := range v.OthersOnly {
		row := Entity{"assignee_id": c.Assignee, "co_assignees": c.Co}
		if got := AssignedToOthersOnly(row, c.Me); got != c.Want {
			t.Fatalf("%s %s me=%s = %v", c.Assignee, c.Co, c.Me, got)
		}
	}
}
