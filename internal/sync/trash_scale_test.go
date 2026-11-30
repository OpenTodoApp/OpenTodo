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
// project, a handful of fields each, every tenth a subtask, all with a reminder,
// then deleted. Returns the task ids.
func seedImportedTrash(t testing.TB, s *Service, user string, n int) []string {
	t.Helper()
	ctx := context.Background()
	if _, err := s.Apply(ctx, user, []Op{{ID: "p-name", Entity: "project", EntityID: "imp", Field: "name", Value: []byte(`"Imported"`), TS: 1, Device: "import"}}); err != nil {
		t.Fatal(err)
	}
	ids := make([]string, n)
	const batch = 100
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
			rid := "r" + id
			ops = append(ops,
				Op{ID: rid + "-task", Entity: "reminder", EntityID: rid, Field: "task_id", Value: []byte(fmt.Sprintf("%q", id)), TS: 10, Device: "import"},
				Op{ID: rid + "-at", Entity: "reminder", EntityID: rid, Field: "fire_at", Value: []byte("1000"), TS: 10, Device: "import"})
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
// could not use the partial indexes, and with no index on parent_id emptying a
// Trash an import filled took hours (#2347).
func TestPurgeLookupsUseIndexes(t *testing.T) {
	s := newTestService(t)
	for _, c := range []struct {
		field   string
		deleted bool
		index   string
	}{
		{"parent_id", true, "scope_fields_parent"},
		{"project_id", false, "scope_fields_project"},
	} {
		query, err := childIDsQuery(c.field, c.deleted)
		if err != nil {
			t.Fatal(err)
		}
		rows, err := s.db.Query(`EXPLAIN QUERY PLAN `+query, "user:u1", "task", `"t1"`)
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
			t.Errorf("%s lookup plan = %q, want it to use %s", c.field, plan, c.index)
		}
	}
	if _, err := childIDsQuery("x' OR '1'='1", false); err == nil {
		t.Fatal("a field that is not a plain name was accepted")
	}
}

// TestEmptyLargeTrashScales is the regression check for emptying a Trash an
// import filled (#2347): purging stays linear in the number of items. 3,000
// tasks took about 14 s here when each purged task scanned every task of its
// scope, and take about 2 s now; the bound leaves room for slower machines.
func TestEmptyLargeTrashScales(t *testing.T) {
	if testing.Short() {
		t.Skip("scale test")
	}
	const n = 3000
	ctx := context.Background()
	limit := 8 * time.Second
	check := func(what string, took time.Duration) {
		t.Logf("%s, %d tasks: %v", what, n, took)
		if !raceDetector && took > limit {
			t.Errorf("%s of %d tasks took %v, want under %v", what, n, took, limit)
		}
	}

	s := newTestService(t)
	seedImportedTrash(t, s, "u1", n)
	start := time.Now()
	res, err := s.PurgeTrash(ctx, "u1")
	if err != nil {
		t.Fatal(err)
	}
	check("emptying the Trash", time.Since(start))
	if res.Tasks != n || res.Reminders != n || len(res.Audience) != 1 {
		t.Fatalf("purged %d tasks and %d reminders for %v, want %d each for u1", res.Tasks, res.Reminders, res.Audience, n)
	}
	if left := countRows(t, s, `SELECT COUNT(*) FROM scope_fields WHERE entity IN ('task','reminder')`); left != 0 {
		t.Fatalf("%d fields left", left)
	}
	if markers := countRows(t, s, `SELECT COUNT(*) FROM purges WHERE entity = 'task'`); markers != n {
		t.Fatalf("%d task markers, want %d", markers, n)
	}

	r := newTestService(t)
	seedImportedTrash(t, r, "u1", n)
	r.SetClock(func() time.Time { return time.UnixMilli(20 + 40*24*time.Hour.Milliseconds()) })
	start = time.Now()
	if res, err = r.RetentionPass(ctx, 30); err != nil {
		t.Fatal(err)
	}
	check("the retention pass", time.Since(start))
	if res.Tasks != n {
		t.Fatalf("retention purged %d tasks, want %d", res.Tasks, n)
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
