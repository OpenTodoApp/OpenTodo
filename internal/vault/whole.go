package vault

// Whole-vault mode (OpenSpec change obsidian-whole-vault): the folder is a
// person's whole Obsidian vault. Its folders are projects, its task lines stay
// in the notes where they are written, and the sync changes only task lines:
// it adds the 🆔 of a new line and rewrites a line whose task changed in the
// app, byte for byte everything else. It never adds front matter, never moves,
// renames or removes a note, and writes one file of its own, OpenTodo.md, for
// tasks made in the app that have no line yet.

import (
	"encoding/json"
	"fmt"
	"maps"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"
	"unicode/utf8"
)

// WholeFile is the file a whole vault writes tasks made in the app to: one in
// the folder of their project, or at the top for the Inbox and for projects
// without a folder.
const WholeFile = "OpenTodo.md"

// MaxTrash is how many tasks a whole-vault sync trashes, and how many lines
// of tasks trashed in the app it cuts, without asking: more stop the sync
// with a TrashError (a folder moved away, a vault half copied).
const MaxTrash = 20

// TrashError is a whole-vault sync stopped because it would trash N tasks
// whose lines are gone and cut Lines lines of tasks trashed in the app, more
// than MaxTrash together; nothing was written or pushed. Options.AllowTrash
// runs it.
type TrashError struct{ N, Lines int }

func (e *TrashError) Error() string {
	switch {
	case e.Lines == 0:
		return fmt.Sprintf("the sync would trash %d tasks whose lines are gone; nothing was changed", e.N)
	case e.N == 0:
		return fmt.Sprintf("the sync would take out %d lines of tasks trashed in the app; nothing was changed", e.Lines)
	}
	return fmt.Sprintf("the sync would trash %d tasks whose lines are gone and take out %d lines of tasks trashed in the app; nothing was changed", e.N, e.Lines)
}

// BackupDir holds the copy of each note taken before the whole vault first
// writes to it.
const BackupDir = StateDir + "/backup"

var (
	// sentLinkRe is the field the Obsidian plugin's Send line leaves on a
	// line it sent: `[opentodo:: <server>/?task=<id>]`.
	sentLinkRe     = regexp.MustCompile(`\[opentodo::[ \t]*([^\]\s]+)[ \t]*\]`)
	projectFieldRe = regexp.MustCompile(`\[project::[ \t]*([^\[\]]*)\]`)
	// sbProjectRe is a SilverBullet space's `[project: "Work/Acme"]`, read
	// with one colon or two, quoted or not.
	sbProjectRe = regexp.MustCompile(`\[project::?[ \t]*(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|([^\[\]"']*))\]`)
	codeFenceRe = regexp.MustCompile("^[ \t]*(```|~~~)")
)

// wholeConfig is what a whole vault reads from Obsidian's own settings.
type wholeConfig struct {
	// exclude are slash paths (folders or files) never read: the templates
	// folders, Obsidian's excluded files and the vault's own list.
	exclude []string
	// filter is the Tasks plugin's global filter tag, lower case without
	// `#`: only lines that carry it are tasks. "" for none.
	filter string
	// textFilter is a global filter that is not a tag: lines must hold it.
	textFilter string
	// format is the vault's format. A SilverBullet space (vault-silverbullet-
	// tagged) reads only lines carrying its tag, has no folder projects and
	// writes no tasks of its own: see space().
	format Format
}

// space reports a SilverBullet space: the whole vault of a SilverBullet
// space, in which only lines that carry the space's tag are tasks.
func (c wholeConfig) space() bool { return c.format.sb() }

// loadSpaceConfig is a SilverBullet space's configuration: its tag (never
// empty, "ot" when the state has none) and the vault's own exclusions.
// SilverBullet's Library folder is fenced by the format itself.
func loadSpaceConfig(tag string, own []string) wholeConfig {
	c := wholeConfig{format: FormatSilverBullet, filter: strings.ToLower(strings.TrimPrefix(strings.TrimSpace(tag), "#"))}
	if c.filter == "" {
		c.filter = DefaultSpaceTag
	}
	for _, f := range own {
		if f = strings.Trim(strings.TrimSpace(filepath.ToSlash(f)), "/"); f != "" && !slices.Contains(c.exclude, f) {
			c.exclude = append(c.exclude, f)
		}
	}
	return c
}

// DefaultSpaceTag is the tag that marks a task line in a SilverBullet space
// when `ot vault init --tag` names none.
const DefaultSpaceTag = "ot"

// readJSON reads one key holder of a JSON settings file of the vault.
func readJSON(dir, rel string, v any) {
	b, err := os.ReadFile(filepath.Join(dir, filepath.FromSlash(rel)))
	if err == nil {
		_ = json.Unmarshal(b, v)
	}
}

// loadWholeConfig reads the templates folders (core Templates, Templater),
// Obsidian's excluded files and the Tasks plugin's global filter.
func loadWholeConfig(dir string, own []string) wholeConfig {
	var c wholeConfig
	add := func(p string) {
		p = strings.Trim(strings.TrimSpace(filepath.ToSlash(p)), "/")
		if p != "" && !strings.HasPrefix(p, "/") && !slices.Contains(c.exclude, p) {
			c.exclude = append(c.exclude, p)
		}
	}
	var tmpl struct {
		Folder string `json:"folder"`
	}
	readJSON(dir, ".obsidian/templates.json", &tmpl)
	add(tmpl.Folder)
	var templater struct {
		Folder string `json:"templates_folder"`
	}
	readJSON(dir, ".obsidian/plugins/templater-obsidian/data.json", &templater)
	add(templater.Folder)
	var app struct {
		Ignore []string `json:"userIgnoreFilters"`
	}
	readJSON(dir, ".obsidian/app.json", &app)
	for _, f := range app.Ignore {
		// A filter written as /regex/ is Obsidian's own; paths only here.
		if !strings.HasPrefix(f, "/") {
			add(f)
		}
	}
	for _, f := range own {
		add(f)
	}
	var tasks struct {
		Filter string `json:"globalFilter"`
	}
	readJSON(dir, ".obsidian/plugins/obsidian-tasks-plugin/data.json", &tasks)
	if f := strings.TrimSpace(tasks.Filter); strings.HasPrefix(f, "#") && isTag(f[1:]) {
		c.filter = strings.ToLower(f[1:])
	} else if f != "" {
		c.textFilter = f
	}
	return c
}

// excluded reports a path below an excluded folder, or an excluded file.
func (c wholeConfig) excluded(p string) bool {
	for _, x := range c.exclude {
		if p == x || strings.HasPrefix(p, x+"/") {
			return true
		}
	}
	return false
}

// keeps reports whether a task line passes the global filter.
func (c wholeConfig) keeps(content string) bool {
	if c.textFilter != "" {
		return strings.Contains(content, c.textFilter)
	}
	if c.filter == "" {
		return !c.space()
	}
	l := c.parse(head{}, content)
	if c.space() && strings.TrimSpace(l.Title) == "" {
		// `- [ ] #ot` while the title is still being typed: not a task yet.
		return false
	}
	for _, t := range l.Tags {
		if strings.ToLower(t) == c.filter {
			return true
		}
	}
	return false
}

// taskLines lists, for each line of a note, whether it is a task line the
// whole vault reads: not inside a code block or a quote, and passing the
// global filter.
func (c wholeConfig) taskLines(lines []string) []bool {
	out := make([]bool, len(lines))
	fence := ""
	for i, raw := range lines {
		l := strings.TrimSuffix(raw, "\r")
		if m := codeFenceRe.FindStringSubmatch(l); m != nil {
			switch {
			case fence == "":
				fence = m[1]
			case fence == m[1]:
				fence = ""
			}
			continue
		}
		if fence != "" || strings.HasPrefix(strings.TrimLeft(l, " \t"), ">") {
			continue
		}
		_, content, ok := c.format.taskHead(l)
		out[i] = ok && c.keeps(content)
	}
	return out
}

// parse reads a task line's content in the vault's format.
func (c wholeConfig) parse(h head, content string) Line {
	return c.format.parseLine(h, content)
}

// splitLines splits a note into lines, keeping a `\r` of `\r\n` on its line.
func splitLines(text string) []string {
	return strings.Split(text, "\n")
}

// maskNote blanks the task lines a whole vault does not read (in code
// blocks, in quotes, left out by the global filter) in a copy of the note for
// the parser; the note itself is never changed for it.
func (c wholeConfig) maskNote(text string) string {
	lines := splitLines(text)
	keep := c.taskLines(lines)
	for i, l := range lines {
		if h, _, ok := c.format.taskHead(strings.TrimSuffix(l, "\r")); ok && !keep[i] {
			lines[i] = ""
			if c.space() {
				// A plain item in its place, so a tagged line under an
				// untagged one is not read as a subtask of the tagged line
				// above them.
				lines[i] = h.indent + "- ."
			}
		}
	}
	return strings.Join(lines, "\n")
}

// wholeDir is the folder of a note, "" at the top of the vault.
func wholeDir(p string) string {
	d := path.Dir(p)
	if d == "." {
		return ""
	}
	return d
}

// projectPath is a project's name with its parents', "Work/Acme".
func (v *view) projectPath(id string) string {
	var parts []string
	seen := map[string]bool{}
	for cur := id; cur != "" && !seen[cur]; cur = v.parentOf(cur) {
		seen[cur] = true
		parts = append([]string{v.text("project", cur, "name")}, parts...)
	}
	return strings.Join(parts, "/")
}

// fieldPath is what `[project:: …]` says for a project: its path, "Inbox"
// for the Inbox.
func (v *view) fieldPath(id string) string {
	if id == "" {
		return "Inbox"
	}
	return v.projectPath(id)
}

// childNamed finds the live project named name (case ignored) under parent
// ("" the top level), the first by position.
func (v *view) childNamed(parent, name string) string {
	var found []string
	for _, id := range v.s.IDs("project") {
		if v.projectLive(id) && v.parentOf(id) == parent && strings.EqualFold(strings.TrimSpace(v.text("project", id, "name")), strings.TrimSpace(name)) {
			found = append(found, id)
		}
	}
	sortByPosition(v.s, "project", found)
	if len(found) == 0 {
		return ""
	}
	return found[0]
}

// projectByPath resolves `[project:: …]`: a path of names from the top
// ("Work/Acme"), else one name that only one live project has. "Inbox" is
// the Inbox. ok is false when nothing matches.
func (v *view) projectByPath(text string) (string, bool) {
	text = strings.Trim(strings.TrimSpace(text), "/")
	if strings.EqualFold(text, "inbox") {
		return "", true
	}
	cur := ""
	for part := range strings.SplitSeq(text, "/") {
		if cur = v.childNamed(cur, part); cur == "" {
			break
		}
	}
	if cur != "" {
		return cur, true
	}
	var found []string
	for _, id := range v.s.IDs("project") {
		if v.projectLive(id) && strings.EqualFold(strings.TrimSpace(v.text("project", id, "name")), text) {
			found = append(found, id)
		}
	}
	if len(found) == 1 {
		return found[0], true
	}
	return "", false
}

// takeProjectField cuts `[project:: …]` (`[project: "…"]` in a SilverBullet
// space) out of a line's trailing text.
func (c wholeConfig) takeProjectField(l *Line) (string, bool) {
	if !c.space() {
		return takeProjectField(l)
	}
	m := sbProjectRe.FindStringSubmatchIndex(l.Trailing)
	if m == nil {
		return "", false
	}
	val := ""
	for g := 1; g <= 3; g++ {
		if m[2*g] >= 0 {
			val = l.Trailing[m[2*g]:m[2*g+1]]
			if g == 1 {
				val = strings.NewReplacer(`\"`, `"`, `\\`, `\`).Replace(val)
			}
		}
	}
	l.Trailing = strings.Join(strings.Fields(l.Trailing[:m[0]]+" "+l.Trailing[m[1]:]), " ")
	return strings.TrimSpace(val), true
}

// projectField is the field that puts a line in another project than its
// folder's.
func (c wholeConfig) projectField(path string) string {
	if c.space() {
		return sbAttr("project", quoteSB(path))
	}
	return "[project:: " + path + "]"
}

// takeProjectField cuts `[project:: …]` out of a line's trailing text.
func takeProjectField(l *Line) (string, bool) {
	m := projectFieldRe.FindStringSubmatchIndex(l.Trailing)
	if m == nil {
		return "", false
	}
	val := strings.TrimSpace(l.Trailing[m[2]:m[3]])
	l.Trailing = strings.Join(strings.Fields(l.Trailing[:m[0]]+" "+l.Trailing[m[1]:]), " ")
	return val, true
}

// dropFilter takes the global filter tag off a line's tags.
func (c wholeConfig) dropFilter(l *Line) {
	if c.filter == "" {
		return
	}
	tags := l.Tags[:0]
	for _, t := range l.Tags {
		if strings.ToLower(t) != c.filter {
			tags = append(tags, t)
		}
	}
	l.Tags = tags
}

// wholeFolder finds or creates the project of a vault folder: the one the
// folder was matched to before, else a live project of the same name under
// the parent folder's project, else a new one.
func (e *engine) wholeFolder(m *mergeRun, dir string) string {
	if dir == "" || e.whole.space() {
		// A SilverBullet space has no folder projects: its pages are
		// journals and meetings as much as projects.
		return ""
	}
	if pid, ok := e.st.Folders[dir]; ok && (m.av.projectLive(pid) || e.fresh["project:"+pid]) {
		return pid
	}
	parent := e.wholeFolder(m, wholeDir(dir))
	name := path.Base(dir)
	pid := ""
	if !e.fresh["project:"+parent] {
		pid = m.av.childNamed(parent, name)
	}
	if pid == "" {
		for _, d := range sortedKeys(e.st.Folders) {
			if id := e.st.Folders[d]; e.fresh["project:"+id] && wholeDir(d) == wholeDir(dir) && strings.EqualFold(path.Base(d), name) {
				pid = id
			}
		}
	}
	if pid == "" {
		pid = e.newID("project", "whole", dir)
		pos := 0.0
		for _, id := range e.app.IDs("project") {
			r := e.app.Get("project", id)
			if r.Str("parent_id") == parent && r.Num("position") >= pos {
				pos = r.Num("position") + 1000
			}
		}
		b := e.body("project", pid)
		b["name"], b["color"], b["position"], b["archived"] = name, defaultColor(name), pos, false
		b["parent_id"], b["icon"], b["created_at"], b["deleted_at"] = nullable(parent), nil, e.nowMS(), nil
		e.fresh["project:"+pid] = true
		e.rep.event("project", dir, "", "created project %q for the folder %s", name, dir)
	}
	if e.st.Folders == nil {
		e.st.Folders = map[string]string{}
	}
	e.st.Folders[dir] = pid
	return pid
}

// mergeWhole parses the changed notes of a whole vault and merges their task
// lines: a line belongs to its folder's project, or to the one its
// `[project:: …]` names. Only the line's own fields are merged; the text under
// it, its section and (once it exists) its nesting stay the vault's own.
func (e *engine) mergeWhole() error {
	shared := e.sharedSet()
	m := &mergeRun{
		av: e.newView(e.app, shared), bv: e.newView(e.base, shared),
		newLabels: map[string]string{}, sections: map[string]string{}, placed: map[string]place{},
		groups: map[string][]string{}, moved: map[string]bool{},
	}
	m.labels = m.av.labelSlugs()
	e.parsed, e.fileOf, e.skip = map[string]*Doc{}, map[string]string{}, map[string]bool{}
	over := map[*Node]string{}
	noSection := func(string) bool { return false }
	for _, p := range sortedKeys(e.changed) {
		doc := parseDoc(e.whole.maskNote(string(e.disk[p])), noSection, e.st.Format)
		hasTasks := false
		var lines []*Node
		doc.Walk(func(_ *Block, _ *Node, n *Node) {
			hasTasks = true
			e.whole.dropFilter(&n.Line)
			if val, ok := e.whole.takeProjectField(&n.Line); ok {
				if pid, found := m.av.projectByPath(val); found {
					over[n] = pid
					return
				}
				e.rep.warn("%s: %q: %s names no project; the line stays in its folder's project", p, n.Line.Title, e.whole.projectField(val))
			}
			lines = append(lines, n)
		})
		// A note's `project` property is the project of its lines that name
		// none; the folder is then not made a project for this note.
		notePID, noteHas := "", false
		if val, ok := e.whole.noteProjectValue(string(e.disk[p])); ok && hasTasks {
			if notePID, noteHas = m.av.projectByPath(val); !noteHas {
				e.rep.warn("%s: the property project: %s names no project; its lines stay in their folder's project", p, val)
			}
		}
		pid := notePID
		if noteHas {
			for _, n := range lines {
				over[n] = notePID
			}
		} else if hasTasks {
			pid = e.wholeFolder(m, wholeDir(p))
		}
		doc.ID = pid
		e.parsed[p] = doc
		e.fileOf[p] = pid
	}
	// A note gone from the vault (deleted, moved out of it or to a hidden
	// folder) is read as empty: its tasks go to the Trash, under the brake,
	// and come back if its lines do.
	for _, p := range sortedKeys(e.st.Files) {
		if _, onDisk := e.disk[p]; onDisk || e.pending[p] || e.kept[p] {
			continue
		}
		e.parsed[p] = parseDoc("", noSection, e.st.Format)
		e.fileOf[p] = ""
	}
	if err := e.placeTasks(m); err != nil {
		return err
	}
	for id, pl := range m.placed {
		if e.sent[id] {
			// A sent line keeps its task where the app has it; the line is
			// written again from the app, with [project:: …] when needed.
			pl.project = e.app.Get("task", id).Str("project_id")
			m.placed[id] = pl
		} else if pid, ok := over[pl.node]; ok {
			pl.project = pid
			m.placed[id] = pl
		} else if r := e.app.Get("task", id); e.whole.space() && !e.fresh["task:"+id] && r.Live() {
			// A space has no folder projects: a line that names no project
			// keeps its task where it is (a line copied from a vault folder
			// does not move its task to the Inbox).
			pl.project = r.Str("project_id")
			m.placed[id] = pl
		}
	}
	for _, id := range sortedKeys(m.placed) {
		if err := e.mergeTask(m, m.placed[id]); err != nil {
			return err
		}
		if e.whole.space() && e.fresh["task:"+id] {
			e.pageOrigin(id, m.placed[id].path)
		}
	}
	e.removedLines(m)
	e.wholePlaced = map[string]string{}
	for id, pl := range m.placed {
		e.wholePlaced[id] = pl.path
	}
	return nil
}

// sentTask is the task a whole vault's line without an id was sent to
// before, with the plugin's Send line: the id in its `[opentodo:: <link>]`,
// when that task is live in the account and has no line yet (none at the last
// sync, none earlier in this one). "" otherwise: the line is a new task.
func (e *engine) sentTask(l Line, taken map[string]bool) string {
	if !e.st.Whole || e.whole.space() {
		return ""
	}
	for _, m := range sentLinkRe.FindAllStringSubmatch(l.Trailing, -1) {
		u, err := url.Parse(m[1])
		if err != nil || u.Scheme != "http" && u.Scheme != "https" || u.Host == "" {
			continue
		}
		id := u.Query().Get("task")
		switch {
		case id == "" || taken[id] || e.sent[id] || e.st.Printed[id] != "":
		case e.tn != nil && e.tn.ids[id]:
		case e.app.Get("task", id).Live():
			return id
		}
	}
	return ""
}

// pageOrigin makes the page a task line was written on the origin of the task
// it made in a SilverBullet space: an import from SilverBullet whose id and
// title are the page's name.
func (e *engine) pageOrigin(id, p string) {
	b := e.body("task", id)
	page := strings.TrimSuffix(p, ".md")
	o := map[string]string{"kind": "import", "provider": "silverbullet", "id": page, "title": page}
	if utf8.RuneCountInString(page) > 500 {
		return
	}
	if e.sealing("task", id, "origin", b) {
		// Sealed as its JSON text, as the other clients write it; a shared
		// project's values are not encrypted and go as the object.
		raw, _ := json.Marshal(o)
		b["origin"] = string(raw)
		return
	}
	b["origin"] = o
}

// wholeFolderOf is the folder a project's tasks made in the app go to: the
// folder matched to it, "" when it has none.
func (e *engine) wholeFolderOf(pid string) (string, bool) {
	var dirs []string
	for d, id := range e.st.Folders {
		if id == pid {
			dirs = append(dirs, d)
		}
	}
	sort.Strings(dirs)
	for _, d := range dirs {
		for p := range e.disk {
			if strings.HasPrefix(p, d+"/") {
				return d, true
			}
		}
	}
	return "", false
}

// lineKey is what a line says, for telling whether it must be rewritten:
// its fields printed in the vault's order, tags sorted, with the project it
// belongs to.
func lineKey(l Line, project string) string {
	c := l
	c.Indent, c.ID = "", ""
	c.Tags = append([]string(nil), l.Tags...)
	for i := range c.Tags {
		c.Tags[i] = strings.ToLower(c.Tags[i])
	}
	sort.Strings(c.Tags)
	c.Blocked = append([]string(nil), l.Blocked...)
	sort.Strings(c.Blocked)
	return PrintLine(c) + "\x00" + project
}

// planWhole rewrites, in each note that needs it, only the task lines that
// changed: a new line gets its 🆔, a line whose task changed in the app is
// written again from the app. Tasks without a line are added to OpenTodo.md.
// Nothing else in a note changes; a dry run only lists the files.
func (e *engine) planWhole(dry bool) error {
	v := e.newView(e.app, e.sharedSet())
	bv := e.newView(e.base, e.sharedSet())
	labels := v.labelSlugs()
	printed := e.wholePrinted()
	// The notes to look at: changed ones, and those holding a task the app
	// changed since the last sync.
	look := map[string]bool{}
	for p := range e.parsed {
		look[p] = true
	}
	for id, p := range printed {
		if !rowEqual(e.base.Get("task", id), e.app.Get("task", id)) {
			look[p] = true
		}
	}
	writes := map[string][]byte{}
	for _, p := range sortedKeys(look) {
		b, onDisk := e.disk[p]
		if !onDisk || e.pending[p] || e.o.ReadOnly && e.changed[p] {
			continue
		}
		if out, changed := e.patchNote(v, bv, labels, printed, p, string(b), e.notePID(v, p, string(b))); changed {
			writes[p] = []byte(out)
		}
	}
	adds := e.wholeAdds(v, labels, printed)
	for _, target := range sortedKeys(adds) {
		cur, ok := writes[target]
		if !ok {
			cur = e.disk[target]
		}
		text := string(cur)
		eol := "\n"
		if strings.Contains(text, "\r\n") {
			eol = "\r\n"
		}
		if text != "" && !strings.HasSuffix(text, "\n") {
			text += eol
		}
		writes[target] = []byte(text + strings.Join(adds[target], eol) + eol)
		if n := len(adds[target]); n == 1 {
			e.rep.event("added", target, "", "added 1 task from the app to %s", target)
		} else {
			e.rep.event("added", target, "", "added %d tasks from the app to %s", n, target)
		}
	}
	files := e.wholeFiles(writes)
	for p := range writes {
		if cur, ok := e.disk[p]; !ok || string(cur) != string(writes[p]) {
			e.rep.Written++
		} else {
			delete(writes, p)
		}
	}
	e.rep.Projects, e.rep.Tasks = len(e.wholeProjects()), len(printed)
	if dry {
		for p := range writes {
			e.rep.Files = append(e.rep.Files, p)
		}
		for p := range e.conf {
			e.rep.Files = append(e.rep.Files, p)
		}
		sort.Strings(e.rep.Files)
		return nil
	}
	for _, p := range sortedKeys(writes) {
		if err := e.backup(p); err != nil {
			return err
		}
		if _, had := e.disk[p]; had {
			e.rep.event("written", p, "", "wrote %s", p)
		}
	}
	printedBefore := e.st.Printed
	e.st.Printed = printed
	raced, err := e.apply(writes, nil, nil, nil)
	if err != nil {
		return err
	}
	e.keepRaced(raced, files, printedBefore)
	e.st.Files = files
	for id := range e.st.Gone {
		if r := e.app.Get("task", id); r == nil || r.Live() {
			delete(e.st.Gone, id)
		}
	}
	return nil
}

// wholePrinted is where each task's line is now: the lines of the last sync
// in unchanged notes, and those the merge placed.
func (e *engine) wholePrinted() map[string]string {
	printed := map[string]string{}
	for id, p := range e.st.Printed {
		if _, onDisk := e.disk[p]; (onDisk || e.pending[p] || e.kept[p]) && !e.changed[p] {
			printed[id] = p
		}
	}
	if e.wholePlaced != nil {
		maps.Copy(printed, e.wholePlaced)
	} else {
		// A read-only run did not merge: changed and gone notes keep what
		// they had.
		maps.Copy(printed, e.st.Printed)
	}
	return printed
}

// changedInApp lists the tasks whose row changed since the last sync, by
// the app or another device: only their lines are printed again.
func (e *engine) changedInApp() map[string]bool {
	out := map[string]bool{}
	for _, id := range e.app.IDs("task") {
		if !rowEqual(e.base.Get("task", id), e.app.Get("task", id)) {
			out[id] = true
		}
	}
	return out
}

// folderPID is the project of the folder holding note p, "" at the top.
func (e *engine) folderPID(p string) string {
	if d := wholeDir(p); d != "" {
		return e.st.Folders[d]
	}
	return ""
}

// wholeAdds prints the open tasks that have no line, from the app, for the
// OpenTodo.md of their project's folder (or the top), subtasks nested.
func (e *engine) wholeAdds(v *view, labels map[string]string, printed map[string]string) map[string][]string {
	// Open tasks without a line, from the app, go to OpenTodo.md.
	adds := map[string][]string{}
	if e.whole.space() {
		// A SilverBullet space writes no task of its own: tasks made in the
		// app reach SilverBullet through a vault folder.
		return adds
	}
	var ids []string
	skip := e.noteTaskIDs()
	for _, id := range v.fileTasksAll() {
		r := e.app.Get("task", id)
		if printed[id] != "" || skip[id] || r.Set("completed_at") {
			continue
		}
		if pid := r.Str("project_id"); pid != "" && !v.projectLive(pid) {
			continue
		}
		ids = append(ids, id)
	}
	in := map[string]bool{}
	for _, id := range ids {
		in[id] = true
	}
	kids := map[string][]string{}
	var tops []string
	for _, id := range ids {
		if par := e.app.Get("task", id).Str("parent_id"); par != "" && in[par] && !v.cyclic(id) &&
			e.app.Get("task", par).Str("project_id") == e.app.Get("task", id).Str("project_id") {
			kids[par] = append(kids[par], id)
			continue
		}
		tops = append(tops, id)
	}
	sortByPosition(e.app, "task", tops)
	var emit func(target, id, indent string)
	emit = func(target, id, indent string) {
		pid := e.app.Get("task", id).Str("project_id")
		l := v.line(id, labels, e.st.Extra[id])
		l.Indent = indent
		if pid != e.folderPID(target) {
			l.Trailing = strings.TrimSpace(l.Trailing + " [project:: " + v.projectPath(pid) + "]")
		}
		if e.whole.filter != "" {
			l.Tags = append(l.Tags, e.whole.filter)
		}
		adds[target] = append(adds[target], PrintLine(l))
		printed[id] = target
		ks := kids[id]
		sortByPosition(e.app, "task", ks)
		for _, k := range ks {
			emit(target, k, indent+"  ")
		}
	}
	for _, id := range tops {
		target := WholeFile
		if pid := e.app.Get("task", id).Str("project_id"); pid != "" {
			if d, ok := e.wholeFolderOf(pid); ok {
				target = d + "/" + WholeFile
			}
		}
		if e.pending[target] || e.kept[target] {
			continue
		}
		emit(target, id, "")
	}
	return adds
}

// wholeFiles is the state of every note after writes.
func (e *engine) wholeFiles(writes map[string][]byte) map[string]FileState {
	files := map[string]FileState{}
	for p, b := range e.disk {
		out := b
		if w, ok := writes[p]; ok {
			out = w
		}
		files[p] = FileState{Project: e.folderPID(p), Hash: hashOf(out), Size: len(out)}
	}
	for p, w := range writes {
		if _, ok := files[p]; !ok {
			files[p] = FileState{Project: e.folderPID(p), Hash: hashOf(w), Size: len(w)}
		}
	}
	for p := range e.pending {
		fs := e.st.Files[p]
		fs.Hash, fs.Held = "", e.held[p]
		files[p] = fs
	}
	for p, fs := range e.st.Files {
		_, onDisk := e.disk[p]
		// Notes not read keep their state: read again once they can be; a
		// read-only run leaves changed and gone notes to the next sync.
		if e.kept[p] || e.o.ReadOnly && (e.changed[p] || !onDisk && !e.pending[p]) {
			files[p] = fs
		}
	}
	return files
}

// wholeProjects lists the projects matched to folders.
func (e *engine) wholeProjects() map[string]bool {
	out := map[string]bool{}
	for _, id := range e.st.Folders {
		out[id] = true
	}
	return out
}

// fileTasksAll lists the live tasks of every project and the Inbox.
func (v *view) fileTasksAll() []string {
	var out []string
	for _, id := range v.s.IDs("task") {
		if v.s.Get("task", id).Live() {
			out = append(out, id)
		}
	}
	return out
}

// patchNote rewrites the task lines of one note that need it and returns the
// note with every other byte as it was.
func (e *engine) patchNote(v, bv *view, labels, printed map[string]string, p, text, folder string) (string, bool) {
	lines := splitLines(text)
	keep := e.whole.taskLines(lines)
	fresh := e.freshLines[p]
	seen := map[string]int{}
	claimed := map[string]bool{}
	cut := map[int]bool{}
	changed := false
	for i, raw := range lines {
		if !keep[i] {
			continue
		}
		cr := ""
		l := raw
		if t, ok := strings.CutSuffix(l, "\r"); ok {
			cr, l = "\r", t
		}
		h, content, _ := e.st.Format.taskHead(l)
		indent := h.indent
		cur := e.whole.parse(h, content)
		id, isFresh, sent, old := cur.ID, false, false, cur.ID
		// A line keeps its id unless the id was already taken (a copied
		// line): then, like a line without one, it got a fresh id by its text.
		if id == "" || claimed[id] || printed[id] != p {
			key := strings.TrimSpace(l)
			seen[key]++
			if f := fresh[key+"\x00"+strconv.Itoa(seen[key])]; f != "" {
				// A line sent before with Send line got the id of its task:
				// it is written again from the app, with the id.
				id, isFresh, sent = f, !e.sent[f], e.sent[f]
			}
		}
		claimed[id] = true
		r := e.app.Get("task", id)
		if !isFresh && e.trashedInApp(id) && printed[id] == p {
			// Trashed or purged in the app since the last sync: the line goes
			// (an edited one is in the conflicts, written by mergeTask).
			cut[i] = true
			delete(printed, id)
			e.rep.event("removed", p, id, "took %q out of %s: it is in the app's trash", cur.Title, p)
			changed = true
			continue
		}
		if id == "" || !r.Live() || printed[id] != p {
			continue
		}
		// What the line says now, and what the app says. A space keeps its
		// tag as the page spells it.
		tag := e.whole.filter
		if e.whole.space() {
			for _, t := range cur.Tags {
				if strings.EqualFold(t, tag) {
					tag = t
					break
				}
			}
		}
		e.whole.dropFilter(&cur)
		curProject := folder
		if val, ok := e.whole.takeProjectField(&cur); ok {
			if pid, found := v.projectByPath(val); found {
				curProject = pid
			}
		}
		want := v.line(id, labels, cur.Trailing)
		want.Indent = indent
		if e.whole.space() {
			// The page shows only the read-only values it showed: the origin
			// of a line's own task is that page.
			for k := range want.ReadOnly {
				if _, ok := cur.ReadOnly[k]; !ok {
					delete(want.ReadOnly, k)
				}
			}
		}
		appProject := r.Str("project_id")
		// A line is printed again only for a change made in the app: a line
		// that just got its task, or whose task changed only here, keeps
		// what the app cannot say (dependencies, created dates, odd text).
		if !sent && (isFresh || !e.appChanged[id] || lineKey(cur, curProject) == lineKey(want, appProject)) {
			switch {
			case isFresh && old != "":
				lines[i] = e.st.Format.replaceID(l, old, id) + cr
				changed = true
			case isFresh:
				lines[i] = strings.TrimRight(l, " \t") + " " + e.st.Format.idSuffix(id) + cr
				changed = true
			}
			continue
		}
		if appProject != folder {
			want.Trailing = strings.TrimSpace(want.Trailing + " " + e.whole.projectField(v.fieldPath(appProject)))
		}
		before := bv.line(id, labels, "")
		if sent {
			// The app's values win: nothing of the line is kept for a field
			// the app leaves empty.
			before = cur
		}
		block := keepUnsaid(&want, cur, before, e.app)
		if e.whole.filter != "" {
			want.Tags = append(want.Tags, tag)
		}
		lines[i] = e.st.Format.printLine(want) + block + cr
		changed = true
	}
	if len(cut) > 0 {
		last := cut[len(lines)-1]
		kept := lines[:0]
		for i, l := range lines {
			if !cut[i] {
				kept = append(kept, l)
			}
		}
		// A cut last line without a line end takes the line end before
		// it, \r too.
		if last && len(kept) > 0 {
			kept[len(kept)-1] = strings.TrimSuffix(kept[len(kept)-1], "\r")
		}
		lines = kept
	}
	return strings.Join(lines, "\n"), changed
}

// trashedInApp reports a task trashed or purged in the app since the last
// sync, not by this vault for a removed line: its line is cut from its note.
func (e *engine) trashedInApp(id string) bool {
	return e.trashedIn(e.app, id)
}

func (e *engine) trashedIn(app Store, id string) bool {
	return id != "" && e.base.Get("task", id).Live() && !app.Get("task", id).Live() && !e.st.Gone[id]
}

// appTrashedLines counts the lines a whole-vault sync would cut for tasks
// trashed in the app, for the trash brake: on the app with this sync's ops
// (trial: a reseed after a server restore brings tasks back) and where the
// lines are now (a renamed note).
func (e *engine) appTrashedLines(trial Store) int {
	n := 0
	for id, p := range e.wholePrinted() {
		if b, ok := e.disk[p]; ok && !e.pending[p] && e.trashedIn(trial, id) && e.st.Format.holdsID(b, id) {
			n++
		}
	}
	return n
}

// blockRefRe is an Obsidian block id at the end of a title.
var blockRefRe = regexp.MustCompile(` \^[A-Za-z0-9-]+$`)

// keepUnsaid puts back on a line printed again from the app what the app
// does not keep: dates and repeats it could not read (when it had none
// before either), a created date, dependencies on tasks it does not know and
// the spelling of tags. It returns the line's block id, which goes last.
func keepUnsaid(want *Line, cur, before Line, app Store) string {
	keep := func(w *string, c, b string) {
		if *w == "" && b == "" && c != "" {
			*w = c
		}
	}
	keep(&want.Due, cur.Due, before.Due)
	keep(&want.Start, cur.Start, before.Start)
	keep(&want.Deadline, cur.Deadline, before.Deadline)
	keep(&want.Recur, cur.Recur, before.Recur)
	if want.Created == "" {
		want.Created = cur.Created
	}
	for _, id := range cur.Blocked {
		if app.Get("task", id) == nil && !slices.Contains(want.Blocked, id) {
			want.Blocked = append(want.Blocked, id)
		}
	}
	for i, t := range want.Tags {
		for _, c := range cur.Tags {
			if strings.EqualFold(t, c) {
				want.Tags[i] = c
				break
			}
		}
	}
	block := ""
	if m := blockRefRe.FindString(want.Title); m != "" && strings.HasSuffix(cur.Title, m) {
		want.Title, block = strings.TrimSuffix(want.Title, m), m
	}
	return block
}

// backup keeps the note as it is in .opentodo/backup/ before the whole vault
// first writes to it.
func (e *engine) backup(p string) error {
	b, had := e.disk[p]
	if !had {
		return nil
	}
	full := filepath.Join(e.o.Dir, filepath.FromSlash(BackupDir), filepath.FromSlash(p))
	if _, err := os.Stat(full); err == nil {
		return nil
	}
	return writeAtomic(full, b)
}

// trashCount counts the tasks the ops trash.
func trashCount(ops []Op) int {
	n := 0
	for _, op := range ops {
		if op.Entity == "task" && op.Field == "deleted_at" && !nullish(op.Value) {
			n++
		}
	}
	return n
}

// trashBrake is the TrashError a whole-vault sync stops with, nil within
// MaxTrash, when allowed and outside a whole vault.
func (e *engine) trashBrake(trial Store) *TrashError {
	if !e.st.Whole || e.o.AllowTrash {
		return nil
	}
	te := &TrashError{N: trashCount(e.ops), Lines: e.appTrashedLines(trial)}
	if te.N+te.Lines > MaxTrash {
		return te
	}
	return nil
}
