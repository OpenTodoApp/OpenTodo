package sync

import (
	"context"
	"slices"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/notify"
)

// shared-list-alerts (task 1.2): a member who follows a shared project hears
// about the tasks someone else changed there, once per batch.

type listSink struct{ events []notify.ListChanged }

func (s *listSink) Assigned(context.Context, notify.Assigned) {}
func (s *listSink) ListChanged(_ context.Context, e notify.ListChanged) {
	s.events = append(s.events, e)
}

func TestListChangesReachFollowersOnly(t *testing.T) {
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	f.add("alice", "carol", RoleViewer)
	rec := &listSink{}
	f.s.AddSink(rec)
	// Off by default: nobody follows yet.
	f.apply("alice", "A", f.op("task", "t1", "title", `"Oat milk"`))
	if len(rec.events) != 0 {
		t.Fatalf("nobody follows: %+v", rec.events)
	}
	f.apply("bob", "B", f.op("project_prefs", "p", "notify_changes", `true`))
	f.apply("carol", "C", f.op("project_prefs", "p", "notify_changes", `true`))
	// Alice changes two tasks and adds one in one batch: one event per follower.
	f.apply("alice", "A", f.op("task", "t1", "title", `"Milk"`), f.op("task", "t2", "completed_at", `5000`),
		f.op("task", "t3", "title", `"Eggs"`), f.op("task", "t3", "project_id", `"p"`))
	if len(rec.events) != 2 {
		t.Fatalf("events = %+v", rec.events)
	}
	var got []string
	for _, e := range rec.events {
		got = append(got, e.RecipientID)
		if e.ProjectID != "p" || e.ProjectName != "Home" || e.ActorID != "alice" || e.ActorName != "alice" ||
			!slices.Equal(e.TaskIDs, []string{"t1", "t2", "t3"}) || !slices.Equal(e.TaskTitles, []string{"Milk", "Bread", "Eggs"}) {
			t.Fatalf("event = %+v", e)
		}
	}
	slices.Sort(got)
	if !slices.Equal(got, []string{"bob", "carol"}) {
		t.Fatalf("recipients = %v", got)
	}
	// Bob's own change tells Carol, never Bob.
	rec.events = nil
	f.apply("bob", "B", f.op("task", "t1", "title", `"Whole milk"`))
	if len(rec.events) != 1 || rec.events[0].RecipientID != "carol" {
		t.Fatalf("own change: %+v", rec.events)
	}
	// Turned off: Bob is told nothing more.
	rec.events = nil
	f.apply("bob", "B", f.op("project_prefs", "p", "notify_changes", `false`))
	f.apply("carol", "C", f.op("project_prefs", "p", "notify_changes", `false`))
	f.apply("alice", "A", f.op("task", "t1", "title", `"Milk"`))
	if len(rec.events) != 0 {
		t.Fatalf("switched off: %+v", rec.events)
	}
}

func TestListChangesSkipArrangementAndCountComments(t *testing.T) {
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	rec := &listSink{}
	f.s.AddSink(rec)
	f.apply("bob", "B", f.op("project_prefs", "p", "notify_changes", `true`))
	// A drag and a nest only place tasks.
	f.apply("alice", "A", f.op("task", "t1", "position", `3`), f.op("task", "t2", "parent_id", `"t1"`))
	if len(rec.events) != 0 {
		t.Fatalf("arrangement: %+v", rec.events)
	}
	// A comment counts for its task; editing it later does not.
	f.apply("alice", "A", f.op("comment", "c1", "task_id", `"t2"`), f.op("comment", "c1", "body", `"Brown bread?"`), f.op("comment", "c1", "author_id", `"alice"`),
		f.op("comment", "c1", "created_at", `6000`))
	if len(rec.events) != 1 || !slices.Equal(rec.events[0].TaskIDs, []string{"t2"}) {
		t.Fatalf("comment: %+v", rec.events)
	}
	f.apply("alice", "A", f.op("comment", "c1", "body", `"Brown bread, please"`), f.op("comment", "c1", "edited_at", `7000`))
	if len(rec.events) != 1 {
		t.Fatalf("comment edit: %+v", rec.events)
	}
}

func TestListChangesNotForLeftMembersOrPersonalProjects(t *testing.T) {
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	rec := &listSink{}
	f.s.AddSink(rec)
	f.apply("bob", "B", f.op("project_prefs", "p", "notify_changes", `true`))
	if _, err := f.s.RemoveMember(f.ctx, "alice", "p", "bob"); err != nil {
		t.Fatal(err)
	}
	f.apply("alice", "A", f.op("task", "t1", "title", `"Milk"`))
	// Alice's own project is in her personal scope: nothing to tell anyone.
	f.apply("alice", "A", f.op("project_prefs", "secret", "notify_changes", `true`))
	f.apply("alice", "A", f.op("task", "d1", "title", `"Dear diary"`), f.op("task", "d1", "project_id", `"secret"`))
	if len(rec.events) != 0 {
		t.Fatalf("events = %+v", rec.events)
	}
}

func TestListChangesNotForDeletedProject(t *testing.T) {
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	rec := &listSink{}
	f.s.AddSink(rec)
	f.apply("bob", "B", f.op("project_prefs", "p", "notify_changes", `true`))
	f.apply("alice", "A", f.op("project", "p", "deleted_at", `9000`), f.op("task", "t1", "deleted_at", `9000`))
	if len(rec.events) != 0 {
		t.Fatalf("deleted project: %+v", rec.events)
	}
}
