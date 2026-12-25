package push

import (
	"context"
	"encoding/json"
	"slices"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/notify"
)

// shared-list-alerts (task 1.4): a list's changes for one person become one
// push after the window, on every enabled device, with names and titles only
// for devices that opted in to titles.

func (f *fakePushService) listPayloads(t *testing.T, want int) []ListPayload {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for {
		f.mu.Lock()
		raws := append([]string(nil), f.raws...)
		f.mu.Unlock()
		if len(raws) >= want || time.Now().After(deadline) {
			out := make([]ListPayload, 0, len(raws))
			for _, r := range raws {
				var p ListPayload
				if err := json.Unmarshal([]byte(r), &p); err != nil {
					t.Fatalf("payload %q: %v", r, err)
				}
				out = append(out, p)
			}
			return out
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func TestListChangesBecomeOnePush(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	s.listDelay = 50 * time.Millisecond
	titled, plain := newFakePush(t), newFakePush(t)
	// No per-device category: devices with only the default choices get it.
	if _, _, err := s.Upsert(ctx, "u1", "", titled.input("laptop", true)); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Upsert(ctx, "u1", "", plain.input("phone", false)); err != nil {
		t.Fatal(err)
	}
	ev := func(actor, name string, ids, titles []string) notify.ListChanged {
		return notify.ListChanged{RecipientID: "u1", ProjectID: "p1", ProjectName: "Groceries", ActorID: actor, ActorName: name, TaskIDs: ids, TaskTitles: titles}
	}
	s.ListChanged(ctx, ev("ben", "Ben", []string{"t1", "t2"}, []string{"Milk", "Bread"}))
	s.ListChanged(ctx, ev("carla", "carla@example.com", []string{"t2", "t3"}, []string{"Bread", "Eggs"}))
	s.ListChanged(ctx, ev("ben", "Ben", []string{"t4", "t5", "t6", "t7"}, []string{"Oil", "Salt", "Rice", "Tea"}))
	// Another person's change of the same list is their own window.
	s.ListChanged(ctx, notify.ListChanged{RecipientID: "u2", ProjectID: "p1", ActorID: "ben", ActorName: "Ben", TaskIDs: []string{"t1"}})
	a, b := titled.listPayloads(t, 1), plain.listPayloads(t, 1)
	settle(s)
	if len(a) != 1 || len(b) != 1 {
		t.Fatalf("pushes: titled %+v plain %+v", a, b)
	}
	got := a[0]
	if got.Type != "changes" || got.ProjectID != "p1" || got.ActorName != "Ben" || got.Others != 1 || got.Count != 7 ||
		!slices.Equal(got.TaskIDs, []string{"t1", "t2", "t3", "t4", "t5"}) || got.Title != "Groceries" ||
		!slices.Equal(got.Titles, []string{"Milk", "Bread", "Eggs", "Oil", "Salt"}) {
		t.Fatalf("titled payload = %+v", got)
	}
	if p := b[0]; p.Title != "" || p.Titles != nil || p.Count != 7 || len(p.TaskIDs) != 5 {
		t.Fatalf("plain payload = %+v", p)
	}
	// A change after the push opens a new window.
	s.ListChanged(ctx, ev("carla", "carla@example.com", []string{"t9"}, []string{"Jam"}))
	a = titled.listPayloads(t, 2)
	settle(s)
	if len(a) != 2 || a[1].ActorName != "" || a[1].Others != 0 || a[1].Count != 1 {
		t.Fatalf("second window = %+v", a)
	}
}

func TestListChangesQuietWhileAway(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	s.listDelay = time.Millisecond
	f := newFakePush(t)
	if _, _, err := s.Upsert(ctx, "u1", "", f.input("laptop", true)); err != nil {
		t.Fatal(err)
	}
	day := e.clock.UTC().Format("2006-01-02")
	e.apply(t, "u1", map[string]map[string]any{"user_prefs:me": {"away": day + ".." + day + " quiet"}})
	s.ListChanged(ctx, notify.ListChanged{RecipientID: "u1", ProjectID: "p1", ActorID: "ben", ActorName: "Ben", TaskIDs: []string{"t1"}})
	settle(s)
	if got := f.listPayloads(t, 0); len(got) != 0 {
		t.Fatalf("pushed while away: %+v", got)
	}
}
