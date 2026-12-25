package notify

import (
	"context"
	"encoding/json"
	"slices"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/store/storetest"
)

// shared-list-alerts (task 1.3): the bell keeps one unread entry per list and
// adds later changes to it; once read, the next change starts a new entry.
func TestInAppGroupsListChangesWhileUnread(t *testing.T) {
	ctx := context.Background()
	db, err := storetest.OpenDir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(`INSERT INTO users(id,email,password_hash,created_at) VALUES('ana','a@example.com','h',1)`); err != nil {
		t.Fatal(err)
	}
	n := NewInApp(db, nil)
	clock := time.UnixMilli(1_790_000_000_000)
	n.now = func() time.Time { clock = clock.Add(time.Second); return clock }
	emit := func(actor, name, project string, tasks ...string) {
		Multi{nil, Nop{}, n}.ListChanged(ctx, ListChanged{RecipientID: "ana", ProjectID: project, ProjectName: "Groceries",
			ActorID: actor, ActorName: name, TaskIDs: tasks, At: 1})
	}
	alerts := func() ([]Notification, []ListAlert) {
		t.Helper()
		list, _, err := n.List(ctx, "ana")
		if err != nil {
			t.Fatal(err)
		}
		var out []ListAlert
		for _, x := range list {
			var a ListAlert
			if err := json.Unmarshal(x.Payload, &a); err != nil || x.Kind != KindListChanged {
				t.Fatalf("notification %+v: %v", x, err)
			}
			out = append(out, a)
		}
		return list, out
	}
	emit("ben", "Ben", "p", "t1", "t2")
	emit("carla", "Carla", "p", "t2", "t3")
	emit("ben", "Ben", "other", "x1")
	list, got := alerts()
	if len(got) != 2 {
		t.Fatalf("entries = %+v", got)
	}
	g := got[1] // "other" is newer
	if g.ProjectID != "p" || g.Count != 3 || !slices.Equal(g.TaskIDs, []string{"t1", "t2", "t3"}) ||
		!slices.Equal(g.ActorNames, []string{"Carla", "Ben"}) || !slices.Equal(g.Actors, []string{"carla", "ben"}) {
		t.Fatalf("grouped = %+v", g)
	}
	// Ben again moves to the front and adds nothing twice.
	emit("ben", "Ben", "p", "t1")
	if _, got = alerts(); got[0].ProjectID != "p" || !slices.Equal(got[0].ActorNames, []string{"Ben", "Carla"}) || got[0].Count != 3 {
		t.Fatalf("again = %+v", got)
	}
	// Read: the next change starts a new entry.
	for _, x := range list {
		if err := n.MarkRead(ctx, "ana", x.ID); err != nil {
			t.Fatal(err)
		}
	}
	emit("ben", "Ben", "p", "t4")
	if _, got = alerts(); len(got) != 3 || got[0].Count != 1 || got[0].TaskIDs[0] != "t4" {
		t.Fatalf("after read = %+v", got)
	}
	if _, unread, _ := n.List(ctx, "ana"); unread != 1 {
		t.Fatalf("unread = %d", unread)
	}
}

func TestListAlertBounds(t *testing.T) {
	var a ListAlert
	for i := range 60 {
		a = a.merge(ListChanged{ProjectID: "p", ActorID: string(rune('a' + i%8)), ActorName: "x", TaskIDs: []string{string(rune(1000 + i))}})
	}
	if a.Count != maxListTasks || len(a.TaskIDs) != maxListTasks || len(a.Actors) != maxListActors || len(a.ActorNames) != maxListActors {
		t.Fatalf("bounds: count %d tasks %d actors %d", a.Count, len(a.TaskIDs), len(a.Actors))
	}
}
