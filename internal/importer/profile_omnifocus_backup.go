package importer

import (
	"archive/zip"
	"bytes"
	"cmp"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/recurrence"
)

// OmniFocus backup (OpenSpec change omnifocus-backup-import): the database
// package OmniFocus writes as a backup (.ofocus-backup) or keeps as its
// database (.ofocus), compressed to a ZIP because a browser uploads files, not
// folders. The package holds a master transaction
// "00000000000000=<id>+<id>.zip" and dated ones "<yyyyMMddHHmmss>=….zip", each
// a ZIP of one contents.xml in the OmniFocus v2 namespace; replayed in name
// order they give the database as OmniFocus last saved it. Unlike the CSV it
// keeps folders, repeat rules and the order of actions. Omni publishes no
// schema: the element names follow the community notes at
// github.com/tomzx/ofocus-format (branch 2.0) and were checked against
// hand-built files, not a real user's backup.
//
// The file is untrusted: archives are read in memory under the archive
// budget (design D1), and the XML is refused with a DOCTYPE, past
// ofMaxDepth or when malformed (D3).

const (
	omnifocusBackupFormat = "omnifocus-backup"
	omnifocusNamespace    = "http://www.omnigroup.com/namespace/OmniFocus/v2"
	// ofMaxDepth bounds the nesting of a contents.xml (a record is at most
	// five levels deep: root, task, note, text, paragraph, run, literal).
	ofMaxDepth = 64
	// ofMaxElements bounds the elements kept in memory across a backup's
	// transactions: an action takes about twenty, so MaxRows actions fit.
	ofMaxElements = 2_000_000
)

// ofTransactionName is the base name of a transaction archive in the package.
var ofTransactionName = regexp.MustCompile(`^[0-9]{14}=[A-Za-z0-9_+=.-]*\.zip$`)

var errOFEncrypted = &FileError{"this OmniFocus database is encrypted and cannot be read; upload a Backup Document from File → Export (compressed to a ZIP), or OmniFocus's CSV export"}

type omnifocusBackupProfile struct{}

func (omnifocusBackupProfile) Name() string { return omnifocusBackupFormat }
func (omnifocusBackupProfile) Description() string {
	return "OmniFocus: a backup (.ofocus-backup) compressed to a ZIP, or its contents.xml"
}

// Detect accepts a contents.xml: an <omnifocus> root in the v2 namespace
// near the start of the file.
func (omnifocusBackupProfile) Detect(data []byte) bool {
	if len(data) > 4096 {
		data = data[:4096]
	}
	i := bytes.Index(data, []byte("<omnifocus"))
	return i >= 0 && bytes.Contains(data[i:], []byte(omnifocusNamespace))
}

func (omnifocusBackupProfile) Read(rd io.Reader, opts Options) (*Parsed, error) {
	data, err := io.ReadAll(rd)
	if err != nil {
		return nil, err
	}
	db := newOFDatabase()
	if err := db.apply(data); err != nil {
		return nil, err
	}
	return db.parsed(opts.Location()), nil
}

// isOmniFocusArchive reports whether a ZIP's entries are an OmniFocus package.
func isOmniFocusArchive(entries []archiveEntry) bool {
	for _, e := range entries {
		if ofTransactionName.MatchString(path.Base(e.name)) {
			return true
		}
	}
	return false
}

// parseOmniFocusArchive replays the package's transactions in name order.
// Each inner ZIP unpacks within what the outer archive and the transactions
// before it left of the same budget.
func parseOmniFocusArchive(entries []archiveEntry, opts Options) (*Parsed, error) {
	if f := formatProfile(opts.Format); f != "" && f != omnifocusBackupFormat && f != omnifocusFormat {
		return nil, &FileError{fmt.Sprintf("format %s does not match the archive (an OmniFocus backup)", opts.Format)}
	}
	limit := opts.maxBytesOrDefault() * archiveExpansion
	var total int64
	var txs []archiveEntry
	for _, e := range entries {
		total += int64(len(e.data))
		base := path.Base(e.name)
		if base == "encrypted" {
			return nil, errOFEncrypted
		}
		if ofTransactionName.MatchString(base) {
			txs = append(txs, e)
		}
	}
	slices.SortStableFunc(txs, func(a, b archiveEntry) int { return cmp.Compare(path.Base(a.name), path.Base(b.name)) })
	db := newOFDatabase()
	for _, e := range txs {
		doc, err := ofContents(e.data, limit-total, limit)
		if err != nil {
			return nil, fmt.Errorf("%s: %w", path.Base(e.name), err)
		}
		if doc == nil {
			continue
		}
		total += int64(len(doc))
		if err := db.apply(doc); err != nil {
			return nil, fmt.Errorf("%s: %w", path.Base(e.name), err)
		}
	}
	if len(db.order) == 0 {
		return nil, &FileError{"the OmniFocus backup holds no readable transaction"}
	}
	out := db.parsed(opts.Location())
	out.Format = omnifocusBackupFormat
	if len(out.Rows) > MaxRows {
		return nil, ErrTooManyRows
	}
	return out, nil
}

// ofContents reads the contents.xml at the root of one transaction ZIP,
// unpacking at most budget bytes; nil when the ZIP holds none (a merge
// marker). Other entries, such as attachments, are not unpacked. limit is
// the whole import's unpacked limit, which the refusal names.
func ofContents(data []byte, budget, limit int64) ([]byte, error) {
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, errOFEncrypted // an encrypted transaction is not a ZIP
	}
	if len(zr.File) > MaxArchiveEntries {
		return nil, &FileError{fmt.Sprintf("the archive has more than %d entries", MaxArchiveEntries)}
	}
	tooLarge := &FileError{fmt.Sprintf("the archive is too large when unpacked (more than %d MB)", limit>>20)}
	for _, f := range zr.File {
		if f.Name != "contents.xml" {
			continue
		}
		if budget <= 0 || f.UncompressedSize64 > uint64(budget) {
			return nil, tooLarge
		}
		rc, err := f.Open()
		if err != nil {
			return nil, &FileError{fmt.Sprintf("cannot read contents.xml: %v", err)}
		}
		// The declared size can lie: enforce the budget on what is read.
		b, err := io.ReadAll(io.LimitReader(rc, budget+1))
		_ = rc.Close() // a read-only entry: its errors surfaced in ReadAll
		if err != nil {
			return nil, &FileError{fmt.Sprintf("cannot read contents.xml: %v", err)}
		}
		if int64(len(b)) > budget {
			return nil, tooLarge
		}
		return b, nil
	}
	return nil, nil
}

// ofNode is one XML element of a record.
type ofNode struct {
	name     string
	attrs    map[string]string
	text     strings.Builder
	children []*ofNode
}

func (n *ofNode) child(name string) *ofNode {
	for _, c := range n.children {
		if c.name == name {
			return c
		}
	}
	return nil
}

// val is the trimmed text of the named child ("" when absent).
func (n *ofNode) val(name string) string {
	if c := n.child(name); c != nil {
		return strings.TrimSpace(c.text.String())
	}
	return ""
}

// ref is the idref of the named child ("" when absent).
func (n *ofNode) ref(name string) string {
	if c := n.child(name); c != nil {
		return c.attrs["idref"]
	}
	return ""
}

// ofDatabase is the state the transactions build: the latest record of each
// kind and id.
type ofDatabase struct {
	records map[string]map[string]*ofNode
	order   []string // record keys in first-seen order, for a stable result
	seen    map[string]bool
	// elements counts the elements read, against ofMaxElements.
	elements int
}

var ofKinds = []string{"folder", "task", "context", "task-to-tag"}

func newOFDatabase() *ofDatabase {
	db := &ofDatabase{records: map[string]map[string]*ofNode{}, seen: map[string]bool{}}
	for _, k := range ofKinds {
		db.records[k] = map[string]*ofNode{}
	}
	return db
}

// apply reads one contents.xml and applies its records.
func (db *ofDatabase) apply(data []byte) error {
	d := xml.NewDecoder(bytes.NewReader(data))
	d.Strict = true
	// No d.Entity map: only the five predefined entities are known, and an
	// unknown one is a syntax error. External entities are never fetched.
	var stack []*ofNode
	rootSeen := false
	count := 0
	for {
		tok, err := d.Token()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return &FileError{fmt.Sprintf("the OmniFocus contents.xml is not readable XML: %v", err)}
		}
		switch t := tok.(type) {
		case xml.Directive:
			return &FileError{"the OmniFocus contents.xml has a document type declaration, which OmniFocus never writes"}
		case xml.StartElement:
			if !rootSeen {
				if t.Name.Local != "omnifocus" || t.Name.Space != omnifocusNamespace {
					return &FileError{"the file is not an OmniFocus contents.xml"}
				}
				rootSeen = true
				stack = append(stack, &ofNode{name: "omnifocus"})
				continue
			}
			if len(stack) == 0 {
				return &FileError{"the OmniFocus contents.xml has more than one root element"}
			}
			if len(stack) >= ofMaxDepth {
				return &LimitError{fmt.Sprintf("the OmniFocus contents.xml is nested more than %d levels deep", ofMaxDepth)}
			}
			if _, known := db.records[t.Name.Local]; len(stack) == 1 && !known {
				// A setting, perspective, alarm or attachment record: not imported.
				if err := d.Skip(); err != nil {
					return &FileError{fmt.Sprintf("the OmniFocus contents.xml is not readable XML: %v", err)}
				}
				continue
			}
			db.elements++
			if db.elements > ofMaxElements {
				return &LimitError{fmt.Sprintf("the OmniFocus backup has more than %d XML elements", ofMaxElements)}
			}
			n := &ofNode{name: t.Name.Local}
			if len(t.Attr) > 0 {
				n.attrs = make(map[string]string, len(t.Attr))
			}
			for _, a := range t.Attr {
				n.attrs[a.Name.Local] = a.Value
			}
			if len(stack) > 1 {
				parent := stack[len(stack)-1]
				parent.children = append(parent.children, n)
			}
			stack = append(stack, n)
		case xml.EndElement:
			if len(stack) == 0 {
				continue
			}
			n := stack[len(stack)-1]
			stack = stack[:len(stack)-1]
			if len(stack) == 1 { // a record, child of the root
				count++
				if count > MaxRows*4 {
					return ErrTooManyRows
				}
				db.record(n)
			}
		case xml.CharData:
			if len(stack) > 1 {
				stack[len(stack)-1].text.Write(t)
			}
		}
	}
	if !rootSeen {
		return &FileError{"the file is not an OmniFocus contents.xml"}
	}
	return nil
}

// record applies one top-level element by its op (design D2).
func (db *ofDatabase) record(n *ofNode) {
	byID, ok := db.records[n.name]
	id := n.attrs["id"]
	if !ok || id == "" {
		return
	}
	switch n.attrs["op"] {
	case "", "add", "update":
		byID[id] = n
		key := n.name + "\x00" + id
		if !db.seen[key] {
			db.seen[key] = true
			db.order = append(db.order, key)
		}
	case "delete":
		delete(byID, id)
	}
}

// parsed turns the database into rows, depth first and in rank order (D5).
// Parents come from the walk, not from the file's references, so a cycle in
// the file cannot make one; the walk keeps its own stack, so a deep outline
// cannot exhaust the goroutine's.
func (db *ofDatabase) parsed(loc *time.Location) *Parsed {
	r := &ofBackupReader{db: db, loc: loc, out: &Parsed{}, children: map[string][]*ofNode{}, folderKids: map[string][]*ofNode{}}
	r.out.Notes = []string{"OmniFocus attachments, review intervals and perspectives are not imported; a sequential project arrives as an ordinary list"}
	r.index()
	roots := slices.Clone(r.folderKids[""])
	roots = append(roots, r.inbox...)
	r.walk(roots, ofPlace{})
	// What the walk did not reach: items whose folder or parent is missing,
	// or that sit in a cycle.
	for _, key := range db.order {
		kind, id, _ := strings.Cut(key, "\x00")
		if n := db.records[kind][id]; n != nil && !r.done[key] && (kind == "folder" || kind == "task") {
			r.walk([]*ofNode{n}, ofPlace{orphan: n.ref("folder") != "" || n.ref("task") != ""})
		}
	}
	return r.out
}

// ofPlace is where a walked item goes: its parent project (a folder or
// project), its project and its parent task, as source ids.
type ofPlace struct {
	parentProject, project, parentTask string
	orphan                             bool
}

func (r *ofBackupReader) walk(roots []*ofNode, at ofPlace) {
	type item struct {
		n  *ofNode
		at ofPlace
	}
	stack := make([]item, 0, len(roots))
	for i := len(roots) - 1; i >= 0; i-- {
		stack = append(stack, item{roots[i], at})
	}
	for len(stack) > 0 {
		it := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		if !r.mark(it.n) {
			continue
		}
		var kids []*ofNode
		var next ofPlace
		switch {
		case it.n.name == "folder":
			src := r.emitFolder(it.n, it.at)
			kids, next = r.folderKids[it.n.attrs["id"]], ofPlace{parentProject: src}
		case it.n.child("project") != nil:
			src := r.emitProject(it.n, it.at)
			kids, next = r.children[it.n.attrs["id"]], ofPlace{project: src}
		default:
			src := r.emitTask(it.n, it.at)
			kids, next = r.children[it.n.attrs["id"]], ofPlace{project: it.at.project, parentTask: src}
		}
		for i := len(kids) - 1; i >= 0; i-- {
			stack = append(stack, item{kids[i], next})
		}
	}
}

type ofBackupReader struct {
	db  *ofDatabase
	loc *time.Location
	out *Parsed
	// children are each task's direct subtasks and a project's actions;
	// folderKids each folder's folders and projects ("" the top level).
	children   map[string][]*ofNode
	folderKids map[string][]*ofNode
	inbox      []*ofNode
	tags       map[string][]string
	done       map[string]bool
	line       int
}

func ofRank(n *ofNode) int64 {
	v, _ := strconv.ParseInt(n.val("rank"), 10, 64)
	return v
}

func sortByRank(list []*ofNode) {
	slices.SortStableFunc(list, func(a, b *ofNode) int {
		if c := cmp.Compare(ofRank(a), ofRank(b)); c != 0 {
			return c
		}
		return cmp.Compare(a.attrs["id"], b.attrs["id"])
	})
}

func (r *ofBackupReader) index() {
	r.done = map[string]bool{}
	folders, tasks := r.db.records["folder"], r.db.records["task"]
	for _, key := range r.db.order {
		kind, id, _ := strings.Cut(key, "\x00")
		n := r.db.records[kind][id]
		if n == nil {
			continue
		}
		switch kind {
		case "folder":
			p := n.ref("folder")
			if folders[p] == nil {
				p = ""
			}
			r.folderKids[p] = append(r.folderKids[p], n)
		case "task":
			if proj := n.child("project"); proj != nil {
				p := proj.ref("folder")
				if folders[p] == nil {
					p = ""
				}
				r.folderKids[p] = append(r.folderKids[p], n)
				continue
			}
			if p := n.ref("task"); p != "" && tasks[p] != nil {
				r.children[p] = append(r.children[p], n)
			} else if n.ref("task") == "" {
				r.inbox = append(r.inbox, n)
			}
		}
	}
	for _, list := range r.folderKids {
		sortByRank(list)
	}
	for _, list := range r.children {
		sortByRank(list)
	}
	sortByRank(r.inbox)
	// Tags: the action's context first, then its task-to-tag links by rank-in-task.
	type link struct {
		tag  string
		rank int64
	}
	links := map[string][]link{}
	for _, key := range r.db.order {
		kind, id, _ := strings.Cut(key, "\x00")
		n := r.db.records[kind][id]
		if kind != "task-to-tag" || n == nil {
			continue
		}
		rank, _ := strconv.ParseInt(n.val("rank-in-task"), 10, 64)
		links[n.ref("task")] = append(links[n.ref("task")], link{n.ref("context"), rank})
	}
	r.tags = map[string][]string{}
	for task, ls := range links {
		slices.SortStableFunc(ls, func(a, b link) int { return cmp.Compare(a.rank, b.rank) })
		for _, l := range ls {
			if name := r.tagName(l.tag); name != "" {
				r.tags[task] = append(r.tags[task], name)
			}
		}
	}
}

func (r *ofBackupReader) tagName(id string) string {
	if c := r.db.records["context"][id]; c != nil {
		return c.val("name")
	}
	return ""
}

func (r *ofBackupReader) mark(n *ofNode) bool {
	key := n.name + "\x00" + n.attrs["id"]
	if r.done[key] {
		return false
	}
	r.done[key] = true
	r.line++
	return true
}

func ofSource(n *ofNode) string { return "omnifocus:" + n.attrs["id"] }

func (r *ofBackupReader) emitFolder(n *ofNode, at ofPlace) string {
	row := Row{Line: r.line, Kind: KindProject, SourceID: ofSource(n), Title: n.val("name"), ParentSourceID: at.parentProject}
	if row.Title == "" {
		row.fail("folder name is required")
	}
	if at.orphan {
		row.warn("its folder is not in the backup; imported as a top-level project")
	}
	if truthy(n.val("hidden")) || ofHasDate(n.val("hidden")) {
		row.Archived = true
		row.warn("dropped folder imported as an archived project")
	}
	r.out.Rows = append(r.out.Rows, row)
	return row.SourceID
}

func ofHasDate(v string) bool { return len(v) >= 10 && v[4] == '-' }

func (r *ofBackupReader) emitProject(n *ofNode, at ofPlace) string {
	proj := n.child("project")
	row := Row{Line: r.line, Kind: KindProject, SourceID: ofSource(n), Title: n.val("name"), Description: ofNote(n.child("note")), ParentSourceID: at.parentProject}
	if at.orphan {
		row.warn("its folder is not in the backup; imported as a top-level project")
	}
	if row.Title == "" {
		row.fail("project name is required")
	}
	switch status := strings.ToLower(proj.val("status")); {
	case status == "done" || status == "dropped" || (status == "" && n.val("completed") != ""):
		if status == "" {
			status = "done"
		}
		row.Archived = true
		row.warn("%s project imported as an archived project", status)
	case status == "inactive":
		row.warn("project on hold in OmniFocus; imported as an active project")
	}
	r.out.Rows = append(r.out.Rows, row)
	return row.SourceID
}

func (r *ofBackupReader) emitTask(n *ofNode, at ofPlace) string {
	id := n.attrs["id"]
	row := Row{Line: r.line, Kind: KindTask, SourceID: ofSource(n), Title: n.val("name"), Description: ofNote(n.child("note")),
		ProjectSourceID: at.project, ParentSourceID: at.parentTask}
	row.Origin = importedOrigin("omnifocus", row.SourceID)
	if row.Title == "" {
		row.fail("title is required")
	}
	if at.orphan {
		row.warn("its project or parent is not in the backup; imported without one")
	}
	var labels []string
	if c := n.ref("context"); c != "" {
		labels = append(labels, r.tagName(c))
	}
	row.Labels = dedupeNames(slices.DeleteFunc(append(labels, r.tags[id]...), func(s string) bool { return s == "" }))
	r.dates(&row, n)
	if v := n.val("estimated-minutes"); v != "" {
		if m, err := strconv.Atoi(v); err == nil && m > 0 {
			row.EstimateMinutes = m
		}
	}
	if truthy(n.val("flagged")) {
		row.Priority = 1
	}
	if h := n.val("hidden"); ofHasDate(h) && !row.Completed {
		row.Completed = true
		if t, ok := r.instant(h); ok {
			row.CompletedAt = t.UnixMilli()
		}
		row.warn("dropped in OmniFocus; imported as completed")
	}
	r.repeat(&row, n)
	r.out.Rows = append(r.out.Rows, row)
	return row.SourceID
}

// instant reads an OmniFocus date: with "Z" or an offset an instant shown in
// the import's time zone, without one a floating wall-clock time.
func (r *ofBackupReader) instant(v string) (time.Time, bool) {
	if t, err := time.Parse(time.RFC3339Nano, v); err == nil {
		return t.In(r.loc), true
	}
	for _, layout := range []string{"2006-01-02T15:04:05.999999999", "2006-01-02T15:04:05", "2006-01-02"} {
		if t, err := time.ParseInLocation(layout, v, r.loc); err == nil {
			return t, true
		}
	}
	return time.Time{}, false
}

func (r *ofBackupReader) dates(row *Row, n *ofNode) {
	read := func(el string) (time.Time, bool) {
		v := n.val(el)
		if v == "" {
			return time.Time{}, false
		}
		t, ok := r.instant(v)
		if !ok {
			row.warn("%s date %q not understood; imported without it", el, v)
		}
		return t, ok
	}
	due := func(t time.Time) *Due {
		d := &Due{Date: t.Format("2006-01-02"), Time: t.Format("15:04")}
		if d.Time == "00:00" {
			d.Time = ""
		}
		return d
	}
	if t, ok := read("due"); ok {
		row.Due = due(t)
	}
	if t, ok := read("planned"); ok {
		if row.Due != nil {
			row.Deadline = row.Due.Date
		}
		row.Due = due(t)
	}
	if t, ok := read("start"); ok {
		row.Start = t.Format("2006-01-02")
	}
	if t, ok := read("completed"); ok {
		row.Completed = true
		row.CompletedAt = t.UnixMilli()
	}
	if t, ok := read("added"); ok {
		row.CreatedAt = t.UnixMilli()
	}
}

// ofOldRepeat is OmniFocus 1's <repeat>: "@" and a count of days, weeks,
// months or years.
var ofOldRepeat = regexp.MustCompile(`^@([0-9]{1,3})([dwmy])$`)

func (r *ofBackupReader) repeat(row *Row, n *ofNode) {
	rule, method := n.val("repetition-rule"), strings.ToLower(n.val("repetition-method"))
	if rule == "" {
		if m := ofOldRepeat.FindStringSubmatch(n.val("repeat")); m != nil {
			unit := map[string]string{"d": "day", "w": "week", "m": "month", "y": "year"}[m[2]]
			rule = "every " + m[1] + " " + unit + "s"
			if m[1] == "1" {
				rule = "every " + unit
			}
			if c, err := recurrence.Canonicalize(rule); err == nil {
				row.Recurrence = c
			}
		}
		return
	}
	dueDate := ""
	if row.Due != nil {
		dueDate = row.Due.Date
	}
	rr, ok := recurrence.FromRRULE(strings.TrimPrefix(rule, "RRULE:"), dueDate)
	if !ok {
		row.warn("repeat rule %q cannot be expressed; imported without a repeat", rule)
		return
	}
	canon := rr.Canonical()
	if method == "start-after-completion" || method == "due-after-completion" {
		if c, err := recurrence.Canonicalize(canon + " after completion"); err == nil {
			canon = c
		} else {
			row.warn("repeat rule %q repeats after completion in OmniFocus; imported as a fixed repeat", rule)
		}
	}
	row.Recurrence = canon
}

// ofNote is a note's text: OmniFocus 2 and later store rich text as
// <text><p><run><lit>…</lit></run></p></text>, one line per paragraph.
func ofNote(n *ofNode) string {
	if n == nil {
		return ""
	}
	var paras []string
	var walk func(*ofNode)
	walk = func(c *ofNode) {
		if c.name == "p" {
			var b strings.Builder
			collectText(c, &b)
			paras = append(paras, strings.TrimRight(b.String(), " \t\r\n"))
			return
		}
		for _, k := range c.children {
			walk(k)
		}
	}
	walk(n)
	if len(paras) == 0 {
		var b strings.Builder
		collectText(n, &b)
		return strings.TrimSpace(b.String())
	}
	return strings.TrimSpace(strings.Join(paras, "\n"))
}

func collectText(n *ofNode, b *strings.Builder) {
	if len(n.children) == 0 || n.name == "lit" {
		b.WriteString(n.text.String())
	}
	for _, c := range n.children {
		if n.name != "lit" {
			collectText(c, b)
		}
	}
}
