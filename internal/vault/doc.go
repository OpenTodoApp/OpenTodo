package vault

import (
	"regexp"
	"slices"
	"strings"
)

// A Doc is one parsed project file (design D3, D5, D8): front matter, then
// blocks (the part before the first section heading, then one per section),
// each holding prose chunks and task trees in file order.
type Doc struct {
	// Front holds the front matter lines the vault does not own, in order.
	Front    []string
	HasFront bool
	ID       string
	Color    string
	Icon     string
	// Flow is the project's flow when it is not Parallel: sequential or area (project-flow-modes).
	Flow string
	// UnknownFlow is an opentodo-flow value the vault does not know: the line
	// stays in Front as written and nothing is synced from it.
	UnknownFlow string
	// Status is "maintenance" while the project is in maintenance, else ""
	// (project-review-cadence); UnknownStatus is an opentodo-status value the
	// vault does not know, kept in Front as written.
	Status        string
	UnknownStatus string
	// byPath: the file was matched to its project by its path, not by an
	// `opentodo-id` (merge.go mapFiles); it carries no front-matter edits.
	byPath bool
	Blocks []*Block
	// format is how the file's task lines are read and printed.
	format Format
}

// Block is the part of a file before the first section heading (Section "")
// or one `## heading` and what follows it.
type Block struct {
	Heading bool
	Section string
	Items   []Item
}

// Item is a prose chunk or a top-level task tree.
type Item struct {
	Prose []string
	Task  *Node
}

// Node is a task line with its note and subtasks.
type Node struct {
	Line     Line
	Note     []string
	Children []*Node
	// Raw is the line as written, for the conflict file.
	Raw string
}

// Owned front-matter keys.
const (
	keyID    = "opentodo-id"
	keyColor = "opentodo-color"
	keyIcon  = "opentodo-icon"
	keyFlow  = "opentodo-flow"
)

var (
	headingRe    = regexp.MustCompile(`^##[ \t]+(.+?)[ \t]*#*[ \t]*$`)
	anyHeadingRe = regexp.MustCompile(`^#{1,6}[ \t]`)
	frontKeyRe   = regexp.MustCompile(`^([A-Za-z0-9_-]+):[ \t]*(.*)$`)
)

// unquote strips YAML quotes from a scalar.
func unquote(v string) string {
	v = strings.TrimSpace(v)
	if len(v) >= 2 && (v[0] == '"' && v[len(v)-1] == '"' || v[0] == '\'' && v[len(v)-1] == '\'') {
		return v[1 : len(v)-1]
	}
	return v
}

// ParseDoc parses a project file. isSection reports whether a heading names a
// section of the file's project; a `##` heading is a section heading when it
// does or when task lines follow it before the next heading, otherwise it is
// prose.
func ParseDoc(text string, isSection func(name string) bool) *Doc {
	return parseDoc(text, isSection, FormatObsidian)
}

// parseDoc parses a project file written in format f.
func parseDoc(text string, isSection func(name string) bool, f Format) *Doc {
	// A lone carriage return (old Mac line ends) is a line end too; kept, a run
	// of them would shrink by one on every print and read.
	text = strings.ReplaceAll(strings.ReplaceAll(text, "\r\n", "\n"), "\r", "\n")
	lines := strings.Split(text, "\n")
	if len(lines) > 0 && lines[len(lines)-1] == "" {
		lines = lines[:len(lines)-1]
	}
	d := &Doc{format: f}
	i := 0
	if len(lines) > 0 && strings.TrimSpace(lines[0]) == "---" {
		for j := 1; j < len(lines); j++ {
			if strings.TrimSpace(lines[j]) == "---" {
				d.HasFront = true
				for _, l := range lines[1:j] {
					m := frontKeyRe.FindStringSubmatch(l)
					switch {
					case m != nil && m[1] == keyID:
						d.ID = unquote(m[2])
					case m != nil && m[1] == keyColor:
						d.Color = unquote(m[2])
					case m != nil && m[1] == keyIcon:
						d.Icon = unquote(m[2])
					// A flow the vault knows; an unknown value stays in the file as written.
					case m != nil && m[1] == keyFlow && fileFlow(unquote(m[2])) != "?":
						d.Flow = fileFlow(unquote(m[2]))
					case m != nil && m[1] == keyFlow:
						d.UnknownFlow = unquote(m[2])
						d.Front = append(d.Front, l)
					case m != nil && m[1] == keyStatus && fileStatus(unquote(m[2])) != "?":
						d.Status = fileStatus(unquote(m[2]))
					case m != nil && m[1] == keyStatus:
						d.UnknownStatus = unquote(m[2])
						d.Front = append(d.Front, l)
					default:
						d.Front = append(d.Front, l)
					}
				}
				i = j + 1
				break
			}
		}
	}
	body := lines[i:]
	block := &Block{}
	d.Blocks = append(d.Blocks, block)
	var prose []string
	flushProse := func() {
		// Blank lines around a chunk are layout, not content.
		for len(prose) > 0 && strings.TrimSpace(prose[0]) == "" {
			prose = prose[1:]
		}
		for len(prose) > 0 && strings.TrimSpace(prose[len(prose)-1]) == "" {
			prose = prose[:len(prose)-1]
		}
		if len(prose) > 0 {
			block.Items = append(block.Items, Item{Prose: prose})
		}
		prose = nil
	}
	var stack []frame
	for k := range body {
		line := body[k]
		if m := headingRe.FindStringSubmatch(line); m != nil {
			name := strings.TrimSpace(m[1])
			if isSection != nil && isSection(name) || tasksFollow(body[k+1:], f) {
				flushProse()
				stack = nil
				block = &Block{Heading: true, Section: name}
				d.Blocks = append(d.Blocks, block)
				continue
			}
		}
		if h, content, ok := f.taskHead(line); ok {
			w := widthOf(h.indent)
			for len(stack) > 0 && stack[len(stack)-1].width >= w {
				stack = stack[:len(stack)-1]
			}
			n := &Node{Line: f.parseLine(h, content), Raw: line}
			if len(stack) == 0 {
				flushProse()
				block.Items = append(block.Items, Item{Task: n})
			} else {
				parent := stack[len(stack)-1].node
				parent.Children = append(parent.Children, n)
			}
			stack = append(stack, frame{n, w})
			continue
		}
		// A line indented under an open task (or a blank line followed by one)
		// belongs to the deepest task it is indented under: that task's note.
		if len(stack) > 0 {
			target, skip := noteTarget(line, body[k+1:], stack, f)
			if skip {
				continue
			}
			if target >= 0 {
				f := stack[target]
				stack = stack[:target+1]
				f.node.Note = append(f.node.Note, line)
				continue
			}
			stack = nil
		}
		prose = append(prose, line)
	}
	flushProse()
	for _, b := range d.Blocks {
		for _, it := range b.Items {
			if it.Task != nil {
				finishNotes(it.Task, f)
			}
		}
	}
	return d
}

// tasksFollow reports whether a task line comes before the next heading.
func tasksFollow(rest []string, f Format) bool {
	for _, l := range rest {
		if anyHeadingRe.MatchString(l) {
			return false
		}
		if f.isTask(l) {
			return true
		}
	}
	return false
}

// frame is an open task line and its indentation width while parsing.
type frame struct {
	node  *Node
	width int
}

// noteTarget returns the index in stack of the task a non-task line is a note
// of, or -1 when it is not indented under any. A blank line belongs to the
// note when the next non-blank line does; a blank line before an indented
// subtask is layout and skipped.
func noteTarget(line string, rest []string, stack []frame, f Format) (int, bool) {
	probe := line
	if strings.TrimSpace(line) == "" {
		probe = ""
		for _, l := range rest {
			if strings.TrimSpace(l) != "" {
				probe = l
				break
			}
		}
		if probe == "" {
			return -1, false
		}
		if f.isTask(probe) {
			// A blank line between subtasks is layout, kept out of notes.
			pw := widthOf(leadingSpace(probe))
			return -1, pw > 0 && pw > stack[0].width
		}
	}
	w := widthOf(leadingSpace(probe))
	for i, s := range slices.Backward(stack) {
		if w > s.width {
			return i, false
		}
	}
	return -1, false
}

func leadingSpace(s string) string {
	return s[:len(s)-len(strings.TrimLeft(s, " \t"))]
}

// finishNotes trims each note's blank edges, removes the indentation the
// printer adds and turns `* [ ]` back into `- [ ]` (the printer writes a note's
// checklist with `*` so it is never read as subtasks).
func finishNotes(n *Node, f Format) {
	for len(n.Note) > 0 && strings.TrimSpace(n.Note[len(n.Note)-1]) == "" {
		n.Note = n.Note[:len(n.Note)-1]
	}
	width := widthOf(n.Line.Indent) + 2
	for i, l := range n.Note {
		if strings.TrimSpace(l) == "" {
			n.Note[i] = "" // the printer writes a blank note line empty
			continue
		}
		n.Note[i] = f.noteFromFile(dedent(l, width))
	}
	for _, c := range n.Children {
		finishNotes(c, f)
	}
}

// dedent removes up to width columns of indentation.
func dedent(s string, width int) string {
	w := 0
	for i, r := range s {
		if w >= width {
			return s[i:]
		}
		switch r {
		case ' ':
			w++
		case '\t':
			w += 2
		default:
			return s[i:]
		}
	}
	return ""
}

var (
	noteDashBox = regexp.MustCompile(`^([ \t]*)- \[([ xX])\]`)
	noteStarBox = regexp.MustCompile(`^([ \t]*)\* \[([ xX])\]`)
)

func noteToFile(s string) string   { return noteDashBox.ReplaceAllString(s, "$1* [$2]") }
func noteFromFile(s string) string { return noteStarBox.ReplaceAllString(s, "$1- [$2]") }

// NoteText is a task's note as Markdown.
func (n *Node) NoteText() string { return strings.Join(n.Note, "\n") }

// Print writes a document: front matter, then each block's heading, prose
// chunks and task runs separated by one blank line (design D8).
func (d *Doc) Print() string {
	var b strings.Builder
	if d.HasFront || d.ID != "" {
		b.WriteString("---\n")
		if d.ID != "" {
			b.WriteString(keyID + ": " + d.ID + "\n")
		}
		if d.Color != "" {
			b.WriteString(keyColor + ": \"" + d.Color + "\"\n")
		}
		if d.Icon != "" {
			b.WriteString(keyIcon + ": " + d.Icon + "\n")
		}
		if d.Flow != "" {
			b.WriteString(keyFlow + ": " + d.Flow + "\n")
		}
		if d.Status != "" {
			b.WriteString(keyStatus + ": " + d.Status + "\n")
		}
		for _, l := range d.Front {
			b.WriteString(l + "\n")
		}
		b.WriteString("---\n")
	}
	var chunks []string
	for _, bl := range d.Blocks {
		if bl.Heading {
			chunks = append(chunks, "## "+bl.Section)
		}
		var run []string
		flushRun := func() {
			if len(run) > 0 {
				chunks = append(chunks, strings.Join(run, "\n"))
				run = nil
			}
		}
		for _, it := range bl.Items {
			if it.Task != nil {
				// A top-level task keeps its own indentation: prose indented
				// like it after a blank line must stay prose, not become its
				// note on the next read.
				run = append(run, printNode(it.Task, it.Task.Line.Indent, d.format)...)
				continue
			}
			flushRun()
			chunks = append(chunks, strings.Join(it.Prose, "\n"))
		}
		flushRun()
	}
	if len(chunks) > 0 {
		if b.Len() > 0 {
			b.WriteString("\n")
		} else if first, _, _ := strings.Cut(chunks[0], "\n"); strings.TrimSpace(first) == "---" {
			b.WriteString("\n") // prose starting with --- is not front matter
		}
		b.WriteString(strings.Join(chunks, "\n\n"))
		b.WriteString("\n")
	}
	return b.String()
}

// printNode writes a task line, its note and its subtasks.
func printNode(n *Node, indent string, f Format) []string {
	l := n.Line
	l.Indent = indent
	out := []string{f.printLine(l)}
	for _, nl := range n.Note {
		if strings.TrimSpace(nl) == "" {
			out = append(out, "")
			continue
		}
		out = append(out, indent+"  "+f.noteToFile(nl))
	}
	for _, c := range n.Children {
		out = append(out, printNode(c, indent+"  ", f)...)
	}
	return out
}

// Walk visits every task node of a document with its block and parent.
func (d *Doc) Walk(fn func(b *Block, parent, n *Node)) {
	var visit func(b *Block, parent, n *Node)
	visit = func(b *Block, parent, n *Node) {
		fn(b, parent, n)
		for _, c := range n.Children {
			visit(b, n, c)
		}
	}
	for _, b := range d.Blocks {
		for _, it := range b.Items {
			if it.Task != nil {
				visit(b, nil, it.Task)
			}
		}
	}
}

// fileFlow maps a project flow onto the opentodo-flow value (project-flow-modes):
// "" for Parallel (the key is left out), sequential or area, and "?" for a
// value the vault does not know.
func fileFlow(v string) string {
	switch v {
	case "", "parallel":
		return ""
	case "sequential", "area":
		return v
	}
	return "?"
}
