package sync

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"
)

// seedImportedTrash stores n trashed tasks the way an import leaves them: one
// project, a handful of fields each, every tenth a subtask, all with a reminder
// and a time entry, the first with an attachment, then deleted. Returns the
// task ids.
func seedImportedTrash(t testing.TB, s *Service, user string, n int) []string {
	t.Helper()
	ctx := context.Background()
	if _, err := s.Apply(ctx, user, []Op{{ID: "p-name", Entity: "project", EntityID: "imp", Field: "name", Value: []byte(`"Imported"`), TS: 1, Device: "import"}}); err != nil {
		t.Fatal(err)
	}
	ids := make([]string, n)
	const batch = 50
	for start := 0; start < n; start += batch {
		var ops []Op
		for i := start; i < min(start+batch, n); i++ {
			id := fmt.Sprintf("t%05d", i)
			ids[i] = id
			add := func(field, value string) {
				ops = append(ops, Op{ID: id + "-" + field, Entity: "task", EntityID: id, Field: field, Value: []byte(value), TS: 10, Device: "import"})
			}
			add("title", fmt.Sprintf("%q", "Task "+id))
			add("project_id", `"imp"`)
			add("created_at", "10")
			add("priority", "4")
			add("description", `"from the import"`)
			if i%10 != 0 {
				add("parent_id", fmt.Sprintf("%q", fmt.Sprintf("t%05d", i-i%10)))
			}
			add("deleted_at", "20")
			child := func(entity, prefix string, fields ...string) {
				cid := prefix + id
				for i := 0; i < len(fields); i += 2 {
					ops = append(ops, Op{ID: cid + "-" + fields[i], Entity: entity, EntityID: cid, Field: fields[i], Value: []byte(fields[i+1]), TS: 10, Device: "import"})
				}
			}
			task := fmt.Sprintf("%q", id)
			child("reminder", "r", "task_id", task, "fire_at", "1000")
			child("time_entry", "e", "task_id", task, "user_id", fmt.Sprintf("%q", user), "started_at", "1000", "ended_at", "2000", "created_at", "1000")
			if i == 0 {
				child("attachment", "a", "task_id", task, "author_id", fmt.Sprintf("%q", user), "name", `"notes.txt"`, "url", `"https://example.com/notes"`, "created_at", "1000")
			}
		}
		res, err := s.Apply(ctx, user, ops)
		if err != nil {
			t.Fatal(err)
		}
		if len(res.Rejected) > 0 {
			t.Fatalf("rejected: %+v", res.Rejected[0])
		}
	}
	return ids
}

// TestPurgeLookupsUseIndexes: the cascade lookups of a purge read an index,
// never every field of the scope. With the field bound as a parameter SQLite
// could not use the partial indexes, and with no index on parent_id or task_id
// emptying a Trash an import filled took hours (#2347).
func TestPurgeLookupsUseIndexes(t *testing.T) {
	s := newTestService(t)
	for _, c := range []struct {
		entity, field string
		deleted       bool
		index         string
	}{
		{"task", "parent_id", true, "scope_fields_parent"},
		{"task", "project_id", false, "scope_fields_project"},
		{"time_entry", "task_id", false, "scope_fields_task"},
		{"attachment", "task_id", false, "scope_fields_task"},
	} {
		query, err := childIDsQuery(c.field, c.deleted)
		if err != nil {
			t.Fatal(err)
		}
		rows, err := s.db.Query(`EXPLAIN QUERY PLAN `+query, "user:u1", c.entity, `"t1"`)
		if err != nil {
			t.Fatal(err)
		}
		var plan []string
		for rows.Next() {
			var id, parent, notused int
			var detail string
			if err := rows.Scan(&id, &parent, &notused, &detail); err != nil {
				t.Fatal(err)
			}
			plan = append(plan, detail)
		}
		rows.Close()
		if len(plan) == 0 || !strings.Contains(plan[0], c.index) {
			t.Errorf("%s.%s lookup plan = %q, want it to use %s", c.entity, c.field, plan, c.index)
		}
	}
	if _, err := childIDsQuery("x' OR '1'='1", false); err == nil {
		t.Fatal("a field that is not a plain name was accepted")
	}
}

// TestEmptyLargeTrashScales is the regression check for emptying a Trash an
// import filled (#2347): purging stays linear in the number of items. It times
// 500 and 2,000 tasks on this machine and compares: linear work takes about 4
// times as long, work that grows with the square about 16 times (each purged
// task scanning every task of its scope took hours on a real import).
func TestEmptyLargeTrashScales(t *testing.T) {
	if testing.Short() || raceDetector {
		t.Skip("scale test")
	}
	ctx := context.Background()
	const small, large = 500, 2000
	const maxRatio = 8.0
	for _, c := range []struct {
		name  string
		purge func(s *Service) (PurgeResult, error)
	}{
		{"emptying the Trash", func(s *Service) (PurgeResult, error) { return s.PurgeTrash(ctx, "u1") }},
		{"the retention pass", func(s *Service) (PurgeResult, error) {
			s.SetClock(func() time.Time { return time.UnixMilli(20 + 40*24*time.Hour.Milliseconds()) })
			return s.RetentionPass(ctx, 30)
		}},
	} {
		// One timing on a shared CI runner can come out short for the small
		// Trash (8.2 seen on a linear purge), so a ratio over the limit is
		// measured again, up to three times: square growth stays near 16
		// every time, noise does not.
		var ratio float64
		for attempt := 1; attempt <= 3; attempt++ {
			took := map[int]time.Duration{}
			for _, n := range []int{small, large} {
				s := newTestService(t)
				seedImportedTrash(t, s, "u1", n)
				start := time.Now()
				res, err := c.purge(s)
				took[n] = time.Since(start)
				if err != nil {
					t.Fatal(err)
				}
				if res.Tasks != n || res.Reminders != n || res.TimeEntries != n || res.Attachments != 1 || len(res.Audience) != 1 {
					t.Fatalf("%s: purged %+v for %v, want %d tasks, reminders and time entries, 1 attachment, for u1", c.name, res, res.Audience, n)
				}
				if left := countRows(t, s, `SELECT COUNT(*) FROM scope_fields WHERE entity IN ('task','reminder','time_entry','attachment')`); left != 0 {
					t.Fatalf("%s: %d fields left", c.name, left)
				}
				if markers := countRows(t, s, `SELECT COUNT(*) FROM purges WHERE entity = 'task'`); markers != n {
					t.Fatalf("%s: %d task markers, want %d", c.name, markers, n)
				}
			}
			ratio = float64(took[large]) / float64(took[small])
			t.Logf("%s (attempt %d): %d tasks %v, %d tasks %v, ratio %.1f", c.name, attempt, small, took[small], large, took[large], ratio)
			if ratio <= maxRatio {
				break
			}
		}
		if ratio > maxRatio {
			t.Errorf("%s: %d tasks took %.1f times as long as %d, want at most %.0f (linear is about 4)", c.name, large, ratio, small, maxRatio)
		}
	}
}

// TestEmptyTrashActsOnItsSnapshot: Empty Trash purges the items in the Trash
// when it starts. An item trashed by another device between two batches stays.
func TestEmptyTrashActsOnItsSnapshot(t *testing.T) {
	ctx := context.Background()
	s := newTestService(t)
	seedImportedTrash(t, s, "u1", purgeBatch+100)
	late := func(id string, field, value string) Op {
		return Op{ID: "late-" + id + "-" + field, Entity: "task", EntityID: id, Field: field, Value: []byte(value), TS: 30, Device: "phone"}
	}
	if _, err := s.Apply(ctx, "u1", []Op{late("late", "title", `"Trashed meanwhile"`)}); err != nil {
		t.Fatal(err)
	}
	batches := 0
	s.betweenPurgeBatches = func() {
		batches++
		if batches == 1 {
			if _, err := s.Apply(ctx, "u1", []Op{late("late", "deleted_at", "40")}); err != nil {
				t.Error(err)
			}
		}
	}
	res, err := s.PurgeTrash(ctx, "u1")
	if err != nil {
		t.Fatal(err)
	}
	if batches != 1 {
		t.Fatalf("%d pauses between batches, want 1 (two batches)", batches)
	}
	if res.Tasks != purgeBatch+100 {
		t.Fatalf("purged %d tasks, want %d", res.Tasks, purgeBatch+100)
	}
	if n := countRows(t, s, `SELECT COUNT(*) FROM scope_fields WHERE entity = 'task' AND entity_id = 'late' AND field = 'deleted_at' AND value = '40'`); n != 1 {
		t.Fatal("the task trashed during Empty Trash was purged")
	}
	if n := countRows(t, s, `SELECT COUNT(*) FROM purges WHERE entity_id = 'late'`); n != 0 {
		t.Fatal("the task trashed during Empty Trash has a purge marker")
	}
}

// TestEmptyTrashKeepsARetrashedItem: an item restored and trashed again between
// two batches is a new deletion, so it stays in the Trash.
func TestEmptyTrashKeepsARetrashedItem(t *testing.T) {
	ctx := context.Background()
	s := newTestService(t)
	ids := seedImportedTrash(t, s, "u1", purgeBatch+100)
	// The last top-level task, in the second batch (its subtasks stay trashed and go).
	last := ids[len(ids)-10]
	s.betweenPurgeBatches = func() {
		ops := []Op{
			{ID: "restore-" + last, Entity: "task", EntityID: last, Field: "deleted_at", Value: []byte("null"), TS: 30, Device: "phone"},
			{ID: "retrash-" + last, Entity: "task", EntityID: last, Field: "deleted_at", Value: []byte("50"), TS: 31, Device: "phone"},
		}
		for _, op := range ops {
			if _, err := s.Apply(ctx, "u1", []Op{op}); err != nil {
				t.Error(err)
			}
		}
		s.betweenPurgeBatches = nil
	}
	res, err := s.PurgeTrash(ctx, "u1")
	if err != nil {
		t.Fatal(err)
	}
	if res.Tasks != purgeBatch+99 {
		t.Fatalf("purged %d tasks, want %d", res.Tasks, purgeBatch+99)
	}
	if n := countRows(t, s, `SELECT COUNT(*) FROM scope_fields WHERE entity = 'task' AND entity_id = ? AND field = 'deleted_at' AND value = '50'`, last); n != 1 {
		t.Fatal("the task trashed again during Empty Trash was purged")
	}
}

// TestEmptyTrashBatchBoundary: a parent and its subtasks that fall on both
// sides of a batch boundary are purged together, and nothing is left behind.
func TestEmptyTrashBatchBoundary(t *testing.T) {
	ctx := context.Background()
	s := newTestService(t)
	ids := seedImportedTrash(t, s, "u1", purgeBatch+20)
	// Trash lists tasks by id, so the first batch ends with task 499. Make
	// tasks 500 to 509, the start of the second batch, subtasks of task 490
	// in the first (which already has 491 to 499).
	parent := ids[purgeBatch-10]
	var ops []Op
	for i := purgeBatch; i < purgeBatch+10; i++ {
		ops = append(ops, Op{ID: "move-" + ids[i], Entity: "task", EntityID: ids[i], Field: "parent_id", Value: []byte(fmt.Sprintf("%q", parent)), TS: 30, Device: "import"})
	}
	if _, err := s.Apply(ctx, "u1", ops); err != nil {
		t.Fatal(err)
	}
	res, err := s.PurgeTrash(ctx, "u1")
	if err != nil {
		t.Fatal(err)
	}
	if res.Tasks != purgeBatch+20 || res.Reminders != purgeBatch+20 {
		t.Fatalf("purged %d tasks and %d reminders, want %d each", res.Tasks, res.Reminders, purgeBatch+20)
	}
	if left := countRows(t, s, `SELECT COUNT(*) FROM scope_fields WHERE entity IN ('task','reminder','time_entry','attachment')`); left != 0 {
		t.Fatalf("%d fields left behind", left)
	}
	if markers := countRows(t, s, `SELECT COUNT(*) FROM purges WHERE entity = 'task'`); markers != purgeBatch+20 {
		t.Fatalf("%d task markers, want %d", markers, purgeBatch+20)
	}
}

// BenchmarkPurgeLargeTrash times the three ways an imported Trash is emptied.
// go test -p 1 ./internal/sync -run '^$' -bench PurgeLargeTrash -benchtime 1x
func BenchmarkPurgeLargeTrash(b *testing.B) {
	const n = 5000
	ctx := context.Background()
	b.Run("PurgeTrash", func(b *testing.B) {
		for b.Loop() {
			b.StopTimer()
			s := newTestService(b)
			seedImportedTrash(b, s, "u1", n)
			b.StartTimer()
			if _, err := s.PurgeTrash(ctx, "u1"); err != nil {
				b.Fatal(err)
			}
		}
	})
	b.Run("Retention", func(b *testing.B) {
		for b.Loop() {
			b.StopTimer()
			s := newTestService(b)
			seedImportedTrash(b, s, "u1", n)
			s.SetClock(func() time.Time { return time.UnixMilli(20 + 40*24*time.Hour.Milliseconds()) })
			b.StartTimer()
			if _, err := s.RetentionPass(ctx, 30); err != nil {
				b.Fatal(err)
			}
		}
	})
	b.Run("OneByOne", func(b *testing.B) {
		for b.Loop() {
			b.StopTimer()
			s := newTestService(b)
			ids := seedImportedTrash(b, s, "u1", n)
			b.StartTimer()
			// Parents first, as the Trash lists them; children go with them.
			for _, id := range slices.Backward(ids) {
				if _, err := s.Purge(ctx, "u1", "task", []string{id}); err != nil && err != ErrNotFound {
					b.Fatal(err)
				}
			}
		}
	})
}
