package vault

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io/fs"
	"maps"
	"os"
	"path"
	"path/filepath"
	"slices"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

// Limits of a vault (design D12), checked before any write or push.
const (
	MaxFileBytes = 1 << 20
	MaxFileLines = 5000
	MaxTasks     = 20000
	MaxNoteBytes = 64 << 10
)

// LimitError is a sync stopped by a limit; nothing was written or pushed.
type LimitError struct{ Msg string }

func (e *LimitError) Error() string { return e.Msg }

// Options configure one sync.
type Options struct {
	Dir       string
	Transport Transport
	// Crypter opens and seals content values; nil for an account without
	// end-to-end encryption.
	Crypter Crypter
	// UserID is the account's user, written as completed_by.
	UserID string
	Now    func() time.Time
	Loc    *time.Location
	// ReadOnly pulls and writes files but pushes nothing; files changed on
	// disk stay pending.
	ReadOnly bool
	// DryRun plans the ops and the files and changes nothing.
	DryRun bool
	// State is used instead of the folder's state file (ot vault init).
	State *State
	// Owner is the installation running the sync (design D4): a folder another
	// installation owns is refused with an OwnedError before any request, and
	// a successful sync makes Owner the owner with a fresh lease. nil skips the
	// check (tests of the engine alone).
	Owner *Owner
	// TakeOver makes a folder another installation owns this one's: a new
	// device id and a first sync that keeps the server's values (design D5).
	TakeOver bool
	// Settled, when set, is asked right before the push whether the folder
	// still holds what it held when the run started (ot vault watch). A save
	// that began during the run (an editor's empty first step, held for longer
	// than the read) makes it false: the run pushes and writes nothing and the
	// next one reads the whole save.
	Settled func() bool
	// AllowTrash lets a whole-vault sync trash more than MaxTrash tasks.
	AllowTrash bool
}

// Event is one line of the sync's output.
type Event struct {
	Kind string `json:"kind"`
	File string `json:"file,omitempty"`
	Task string `json:"task,omitempty"`
	Text string `json:"text"`
}

// Report is what a sync did (spec "Vault commands, output and scope").
type Report struct {
	Written   int      `json:"written"`
	Created   int      `json:"created"`
	Updated   int      `json:"updated"`
	Trashed   int      `json:"trashed"`
	Conflicts int      `json:"conflicts"`
	Warnings  []string `json:"warnings"`
	Cursor    int64    `json:"cursor"`
	Events    []Event  `json:"events"`
	// Projects and Tasks count what the vault holds after the sync.
	Projects int `json:"projects"`
	Tasks    int `json:"tasks"`
	// Notes counts what the sync did to standalone notes; absent while the
	// vault's notes are off (OpenSpec change vault-notes).
	Notes *NoteCounts `json:"notes,omitempty"`
	// Planned lists the ops a dry run would push; Files the files it would write.
	Planned []Op     `json:"planned,omitempty"`
	Files   []string `json:"files,omitempty"`
}

func (r *Report) event(kind, file, task, format string, args ...any) {
	r.Events = append(r.Events, Event{Kind: kind, File: file, Task: task, Text: fmt.Sprintf(format, args...)})
}

func (r *Report) warn(format string, args ...any) {
	r.Warnings = append(r.Warnings, fmt.Sprintf(format, args...))
}

// engine is one run of a sync.
type engine struct {
	o    Options
	st   *State
	t    Transport
	clk  clock
	rep  *Report
	base Store // the last-synced account
	app  Store // base plus what was pulled, then plus the vault's own ops
	// startCursor is the cursor the run began with; ids of new entities are
	// derived from it so a retried run makes the same ids.
	startCursor int64
	reseed      []Op
	refused     map[string]bool  // op id → refused by the server
	stamped     map[string]int64 // op id → timestamp after a clock_skew retry

	disk    map[string][]byte // every vault file on disk by slash path
	changed map[string]bool   // files whose hash differs from the last write
	parsed  map[string]*Doc   // changed files, parsed
	fileOf  map[string]string // parsed path → project id ("" Inbox)
	skip    map[string]bool   // parsed paths whose project is gone: not merged
	bodies  map[string]map[string]map[string]any
	order   []string // entity:id in the order bodies were first touched
	fresh   map[string]bool
	conf    map[string][]string // conflict file → lines to append
	ops     []Op
	tn      *notesState // the linked TaskNotes folder, nil when none
	// retouch are projects whose file is printed again whatever changed.
	retouch map[string]bool
	// takeOver is a first sync after taking the folder over: a line that
	// differs from the server goes to the conflict file (design D5).
	takeOver bool
	// pending are files iCloud has not downloaded yet: only a `.<name>.icloud`
	// placeholder is on disk. They are neither read nor written.
	pending map[string]bool
	// held: the half-saved files among pending, with their first hold time.
	held map[string]int64
	// raced are vault files saved while the run went on, and racedTasks the
	// tasks of task notes saved meanwhile: not written, and their values keep
	// their base so the next run merges the save.
	raced      map[string]bool
	racedTasks map[string]bool
	// freshLines are the ids given to new lines, by file and by the line's
	// text and its occurrence: a file saved during the run gets them still.
	freshLines map[string]map[string]string
	// sent are the tasks a whole vault found by the [opentodo:: <link>] of a
	// line sent with the plugin's Send line: the line takes the task's id and
	// the app's values (whole.go sentTask).
	sent map[string]bool
	// sn is the run's standalone notes, nil while the vault's notes are off.
	sn *standalone
	// tsAt stamps single ops ("entity:id:field") with a timestamp of their own
	// instead of the entity's: a note's body write (vault-notes D3).
	tsAt map[string]int64
	// whole is the whole-vault mode's reading of Obsidian's settings, and
	// wholePlaced the note each task line was found in this run (whole.go).
	whole       wholeConfig
	wholePlaced map[string]string
	// kept are a whole vault's notes on disk that are not read (excluded,
	// too big, not UTF-8): their lines stay where they were. appChanged are
	// the tasks changed in the app since the last sync, before this run's
	// edits (whole.go patchNote).
	kept, appChanged map[string]bool
}

// newView is a view of s with the run's crypter, zone and Notes/ reservation.
func (e *engine) newView(s Store, shared map[string]bool) *view {
	v := newView(s, e.o.Crypter, e.o.Loc, shared)
	v.notesDir = e.st.notesFence() != ""
	v.format, v.marks = e.st.Format, e.st.Marks
	return v
}

// Sync runs one sync of the vault in o.Dir.
func Sync(ctx context.Context, o Options) (*Report, error) {
	if o.Now == nil {
		o.Now = time.Now
	}
	if o.Loc == nil {
		o.Loc = time.Local
	}
	st := o.State
	if st == nil {
		var err error
		if st, err = LoadState(o.Dir); err != nil {
			return nil, err
		}
	}
	takeOver := false
	if err := st.CheckOwner(o.Owner, o.Now().In(o.Loc)); err != nil {
		if !o.TakeOver {
			return nil, err
		}
		st.takeOver()
		takeOver = true
	}
	if st.Notes && !st.NotesSeeded && st.Cursor > 0 && !o.DryRun {
		// Notes were turned on: pull once from the start for the notes the
		// store skipped while they were off (vault-notes D5). Ops already in
		// the store fold in again without changing anything.
		st.Cursor, st.BackfillAck = 0, 0
	}
	base := st.Store
	if len(st.Held) > 0 {
		// Files saved during the last sync merge against what they were
		// printed from; the app's newer values stay in the store.
		base = st.Store.Clone()
		for entity, rows := range st.Held {
			if base[entity] == nil {
				base[entity] = map[string]Row{}
			}
			maps.Copy(base[entity], rows)
		}
	}
	st.Held = nil
	e := &engine{o: o, st: st, takeOver: takeOver, t: o.Transport, rep: &Report{Warnings: []string{}, Events: []Event{}},
		base: base, app: st.Store.Clone(), startCursor: st.Cursor,
		refused: map[string]bool{}, stamped: map[string]int64{}, conf: map[string][]string{},
		bodies: map[string]map[string]map[string]any{}, fresh: map[string]bool{}, retouch: map[string]bool{},
		raced: map[string]bool{}, racedTasks: map[string]bool{}, freshLines: map[string]map[string]string{}, sent: map[string]bool{}, tsAt: map[string]int64{}}
	e.clk = clock{st: st, now: o.Now}
	if st.Whole && st.Format.sb() {
		e.whole = loadSpaceConfig(st.Tag, st.Exclude)
	} else if st.Whole {
		e.whole = loadWholeConfig(o.Dir, st.Exclude)
	}
	if err := e.loadNotes(); err != nil {
		return nil, err
	}
	if err := e.scan(); err != nil {
		return nil, err
	}
	if err := e.scanNotes(); err != nil {
		return nil, err
	}
	if err := e.scanStandalone(); err != nil {
		return nil, err
	}
	if err := e.pull(ctx); err != nil {
		return nil, err
	}
	if st.Whole {
		e.appChanged = e.changedInApp()
	}
	if err := e.checkNoteLimits(); err != nil {
		return nil, err
	}
	e.matchNotes()
	if !o.ReadOnly {
		if err := e.mergeAll(); err != nil {
			return nil, err
		}
	}
	e.ops = append(e.reseed, e.build()...)
	// Optimistic: the vault's ops applied locally to check the task limit.
	trial := e.app.Clone()
	for _, op := range e.ops {
		trial.Apply(op)
	}
	if n := countTasks(trial, st); n > MaxTasks {
		return nil, &LimitError{Msg: fmt.Sprintf("the vault would hold %d tasks; the limit is %d", n, MaxTasks)}
	}
	if o.DryRun {
		e.rep.Planned = e.ops
		e.app = trial
		if err := e.planAll(true); err != nil {
			return nil, err
		}
		if te := e.trashBrake(trial); te != nil {
			e.rep.warn("%s; it stops until you allow it", strings.TrimSuffix(te.Error(), "; nothing was changed"))
		}
		e.rep.Cursor = e.startCursor
		return e.rep, nil
	}
	if te := e.trashBrake(trial); te != nil {
		return nil, te
	}
	if !o.ReadOnly && len(e.ops) > 0 {
		if testHookBeforePush != nil {
			testHookBeforePush()
		}
		// A file read in the middle of a save (an editor's empty first step)
		// must not turn into ops: re-read the files the merge used, and when
		// one changed meanwhile push nothing, write nothing and keep the state,
		// so the next sync reads the whole save.
		if saved := e.savedSinceRead(); len(saved) > 0 {
			return e.skippedReport(saved), nil
		}
		if o.Settled != nil && !o.Settled() {
			return e.skippedReport(sortedKeys(e.changed)), nil
		}
		if err := e.push(ctx, e.ops); err != nil {
			return nil, err
		}
	}
	for _, op := range e.ops {
		if e.refused[op.ID] {
			continue
		}
		if ts, ok := e.stamped[op.ID]; ok {
			op.TS = ts
		}
		e.app.Apply(op)
	}
	e.staleNotes()
	if err := e.planAll(false); err != nil {
		return nil, err
	}
	e.saveBase()
	st.Initialized = true
	if st.Notes {
		st.NotesSeeded = true
	}
	if o.Owner != nil {
		owner := *o.Owner
		st.Owner, st.LeaseUntil = &owner, o.Now().Add(Lease).UnixMilli()
	}
	if err := st.Save(o.Dir); err != nil {
		return nil, err
	}
	e.rep.Cursor = st.Cursor
	return e.rep, nil
}

// mergeAll turns the changed files into edits of the app.
func (e *engine) mergeAll() error {
	if e.st.Whole {
		return e.mergeWhole()
	}
	if err := e.merge(); err != nil {
		return err
	}
	return e.mergeStandalone()
}

// planAll writes the notes, the standalone notes and the vault's files.
func (e *engine) planAll(dry bool) error {
	if err := e.planNotes(dry); err != nil {
		return err
	}
	if err := e.planStandalone(dry); err != nil {
		return err
	}
	return e.planFiles(dry)
}

// planFiles writes the vault's files: the project files, or in a whole
// vault the notes' changed task lines.
func (e *engine) planFiles(dry bool) error {
	if e.st.Whole {
		return e.planWhole(dry)
	}
	return e.plan(dry)
}

// countTasks counts the tasks the vault prints: open tasks of live projects
// and the Inbox, and completed ones that keep their line.
func countTasks(s Store, st *State) int {
	v := newView(s, nil, time.UTC, nil)
	n := 0
	for _, id := range s.IDs("task") {
		r := s.Get("task", id)
		if !r.Live() {
			continue
		}
		if p := r.Str("project_id"); p != "" && !v.projectLive(p) {
			continue
		}
		if r.Set("completed_at") && st.Printed[id] == "" {
			continue
		}
		n++
	}
	return n
}

// vaultFile reports a path the vault reads: a `.md` file outside hidden
// folders that is not a conflict file.
func vaultFile(rel string) bool {
	if !strings.HasSuffix(rel, ".md") || strings.HasSuffix(rel, ".conflict.md") {
		return false
	}
	for part := range strings.SplitSeq(rel, "/") {
		if strings.HasPrefix(part, ".") {
			return false
		}
	}
	return true
}

// scanFiles reads every vault file of dir. fences are slash paths below dir
// never read as project files: a linked TaskNotes folder, and Notes/ while
// the vault's standalone notes are on ("" entries are ignored).
func scanFiles(dir string, fences ...string) (map[string][]byte, error) {
	fenced := map[string]bool{}
	for _, f := range fences {
		if f != "" {
			fenced[f] = true
		}
	}
	out := map[string][]byte{}
	err := filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, _ := filepath.Rel(dir, p)
		rel = filepath.ToSlash(rel)
		if d.IsDir() {
			if rel != "." && (strings.HasPrefix(d.Name(), ".") || fenced[rel]) {
				return filepath.SkipDir
			}
			return nil
		}
		if !d.Type().IsRegular() || !vaultFile(rel) {
			return nil
		}
		b, err := os.ReadFile(p)
		if err != nil {
			return err
		}
		out[rel] = b
		return nil
	})
	return out, err
}

// inOtherVault reports a note of a SilverBullet space inside a folder that is
// a vault of its own (a vault folder `Tasks/` in the space): that vault syncs
// its lines, the space never reads them. seen caches the folders looked at.
func (e *engine) inOtherVault(p string, seen map[string]bool) bool {
	for d := wholeDir(p); d != ""; d = wholeDir(d) {
		v, ok := seen[d]
		if !ok {
			_, err := os.Stat(filepath.Join(e.o.Dir, filepath.FromSlash(d), StateDir, stateFile))
			v = err == nil
			seen[d] = v
		}
		if v {
			return true
		}
	}
	return false
}

// templatePage reports a SilverBullet template, a page tagged meta/template
// (in its front matter or as #meta/template): a space never reads it, so the
// pages made from it do not copy a task's id.
func templatePage(b []byte) bool {
	if bytes.Contains(b, []byte("#meta/template")) {
		return true
	}
	text := strings.ReplaceAll(string(b), "\r\n", "\n")
	if rest, ok := strings.CutPrefix(text, "---\n"); ok {
		if fm, _, ok := strings.Cut(rest, "\n---"); ok && strings.Contains(fm, "meta/template") {
			return true
		}
	}
	return false
}

// scan reads the folder, finds the files changed since the last write and
// checks the file limits.
func (e *engine) scan() error {
	fence := ""
	if e.tn != nil {
		fence = e.tn.fence
	}
	disk, err := scanFiles(e.o.Dir, fence, e.st.notesFence(), e.st.Format.fence())
	if err != nil {
		return err
	}
	e.kept = map[string]bool{}
	if e.st.Whole {
		inVault := map[string]bool{}
		for p := range disk {
			if e.whole.excluded(p) || e.whole.space() && (e.inOtherVault(p, inVault) || templatePage(disk[p])) {
				delete(disk, p)
				e.kept[p] = true
			}
		}
	}
	e.disk = disk
	e.pending = map[string]bool{}
	e.held = map[string]int64{}
	for _, p := range sortedKeys(e.st.Files) {
		if _, ok := disk[p]; ok {
			continue
		}
		if _, err := os.Stat(filepath.Join(e.o.Dir, filepath.FromSlash(icloudPlaceholder(p)))); err == nil {
			e.pending[p] = true
			e.rep.event("skipped", p, "", "skipped %s: it is not downloaded to this device yet", p)
		}
	}
	e.changed = map[string]bool{}
	paths := make([]string, 0, len(disk))
	for p := range disk {
		paths = append(paths, p)
	}
	sort.Strings(paths)
	for _, p := range paths {
		b := disk[p]
		if fs, ok := e.st.Files[p]; ok && fs.Hash == hashOf(b) {
			continue
		}
		if e.st.Whole && len(b) > MaxFileBytes {
			// A big note in a whole vault is left alone, not a stop.
			e.rep.warn("%s is larger than 1 MB; its task lines are not synced", p)
			delete(e.disk, p)
			e.kept[p] = true
			continue
		}
		if e.st.Whole && (!utf8.Valid(b) || bytes.Contains(b, []byte("\uFFFD"))) {
			// Rewriting it could change bytes that are not text.
			e.rep.warn("%s is not plain UTF-8 text; its task lines are not synced", p)
			delete(e.disk, p)
			e.kept[p] = true
			continue
		}
		if len(b) > MaxFileBytes {
			return &LimitError{Msg: fmt.Sprintf("%s is larger than 1 MB, the limit for a vault file", p)}
		}
		lines := 0
		for l := range strings.SplitSeq(string(b), "\n") {
			if e.st.Format.isTask(l) {
				lines++
			}
		}
		if lines > MaxFileLines && e.st.Whole {
			e.rep.warn("%s holds %d task lines, more than %d; its task lines are not synced", p, lines, MaxFileLines)
			delete(e.disk, p)
			e.kept[p] = true
			continue
		}
		if lines > MaxFileLines {
			return &LimitError{Msg: fmt.Sprintf("%s holds %d task lines; the limit for a vault file is %d", p, lines, MaxFileLines)}
		}
		e.changed[p] = true
	}
	e.holdHalfSaved()
	return nil
}

// holdHalfSaved holds the half-saved files (halfSaved) like files not
// downloaded yet: neither read nor written, their base kept, read next sync.
func (e *engine) holdHalfSaved() {
	// A file that held text when the sync last wrote it and is empty now, or
	// cut short of it (cutShort), is an editor's save in progress (the file
	// cut to nothing, or written part way, before its text). Every
	// later check would see the same empty file, so read as it is it would trash
	// the file's tasks and write over the save. It is held like a file not
	// downloaded yet: neither read nor written, its base kept, read next sync.
	for _, p := range e.halfSaved() {
		empty := len(e.disk[p]) == 0
		delete(e.disk, p)
		delete(e.changed, p)
		e.pending[p] = true
		if empty {
			e.rep.event("skipped", p, "", "skipped %s: it is empty, as while a file is being saved; the next sync reads it", p)
		} else {
			e.rep.event("skipped", p, "", "skipped %s: it ends short of what was written, as while a file is being saved; the next sync reads it", p)
		}
	}
}

// halfSavedHold is how long an empty file stays held as half saved: longer
// than any editor's two-step save, short enough that a file emptied on
// purpose syncs as empty soon.
const halfSavedHold = 5 * time.Minute

// halfSaved lists the vault files that look like an editor's first save step:
// empty now, holding text when the last sync wrote them, and not emptied
// because all their lines moved to other files (the Inbox's last line into a
// project: the moved lines carry their ids). A held file stays held while it
// is empty, up to halfSavedHold from its first hold (a watch can sync again
// within the save); then it was emptied on purpose and syncs as it is. A hold
// time in the future (a clock set back since) ends the hold. Each
// one's first hold time is recorded in e.held.
func (e *engine) halfSaved() []string {
	var out []string
	empty := hashOf(nil)
	now := e.o.Now().UnixMilli()
	for _, p := range sortedKeys(e.disk) {
		fs, ok := e.st.Files[p]
		b := e.disk[p]
		if !ok || fs.Hash == empty || (fs.Hash != "" && fs.Hash == hashOf(b)) {
			continue
		}
		// A whole vault holds only emptied notes: it keeps no prefixes of
		// the person's notes, and a note without a last line end that got
		// shorter would otherwise wait out the hold.
		if len(b) != 0 && (e.st.Whole || !cutShort(b, fs)) {
			continue
		}
		// An empty file is held unless every task it lost is in another file
		// (a move); a file cut short only when it lost a task line that is in
		// no other file, as only then could reading it trash anything.
		missing, elsewhere := e.lostLines(p, b)
		if len(b) == 0 && missing > 0 && elsewhere || len(b) != 0 && (missing == 0 || elsewhere) {
			continue
		}
		switch {
		case fs.Hash == "" && fs.Held != 0 && now >= fs.Held && now-fs.Held < halfSavedHold.Milliseconds():
			e.held[p] = fs.Held
		case fs.Hash != "":
			e.held[p] = now
		default:
			continue
		}
		out = append(out, p)
	}
	return out
}

// cutShort reports whether b looks like the file fs was written as, cut short
// by a save in progress: shorter than what was written, and everything up to
// its last line end a prefix of it that ends at a line end. Past
// maxPrefixes lines (no prefixes kept), a shorter file without its last line
// end counts as cut short.
func cutShort(b []byte, fs FileState) bool {
	if fs.Size == 0 || len(b) == 0 || len(b) >= fs.Size {
		return false
	}
	if len(fs.Prefixes) == 0 {
		return b[len(b)-1] != '\n'
	}
	k := bytes.LastIndexByte(b, '\n') + 1
	if k == 0 {
		return true // cut inside the first line
	}
	return slices.Contains(fs.Prefixes, prefixHash(b[:k]))
}

// lostLines counts the tasks printed in file p that cur (the file now) no
// longer holds, and reports whether every one of them is in another file
// (lines cut out of p to move them).
func (e *engine) lostLines(p string, cur []byte) (missing int, elsewhere bool) {
	elsewhere = true
	for id, at := range e.st.Printed {
		if at != p {
			continue
		}
		if e.st.Format.holdsID(cur, id) {
			continue
		}
		missing++
		found := false
		for q, b := range e.disk {
			if q != p && e.st.Format.holdsID(b, id) {
				found = true
				break
			}
		}
		if !found {
			elsewhere = false
		}
	}
	return missing, elsewhere
}

// savedSinceRead lists the files the merge read as changed that no longer
// hold what it read: vault files, and standalone note files when notes are on.
func (e *engine) savedSinceRead() []string {
	var out []string
	still := func(p string, read []byte) {
		b, err := os.ReadFile(filepath.Join(e.o.Dir, filepath.FromSlash(p)))
		if err != nil || !bytes.Equal(b, read) {
			out = append(out, p)
		}
	}
	for _, p := range sortedKeys(e.changed) {
		still(p, e.disk[p])
	}
	if e.sn != nil {
		recorded := map[string]string{}
		for _, rec := range e.st.NoteFiles {
			recorded[rec.Path] = rec.Hash
		}
		for _, p := range sortedKeys(e.sn.disk) {
			if raw := e.sn.disk[p].raw; recorded[p] != hashOf(raw) {
				still(p, raw)
			}
		}
	}
	return out
}

// skippedReport is the report of a sync that stopped before its push
// because files were saved while it read them: nothing was sent or written.
func (e *engine) skippedReport(saved []string) *Report {
	rep := &Report{Warnings: e.rep.Warnings, Events: []Event{}, Cursor: e.startCursor}
	for _, p := range saved {
		rep.event("skipped", p, "", "skipped %s: it was saved while the sync read it; the next sync reads it", p)
	}
	return rep
}

// saveBase makes the app the new base, except for what a read-only run left
// pending: the rows of tasks and projects in files not merged keep their old
// base so the next run still sees the file's edits.
func (e *engine) saveBase() {
	next := e.app.Clone()
	// Files not downloaded yet keep their base too: once they arrive, their
	// edits merge against what they were printed from.
	pendingFile := map[string]bool{}
	for p := range e.pending {
		// A half-saved file's base is held in State.Held instead (holdRaced):
		// the store takes the app's values, so a change made in the app while
		// the file is held still counts as one once the save is read.
		if _, half := e.held[p]; !half {
			pendingFile[p] = true
		}
	}
	if e.o.ReadOnly {
		for p := range e.changed {
			pendingFile[p] = true
		}
	}
	keep := func(entity, id string) {
		if row, ok := e.base[entity][id]; ok {
			if next[entity] == nil {
				next[entity] = map[string]Row{}
			}
			next[entity][id] = row
		}
	}
	for id, p := range e.st.Printed {
		if pendingFile[p] {
			keep("task", id)
		}
	}
	for p := range pendingFile {
		if fs, ok := e.st.Files[p]; ok && fs.Project != "" {
			keep("project", fs.Project)
		}
	}
	if e.o.ReadOnly && e.tn != nil {
		for p := range e.tn.changed {
			if id := e.tn.taskOf[p]; id != "" {
				keep("task", id)
			}
		}
	}
	e.st.Store = next
	e.holdRaced()
	e.holdNoteBases()
}

// holdRaced keeps, for the next sync, the rows a file or task note saved
// during this run, or a half-saved file held, was printed from (State.Held);
// the store moves on.
func (e *engine) holdRaced() {
	hold := func(entity, id string) {
		row, ok := e.base[entity][id]
		if !ok {
			return
		}
		if e.st.Held == nil {
			e.st.Held = Store{}
		}
		if e.st.Held[entity] == nil {
			e.st.Held[entity] = map[string]Row{}
		}
		e.st.Held[entity][id] = row
	}
	// Files saved during this run, and half-saved files held (halfSaved) for
	// as long as they stay held.
	heldFile := func(p string) bool {
		_, half := e.held[p]
		return e.raced[p] || half
	}
	for id, p := range e.st.Printed {
		if heldFile(p) {
			hold("task", id)
		}
	}
	for _, p := range sortedKeys(e.st.Files) {
		if fs := e.st.Files[p]; heldFile(p) && fs.Project != "" {
			hold("project", fs.Project)
		}
	}
	for id := range e.racedTasks {
		hold("task", id)
	}
}

// Status is what `ot vault status` shows without the server.
type Status struct {
	Device    string   `json:"device"`
	Profile   string   `json:"profile"`
	Server    string   `json:"server"`
	Cursor    int64    `json:"cursor"`
	Changed   []string `json:"changed"`
	Missing   []string `json:"missing"`
	Conflicts []string `json:"conflicts"`
}

// ReadStatus lists the files changed since the last sync and the conflict
// files, reading only the folder.
func ReadStatus(dir string) (*Status, error) {
	st, err := LoadState(dir)
	if err != nil {
		return nil, err
	}
	var tnDir, fence string
	if st.TaskNotes != nil {
		tnDir = st.TaskNotes.Dir(dir)
		vabs, _ := filepath.Abs(dir)
		nabs, _ := filepath.Abs(tnDir)
		if rel, err := filepath.Rel(vabs, nabs); err == nil && rel != "." && !strings.HasPrefix(rel, "..") {
			fence = filepath.ToSlash(rel)
		}
	}
	disk, err := scanFiles(dir, fence, st.notesFence(), st.Format.fence())
	if err != nil {
		return nil, err
	}
	out := &Status{Device: st.Device, Profile: st.Profile, Server: st.Server, Cursor: st.Cursor, Changed: []string{}, Missing: []string{}, Conflicts: []string{}}
	for p, b := range disk {
		if fs, ok := st.Files[p]; !ok || fs.Hash != hashOf(b) {
			out.Changed = append(out.Changed, p)
		}
	}
	for p := range st.Files {
		if _, ok := disk[p]; !ok {
			out.Missing = append(out.Missing, p)
		}
	}
	_ = filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() && p != dir && strings.HasPrefix(d.Name(), ".") {
			return filepath.SkipDir
		}
		if !d.IsDir() && strings.HasSuffix(d.Name(), ".conflict.md") {
			rel, _ := filepath.Rel(dir, p)
			out.Conflicts = append(out.Conflicts, filepath.ToSlash(rel))
		}
		return nil
	})
	if st.TaskNotes != nil {
		notesStatus(dir, tnDir, fence, st.TaskNotes, out)
	}
	if st.notesFence() != "" {
		standaloneStatus(dir, st, out)
	}
	sort.Strings(out.Changed)
	sort.Strings(out.Missing)
	sort.Strings(out.Conflicts)
	return out, nil
}

// notesStatus adds the task notes changed or missing since the last sync,
// named as the sync names them.
func notesStatus(dir, tnDir, fence string, tn *TaskNotesState, out *Status) {
	name := func(p string) string {
		if fence != "" {
			return fence + "/" + p
		}
		return filepath.ToSlash(filepath.Join(tnDir, filepath.FromSlash(p)))
	}
	set, _, err := LoadTNSettings(tnDir)
	if err != nil {
		set = DefaultTNSettings()
	}
	tracked := map[string]bool{}
	for _, p := range tn.Notes {
		tracked[p] = true
	}
	onDisk := map[string]bool{}
	vabs, _ := filepath.Abs(dir)
	root, _ := filepath.Abs(tnDir)
	_ = filepath.WalkDir(root, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if d.IsDir() {
			if p != root && (strings.HasPrefix(d.Name(), ".") || p == vabs) {
				return filepath.SkipDir
			}
			return nil
		}
		if !strings.HasSuffix(d.Name(), ".md") || strings.HasSuffix(d.Name(), ".conflict.md") {
			return nil
		}
		rel, _ := filepath.Rel(root, p)
		rel = filepath.ToSlash(rel)
		b, err := os.ReadFile(p)
		if err != nil {
			return nil
		}
		onDisk[rel] = true
		if tn.Hashes[rel] == hashOf(b) {
			return nil
		}
		if tracked[rel] || set.isTaskNote(ParseFront(string(b))) {
			out.Changed = append(out.Changed, name(rel))
		}
		return nil
	})
	for p := range tracked {
		if !onDisk[p] {
			out.Missing = append(out.Missing, name(p))
		}
	}
}

// ErrAlreadyVault and ErrHasNotes are init refusals (exit 2).
var (
	ErrAlreadyVault = errors.New("already a vault")
	ErrHasNotes     = errors.New("holds Markdown files")
)

// CheckInit reports whether dir may become a vault: not already one, and
// without `.md` files unless adopt is set.
func CheckInit(dir string, adopt bool) error {
	if _, err := os.Stat(filepath.Join(dir, StateDir)); err == nil {
		return ErrAlreadyVault
	}
	if adopt {
		return nil
	}
	disk, err := scanFiles(dir, "")
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	if len(disk) > 0 {
		return ErrHasNotes
	}
	return nil
}

// icloudPlaceholder is the file iCloud Drive leaves in place of a file it has
// not downloaded yet: `.<name>.icloud` beside it (design, Risks).
func icloudPlaceholder(p string) string {
	return path.Join(path.Dir(p), "."+path.Base(p)+".icloud")
}

// stem is a file's name without `.md`.
func stem(p string) string { return strings.TrimSuffix(path.Base(p), ".md") }
