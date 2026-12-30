package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/e2ee/crypt"
)

func readFile(t *testing.T, p string) string {
	t.Helper()
	b, err := os.ReadFile(p)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func writeFile(t *testing.T, p, text string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
}

func replaceIn(t *testing.T, p, old, new string) {
	t.Helper()
	text := readFile(t, p)
	if !strings.Contains(text, old) {
		t.Fatalf("%s lacks %q:\n%s", p, old, text)
	}
	writeFile(t, p, strings.Replace(text, old, new, 1))
}

func syncRequests(log []string) int {
	n := 0
	for _, r := range log {
		if r == "POST /api/v1/sync" {
			n++
		}
	}
	return n
}

func TestVaultInitSyncStatus(t *testing.T) {
	h := newHarness(t)
	h.login()
	h.put("project", "home0001", map[string]any{"name": "Home", "color": "#10b981", "archived": false})
	h.put("task", "rent0001", map[string]any{"title": "Pay rent", "project_id": "home0001"})
	h.put("task", "plum0001", map[string]any{"title": "Call the plumber", "project_id": "home0001"})
	dir := filepath.Join(t.TempDir(), "Tasks")
	out := h.mustRun("vault", "init", dir)
	if !strings.Contains(out, "1 projects, 2 tasks and 0 notes written") {
		t.Fatalf("init output %q", out)
	}
	home := filepath.Join(dir, "Home.md")
	if !strings.Contains(readFile(t, home), "- [ ] Pay rent 🆔 rent0001") {
		t.Fatalf("Home.md:\n%s", readFile(t, home))
	}
	// Already a vault: exit 2, nothing changed.
	if code, _, errb := h.run("vault", "init", dir); code != ExitUsage || !strings.Contains(errb, "already a vault") {
		t.Fatalf("second init: %d %q", code, errb)
	}
	// A folder with notes needs --adopt.
	notes := t.TempDir()
	writeFile(t, filepath.Join(notes, "Reading.md"), "- [ ] Dune\n")
	if code, _, errb := h.run("vault", "init", notes); code != ExitUsage || !strings.Contains(errb, "--adopt") {
		t.Fatalf("notes init: %d %q", code, errb)
	}
	if _, err := os.Stat(filepath.Join(notes, ".opentodo")); err == nil {
		t.Fatal("refused init created state")
	}
	h.mustRun("vault", "init", notes, "--adopt")
	if !strings.Contains(readFile(t, filepath.Join(notes, "Reading.md")), "opentodo-id: ") {
		t.Fatal("adopted file has no project id")
	}

	// Two new lines and a completion on the phone: created 2, written 1.
	writeFile(t, home, readFile(t, home)+"- [ ] Buy bulbs\n- [ ] Fix the gate\n")
	h.apiJSON("PATCH", "/api/v1/tasks/plum0001", map[string]any{"completed_at": time.Now().UnixMilli()})
	var rep struct {
		Written, Created, Updated, Trashed, Conflicts int
		Warnings                                      []string
		Cursor                                        int64
	}
	if err := json.Unmarshal([]byte(h.mustRun("vault", "sync", dir, "--json")), &rep); err != nil {
		t.Fatal(err)
	}
	// Written: Home.md, and Reading.md for the project the adopted folder made.
	if rep.Created != 2 || rep.Written != 2 || rep.Cursor == 0 {
		t.Fatalf("sync report %+v", rep)
	}
	if !strings.Contains(readFile(t, home), "- [x] Call the plumber") {
		t.Fatalf("completion not written:\n%s", readFile(t, home))
	}

	// Dry run: one planned title op, nothing written or pushed.
	replaceIn(t, home, "Pay rent", "Pay the rent")
	before := readFile(t, home)
	out = h.mustRun("vault", "sync", dir, "--dry-run", "--json")
	var plan struct {
		Planned []struct{ Field string }
	}
	_ = json.Unmarshal([]byte(out), &plan)
	if len(plan.Planned) != 1 || plan.Planned[0].Field != "title" {
		t.Fatalf("dry run %s", out)
	}
	if h.task("rent0001")["title"] != "Pay rent" || readFile(t, home) != before {
		t.Fatal("dry run changed something")
	}

	// Read-only: the app's change is written, the file edit stays pending.
	h.put("task", "bins0001", map[string]any{"title": "Bins out"})
	h.mustRun("vault", "sync", dir, "--read-only")
	if h.task("rent0001")["title"] != "Pay rent" {
		t.Fatal("read-only pushed")
	}
	if !strings.Contains(readFile(t, filepath.Join(dir, "Inbox.md")), "Bins out") {
		t.Fatal("read-only did not write the app's change")
	}
	// Status reads only the folder: it works with no server at all.
	h.env["OPENTODO_URL"] = "http://127.0.0.1:1"
	h.requestLog()
	out = h.mustRun("vault", "status", dir, "--json")
	if !strings.Contains(out, `"changed":["Home.md"]`) || len(h.requestLog()) != 0 {
		t.Fatalf("status %s", out)
	}
	// Unreachable on sync: exit 4 naming the URL, nothing changed.
	code, _, errb := h.run("vault", "sync", dir)
	if code != ExitUnreachable || !strings.Contains(errb, "127.0.0.1:1") || readFile(t, home) != before {
		t.Fatalf("unreachable: %d %q", code, errb)
	}
	delete(h.env, "OPENTODO_URL")
	h.mustRun("vault", "sync", dir)
	if h.task("rent0001")["title"] != "Pay the rent" {
		t.Fatal("pending edit not pushed")
	}
}

func TestVaultScopeAndEncryption(t *testing.T) {
	h := newHarness(t)
	h.login()
	dir := filepath.Join(t.TempDir(), "Tasks")
	h.mustRun("vault", "init", dir)
	// An agent token: exit 5 insufficient_scope before any sync request.
	h.env["OPENTODO_URL"] = h.srv.URL
	h.env["OPENTODO_TOKEN"] = h.agentToken()
	h.requestLog()
	code, out, _ := h.run("vault", "sync", dir, "--json")
	if code != ExitNotPermitted || !strings.Contains(out, "insufficient_scope") || syncRequests(h.requestLog()) != 0 {
		t.Fatalf("agent token: %d %s", code, out)
	}
	delete(h.env, "OPENTODO_URL")
	delete(h.env, "OPENTODO_TOKEN")

	// Encrypted account, locked: exit 5 encryption_enabled naming the unlock command.
	dek := seqBytes(0x40, 32)
	h.encrypted(1, dek)
	h.put("task", "pass0001", map[string]any{"title": h.seal(dek, "task", "pass0001", "title", "Renew passport")})
	h.put("task", "bad00001", map[string]any{"title": h.seal(dek, "task", "other", "title", "Wrong binding"), "priority": 4})
	h.requestLog()
	code, out, _ = h.run("vault", "sync", dir, "--json")
	if code != ExitNotPermitted || !strings.Contains(out, "encryption_enabled") || !strings.Contains(out, "ot encryption unlock") || syncRequests(h.requestLog()) != 0 {
		t.Fatalf("locked: %d %s", code, out)
	}
	// Unlocked: plaintext in the file, ciphertext on the server.
	h.mustRun("encryption", "unlock", "--passphrase-file", h.passphraseFile())
	h.mustRun("vault", "sync", dir)
	inbox := filepath.Join(dir, "Inbox.md")
	text := readFile(t, inbox)
	if !strings.Contains(text, "- [ ] Renew passport 🆔 pass0001") || !strings.Contains(text, "- [ ] Encrypted item 🆔 bad00001") {
		t.Fatalf("Inbox.md:\n%s", text)
	}
	replaceIn(t, inbox, "Renew passport", "Renew passports")
	replaceIn(t, inbox, "Encrypted item 🆔 bad00001", "Encrypted item 🔺 🆔 bad00001")
	h.mustRun("vault", "sync", dir)
	stored := h.task("pass0001")["title"].(string)
	if pt, err := crypt.Open(dek, "task", "pass0001", "title", stored); err != nil || pt != "Renew passports" {
		t.Fatalf("stored title %q opens to %q, %v", stored, pt, err)
	}
	bad := h.task("bad00001")
	if bad["priority"].(float64) != 1 || !e2ee.IsCiphertext(bad["title"].(string)) {
		t.Fatalf("undecryptable task: %v", bad)
	}
	if b, _ := os.ReadFile(filepath.Join(dir, ".opentodo", "state.json")); strings.Contains(string(b), "Renew passports") {
		t.Error("the state file holds plaintext")
	}
}

// startWatch runs `ot vault watch dir` until the returned halt, which gives
// its exit code; a failed test halts it before the harness's server closes.
func startWatch(t *testing.T, h *harness, dir string, stable time.Duration) (halt func() int) {
	t.Helper()
	watchPoll, watchStable, watchFallback = 50*time.Millisecond, stable, 200*time.Millisecond
	t.Cleanup(func() { watchPoll, watchStable, watchFallback = 2*time.Second, time.Second, 30*time.Second })
	done := make(chan int, 1)
	stop := make(chan struct{})
	var stopOnce sync.Once
	exit := 0
	halt = func() int { stopOnce.Do(func() { close(stop); exit = <-done }); return exit }
	t.Cleanup(func() { halt() })
	go func() {
		a := &App{Stdin: strings.NewReader(""), Stdout: &strings.Builder{}, Stderr: &strings.Builder{}, ConfigPath: h.configPath,
			Getenv: func(k string) string { return "" }, Now: time.Now, Hostname: "testbox", IsTerminal: func() bool { return false }}
		ctx, cancel := contextWithStop(stop)
		defer cancel()
		done <- a.MainContext(ctx, []string{"vault", "watch", dir})
	}()
	return halt
}

func waitForFile(t *testing.T, what, path string, ok func(text string) bool) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		if b, _ := os.ReadFile(path); ok(string(b)) {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	b, _ := os.ReadFile(path)
	t.Fatalf("timed out waiting for %s; %s holds %q", what, filepath.Base(path), b)
}

func newWatchVault(t *testing.T) (*harness, string, string) {
	h := newHarness(t)
	h.login()
	h.put("project", "home0001", map[string]any{"name": "Home", "color": "#10b981", "archived": false})
	dir := filepath.Join(t.TempDir(), "Tasks")
	h.mustRun("vault", "init", dir)
	return h, dir, filepath.Join(dir, "Home.md")
}

func TestVaultWatch(t *testing.T) {
	h, dir, home := newWatchVault(t)
	halt := startWatch(t, h, dir, 20*time.Millisecond)
	waitFor := func(what string, ok func() bool) {
		t.Helper()
		waitForFile(t, what, home, func(string) bool { return ok() })
	}
	// App change reaches the file.
	h.put("task", "lamp0001", map[string]any{"title": "Fix the lamp", "project_id": "home0001"})
	waitFor("the app's task in Home.md", func() bool {
		b, _ := os.ReadFile(home)
		return strings.Contains(string(b), "Fix the lamp")
	})
	// File save reaches the app, and the line gets its id.
	writeFile(t, home, readFile(t, home)+"- [ ] Oil the hinge\n")
	waitFor("the new line's id", func() bool {
		b, _ := os.ReadFile(home)
		return strings.Contains(string(b), "Oil the hinge 🆔 ")
	})
	if code := halt(); code != 0 {
		t.Fatalf("watch exit %d", code)
	}
}

// TestVaultWatchHalfSavedFile (the TestVaultWatch flake): an editor saves in
// two steps, an empty file and then its text, and an app change wakes the
// watch in between. The wake used to sync at once, read the empty file as
// every line removed, trash its tasks in the app and write the file over the
// save, losing the new line. It now waits until the file holds still.
func TestVaultWatchHalfSavedFile(t *testing.T) {
	h, dir, home := newWatchVault(t)
	h.put("task", "lamp0001", map[string]any{"title": "Fix the lamp", "project_id": "home0001"})
	h.mustRun("vault", "sync", dir)
	saved := readFile(t, home)
	if !strings.Contains(saved, "Fix the lamp") {
		t.Fatalf("Home.md: %q", saved)
	}
	halt := startWatch(t, h, dir, 300*time.Millisecond)
	time.Sleep(200 * time.Millisecond) // the first sync, which finds nothing to do
	writeFile(t, home, "")
	h.put("task", "plum0001", map[string]any{"title": "Call the plumber", "project_id": "home0001"})
	time.Sleep(100 * time.Millisecond) // the wake arrives while the file is empty
	writeFile(t, home, saved+"- [ ] Oil the hinge\n")
	waitForFile(t, "the saved line's id and the app's task", home, func(s string) bool {
		return strings.Contains(s, "Oil the hinge 🆔 ") && strings.Contains(s, "Call the plumber")
	})
	if lamp := h.task("lamp0001"); lamp == nil || lamp["deleted_at"] != nil {
		t.Fatalf("the lamp task was trashed: %v", lamp)
	}
	if s := readFile(t, home); !strings.Contains(s, "Fix the lamp") {
		t.Fatalf("Home.md lost the lamp: %q", s)
	}
	if code := halt(); code != 0 {
		t.Fatalf("watch exit %d", code)
	}
}

func contextWithStop(stop <-chan struct{}) (context.Context, context.CancelFunc) {
	ctx, cancel := context.WithCancel(context.Background())
	go func() {
		<-stop
		cancel()
	}()
	return ctx, cancel
}

// TestVaultNotesCommand (OpenSpec change vault-notes): init turns notes on,
// `vault notes off|on` only writes the state, and sync --json counts notes.
func TestVaultNotesCommand(t *testing.T) {
	h := newHarness(t)
	h.login()
	dir := filepath.Join(t.TempDir(), "Tasks")
	h.mustRun("vault", "init", dir)
	if !strings.Contains(readFile(t, filepath.Join(dir, ".opentodo", "state.json")), `"notes":true`) {
		t.Fatal("init did not turn notes on")
	}
	writeFile(t, filepath.Join(dir, "Notes", "Recipes.md"), "Pancakes.\n")
	out := h.mustRun("vault", "sync", dir, "--json")
	var rep struct {
		Notes struct{ Created, Changed int } `json:"notes"`
	}
	if err := json.Unmarshal([]byte(out), &rep); err != nil || rep.Notes.Created != 1 {
		t.Fatalf("sync --json %v: %s", err, out)
	}
	if out := h.mustRun("vault", "notes", "off", "--vault", dir); !strings.Contains(out, "Notes are off") {
		t.Errorf("notes off: %q", out)
	}
	if strings.Contains(readFile(t, filepath.Join(dir, ".opentodo", "state.json")), `"notes":true`) {
		t.Error("notes still on")
	}
	if code, _, _ := h.run("vault", "notes", "maybe", "--vault", dir); code != ExitUsage {
		t.Errorf("notes maybe: exit %d", code)
	}
	if out := h.mustRun("vault", "notes", "on", "--vault", dir); !strings.Contains(out, "Notes are on") {
		t.Errorf("notes on: %q", out)
	}
	h.mustRun("vault", "sync", dir)
	if !strings.Contains(readFile(t, filepath.Join(dir, "Notes", "Recipes.md")), "opentodo-id:") {
		t.Error("Recipes.md lost its id after off and on")
	}
}

// A whole Obsidian vault (OpenSpec change obsidian-whole-vault): init --whole
// takes a folder full of notes, folders become projects, lines get ids in
// place; a sync that would trash more than 20 tasks exits 2 until --allow-trash.
func TestVaultWhole(t *testing.T) {
	h := newHarness(t)
	h.login()
	dir := t.TempDir()
	meeting := filepath.Join(dir, "Work", "Meeting.md")
	writeFile(t, meeting, "# Call\n\n- [ ] Send the offer\nNotes stay.\n")
	var chores strings.Builder
	for i := 1; i <= 21; i++ {
		fmt.Fprintf(&chores, "- [ ] Chore %d\n", i)
	}
	writeFile(t, filepath.Join(dir, "Chores.md"), chores.String())
	out := h.mustRun("vault", "init", dir, "--whole")
	if !strings.Contains(out, "is a whole vault: 1 folders are projects and 22 tasks have a line") {
		t.Fatalf("init output %q", out)
	}
	got := readFile(t, meeting)
	if !strings.HasPrefix(got, "# Call\n\n- [ ] Send the offer 🆔 ") || !strings.HasSuffix(got, "\nNotes stay.\n") {
		t.Fatalf("Meeting.md:\n%s", got)
	}
	if _, err := os.Stat(filepath.Join(dir, "Work.md")); err == nil {
		t.Fatal("a whole vault wrote a project file")
	}
	if code, _, errb := h.run("vault", "notes", "on", "--vault", dir); code != ExitUsage || !strings.Contains(errb, "whole vault") {
		t.Fatalf("notes on: %d %q", code, errb)
	}
	writeFile(t, filepath.Join(dir, "Chores.md"), "All done.\n")
	if code, _, errb := h.run("vault", "sync", dir); code != ExitUsage || !strings.Contains(errb, "--allow-trash") {
		t.Fatalf("brake: %d %q", code, errb)
	}
	h.mustRun("vault", "sync", dir, "--allow-trash")
}

// TestVaultInitSilverBullet: `--format silverbullet` writes SilverBullet
// attributes and keeps a project's page beside its sub-projects' folder; a
// TaskNotes folder stays Obsidian's (vault-silverbullet); a whole vault is a
// space whose tagged lines are tasks (vault-silverbullet-tagged).
func TestVaultInitSilverBullet(t *testing.T) {
	h := newHarness(t)
	h.login()
	h.put("project", "work0001", map[string]any{"name": "Work", "color": "#10b981", "archived": false})
	h.put("project", "laun0001", map[string]any{"name": "Launch", "color": "#10b981", "archived": false, "parent_id": "work0001"})
	h.put("task", "stat0001", map[string]any{"title": "Submit statistics", "project_id": "work0001", "priority": 1})
	if code, _, errb := h.run("vault", "init", t.TempDir(), "--format", "logseq"); code != ExitUsage || !strings.Contains(errb, "obsidian or silverbullet") {
		t.Fatalf("unknown format: %d %q", code, errb)
	}
	// --tag belongs to a SilverBullet space (vault-silverbullet-tagged).
	for _, args := range [][]string{{"--tag", "ot"}, {"--whole", "--tag", "ot"}, {"--format", "silverbullet", "--tag", "ot"}, {"--whole", "--format", "silverbullet", "--tag", "1 2"}} {
		refused := t.TempDir()
		if code, _, errb := h.run(append([]string{"vault", "init", refused}, args...)...); code != ExitUsage || !strings.Contains(errb, "--tag") {
			t.Fatalf("%v: %d %q", args, code, errb)
		}
		if _, err := os.Stat(filepath.Join(refused, ".opentodo")); err == nil {
			t.Fatal("refused init created state")
		}
	}
	space := t.TempDir()
	journal := "# Monday\n\n- [ ] Buy milk\n- [ ] Call Anna #ot\n"
	writeFile(t, filepath.Join(space, "Journal", "Monday.md"), journal)
	out := h.mustRun("vault", "init", space, "--whole", "--format", "silverbullet")
	if !strings.Contains(out, "is a SilverBullet space: 1 lines tagged #ot are tasks") {
		t.Fatalf("space init output %q", out)
	}
	if got := readFile(t, filepath.Join(space, "Journal", "Monday.md")); !strings.HasPrefix(got, "# Monday\n\n- [ ] Buy milk\n- [ ] Call Anna #ot [ot: \"") {
		t.Fatalf("Monday.md:\n%s", got)
	}
	if code, _, errb := h.run("vault", "tasknotes", t.TempDir(), "--vault", space); code != ExitUsage || !strings.Contains(errb, "whole vault") {
		t.Fatalf("tasknotes on a space: %d %q", code, errb)
	}
	dir := filepath.Join(t.TempDir(), "Tasks")
	h.mustRun("vault", "init", dir, "--format", "silverbullet")
	if got := readFile(t, filepath.Join(dir, "Work.md")); !strings.Contains(got, `- [ ] Submit statistics [priority: 1] [ot: "stat0001"]`) {
		t.Fatalf("Work.md:\n%s", got)
	}
	if _, err := os.Stat(filepath.Join(dir, "Work", "Launch.md")); err != nil {
		t.Fatalf("Work/Launch.md: %v", err)
	}
	if code, _, errb := h.run("vault", "tasknotes", t.TempDir(), "--vault", dir); code != ExitUsage || !strings.Contains(errb, "Obsidian format") {
		t.Fatalf("tasknotes: %d %q", code, errb)
	}
	if code, _, errb := h.run("vault", "watch", dir, "--quiet", "-1s"); code != ExitUsage || !strings.Contains(errb, "--quiet") {
		t.Fatalf("quiet: %d %q", code, errb)
	}
}
