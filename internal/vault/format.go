package vault

import (
	"bytes"
	"errors"
	"fmt"
	"regexp"
	"sort"
	"strings"
)

// Format is how a vault writes its files (OpenSpec change
// vault-silverbullet). It is chosen once, when the vault is created, and kept
// in the state file.
type Format string

const (
	// FormatObsidian is the default: Obsidian Tasks emoji markers and Dataview
	// `[key:: value]` fields, a project with sub-projects as the folder note
	// `<name>/<name>.md`.
	FormatObsidian Format = ""
	// FormatSilverBullet writes SilverBullet attributes (`[key: value]`, the id
	// as `[ot: "…"]`), keeps a project's file beside the folder of its
	// sub-projects (`Work.md` and `Work/`) and leaves custom task states as
	// written.
	FormatSilverBullet Format = "silverbullet"
)

// ParseFormat reads a format name as `ot vault init --format` takes it.
func ParseFormat(s string) (Format, error) {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "", "obsidian":
		return FormatObsidian, nil
	case "silverbullet":
		return FormatSilverBullet, nil
	}
	return "", fmt.Errorf("unknown vault format %q: use obsidian or silverbullet", s)
}

// String is the format's name.
func (f Format) String() string {
	if f == FormatObsidian {
		return "obsidian"
	}
	return string(f)
}

// sb reports the SilverBullet format.
func (f Format) sb() bool { return f == FormatSilverBullet }

// LibraryDir is SilverBullet's folder of library pages (configuration,
// scripts, styles). A SilverBullet vault never reads it and never puts a
// project folder there.
const LibraryDir = "Library"

// head is the part of a task line before its content: indentation, bullet and
// checkbox state.
type head struct {
	indent string
	// bullet is "-" or, in the SilverBullet format, "*" as written.
	bullet string
	// state is the text between the brackets as written; " ", "x" or "X" for a
	// plain checkbox.
	state string
	done  bool
}

// sbTaskLineRe is a SilverBullet task line: a `-` or `*` item whose checkbox
// holds a space, `x`, `X` or a custom state without `:` or brackets
// (SilverBullet's own rule for states).
var sbTaskLineRe = regexp.MustCompile(`^([ \t]*)([-*]) \[([^\[\]:]+)\](?:[ \t]+(.*))?$`)

// taskHead reports whether a line is a task line in this format and returns
// its head and content. A SilverBullet line needs a title, or at least a
// field: `* [ ]` alone, as SilverBullet saves it while the title is still
// being typed, is not a task yet.
func (f Format) taskHead(s string) (head, string, bool) {
	if !f.sb() {
		indent, done, content, ok := isTaskLine(s)
		st := " "
		switch {
		case isCancelled(s):
			st = "-"
		case done:
			st = "x"
		}
		return head{indent: indent, bullet: "-", state: st, done: done}, content, ok
	}
	m := sbTaskLineRe.FindStringSubmatch(s)
	if m == nil || strings.TrimSpace(m[4]) == "" {
		return head{}, "", false
	}
	st := m[3]
	if st != " " && strings.TrimSpace(st) != st {
		return head{}, "", false // `[ x]`, `[DOING ]`: not a state SilverBullet reads
	}
	return head{indent: m[1], bullet: m[2], state: st, done: st == "x" || st == "X"}, m[4], true
}

// isTask reports a task line in this format.
func (f Format) isTask(s string) bool {
	_, _, ok := f.taskHead(s)
	return ok
}

// parseLine parses a task line's content in this format.
func (f Format) parseLine(h head, content string) Line {
	if !f.sb() {
		l := ParseLine(h.indent, h.done, content)
		l.Cancelled = h.state == "-"
		return l
	}
	l := parseTokens(h.indent, h.done, content, sbFieldAt)
	if h.bullet != "-" {
		l.Bullet = h.bullet
	}
	if custom(h.state) {
		l.State = h.state
	}
	return l
}

// custom reports a checkbox state other than open or done.
func custom(state string) bool { return state != "" && state != " " && state != "x" && state != "X" }

// printLine writes a task line in this format.
func (f Format) printLine(l Line) string {
	if !f.sb() {
		return PrintLine(l)
	}
	return printSB(l)
}

// idSuffix is what a line without an id gets appended when the sync gives it
// one.
func (f Format) idSuffix(id string) string {
	if f.sb() {
		return sbAttr("ot", quoteSB(id))
	}
	return markID + " " + id
}

// noteToFile writes a note's checklist line so it is never read as a
// subtask: `* [ ]` for Obsidian, `+ [ ]` for SilverBullet, which reads `*`
// items as tasks.
func (f Format) noteToFile(s string) string {
	if f.sb() {
		return sbNoteBox.ReplaceAllString(s, "$1+ [$2]")
	}
	return noteToFile(s)
}

// noteFromFile reads a note line back.
func (f Format) noteFromFile(s string) string {
	if f.sb() {
		return sbNotePlus.ReplaceAllString(s, "$1- [$2]")
	}
	return noteFromFile(s)
}

var (
	sbNoteBox  = regexp.MustCompile(`^([ \t]*)[-*] \[([ xX])\]`)
	sbNotePlus = regexp.MustCompile(`^([ \t]*)[*+] \[([ xX])\]`)
)

// The SilverBullet attribute names the vault maps, by field. `done` is
// SilverBullet's own completion flag, so the completion date is `completed`;
// `ot` is the task's id, so it does not clash with an `id` of the person's own.
var (
	sbNames = map[string]string{
		"due": "due", "start": "start", "completed": "done", "created": "created",
		"repeat": "recur", "priority": "priority", "ot": "id", "blocked": "blocked",
		"time": "time", "tz": "tz", "deadline": "deadline", "estimate": "estimate",
		"someday": "someday", "evening": "evening", "span": "span", "daypart": "daypart",
		"energy": "energy", "sector": "sector",
	}
	sbAttrRe = regexp.MustCompile(`^\[([A-Za-z][A-Za-z0-9_]*|field:[^:\[\]"]+)::?[ \t]*`)
)

// sbFieldAt recognises a SilverBullet attribute, a wiki link or a tag at the
// start of s. Attributes read with one colon or two (SilverBullet reads
// both); values are a quoted string or plain text up to the closing bracket.
func sbFieldAt(s string) (token, int, bool) {
	if strings.HasPrefix(s, "[[") {
		if end := strings.Index(s, "]]"); end >= 0 && !strings.Contains(s[2:end], "[[") {
			return token{kind: "unknown", text: s[:end+2]}, end + 2, true
		}
	}
	if m := sbAttrRe.FindStringSubmatch(s); m != nil {
		val, n, ok := sbValue(s[len(m[0]):])
		if !ok {
			return token{}, 0, false
		}
		n += len(m[0])
		key := m[1]
		if strings.TrimSpace(val) == "" {
			// `[due: ]` while it is being typed: text, kept as written.
			return token{kind: "unknown", text: s[:n]}, n, true
		}
		if kind, ok := sbNames[key]; ok {
			if kind == "priority" {
				p := strings.TrimSpace(val)
				if len(p) != 1 || p[0] < '1' || p[0] > '4' {
					return token{kind: "unknown", text: s[:n]}, n, true
				}
				return token{kind: "priority", text: s[:n], value: p}, n, true
			}
			return token{kind: kind, text: s[:n], value: val}, n, true
		}
		if readOnlyFields[key] || strings.HasPrefix(key, "field:") && strings.TrimSpace(key[len("field:"):]) != "" {
			return token{kind: "ro:" + key, text: s[:n], value: val}, n, true
		}
		return token{kind: "unknown", text: s[:n]}, n, true
	}
	if m := tagRe.FindStringSubmatch(s); m != nil && isTag(m[1]) {
		end := len(m[0])
		if end == len(s) || s[end] == ' ' || s[end] == '\t' {
			return token{kind: "tag", text: m[0], value: m[1]}, end, true
		}
	}
	return token{}, 0, false
}

// sbValue reads an attribute's value and its closing bracket: a YAML string
// in double or single quotes, or plain text without brackets or quotes. It
// returns the value and the bytes read.
func sbValue(s string) (string, int, bool) {
	var val string
	i := 0
	switch {
	case strings.HasPrefix(s, `"`):
		var b strings.Builder
		for i = 1; i < len(s); i++ {
			c := s[i]
			if c == '\\' && i+1 < len(s) {
				i++
				b.WriteByte(s[i])
				continue
			}
			if c == '"' {
				break
			}
			b.WriteByte(c)
		}
		if i >= len(s) {
			return "", 0, false
		}
		val, i = b.String(), i+1
	case strings.HasPrefix(s, `'`):
		var b strings.Builder
		for i = 1; i < len(s); i++ {
			if s[i] == '\'' {
				if i+1 < len(s) && s[i+1] == '\'' {
					b.WriteByte('\'')
					i++
					continue
				}
				break
			}
			b.WriteByte(s[i])
		}
		if i >= len(s) {
			return "", 0, false
		}
		val, i = b.String(), i+1
	default:
		end := strings.IndexAny(s, "[]\"'\\")
		if end < 0 || s[end] != ']' {
			return "", 0, false
		}
		return strings.TrimSpace(s[:end]), end + 1, true
	}
	for i < len(s) && (s[i] == ' ' || s[i] == '\t') {
		i++
	}
	if i >= len(s) || s[i] != ']' {
		return "", 0, false
	}
	return val, i + 1, true
}

// quoteSB writes a YAML double-quoted string.
func quoteSB(s string) string {
	return `"` + strings.NewReplacer(`\`, `\\`, `"`, `\"`, "\r", " ", "\n", " ").Replace(s) + `"`
}

func sbAttr(key, value string) string { return "[" + key + ": " + value + "]" }

// printSB writes a task line in the SilverBullet format, in the vault's field
// order: title, unknown text, tags, then attributes, the id last.
func printSB(l Line) string {
	var b strings.Builder
	b.WriteString(l.Indent)
	bullet := l.Bullet
	if bullet == "" {
		bullet = "-"
	}
	b.WriteString(bullet)
	switch {
	case l.Done:
		b.WriteString(" [x] ")
	case custom(l.State):
		b.WriteString(" [" + l.State + "] ")
	default:
		b.WriteString(" [ ] ")
	}
	parts := []string{escapeWith(l.Title, false, sbFieldAt)}
	if l.Title == "" {
		parts = nil
	}
	if l.Trailing != "" {
		parts = append(parts, escapeWith(l.Trailing, true, sbFieldAt))
	}
	for _, t := range l.Tags {
		parts = append(parts, "#"+t)
	}
	q := func(k, v string) {
		if v != "" {
			parts = append(parts, sbAttr(k, quoteSB(v)))
		}
	}
	q("due", l.Due)
	q("time", l.Time)
	q("tz", l.TZ)
	switch {
	case l.Start == "someday":
		parts = append(parts, sbAttr("someday", "true"))
	default:
		q("start", l.Start)
	}
	q("deadline", l.Deadline)
	q("estimate", l.Estimate)
	if l.Evening {
		parts = append(parts, sbAttr("evening", "true"))
	} else {
		q("daypart", l.DayPart)
	}
	if l.Span != "" {
		parts = append(parts, sbAttr("span", l.Span))
	}
	q("energy", l.Energy)
	q("sector", l.Sector)
	if l.Priority >= 1 && l.Priority <= 3 {
		parts = append(parts, sbAttr("priority", string(rune('0'+l.Priority))))
	}
	q("repeat", l.Recur)
	q("blocked", strings.Join(l.Blocked, ","))
	q("created", l.Created)
	if l.Done {
		q("completed", l.DoneDate)
	}
	keys := make([]string, 0, len(l.ReadOnly))
	for k := range l.ReadOnly {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		return readOnlyRank(keys[i]) < readOnlyRank(keys[j]) || (readOnlyRank(keys[i]) == readOnlyRank(keys[j]) && keys[i] < keys[j])
	})
	for _, k := range keys {
		parts = append(parts, sbAttr(k, quoteSB(l.ReadOnly[k])))
	}
	if l.ID != "" {
		parts = append(parts, sbAttr("ot", quoteSB(l.ID)))
	}
	b.WriteString(strings.Join(parts, " "))
	return b.String()
}

// holdsID reports whether a file's text carries a line's id field for id.
func (f Format) holdsID(b []byte, id string) bool {
	if !f.sb() {
		return bytes.Contains(b, []byte(markID+" "+id))
	}
	for _, form := range []string{`[ot: "%s"]`, `[ot:: "%s"]`, `[ot: %s]`, `[ot:: %s]`, `[ot: '%s']`, `[ot:: '%s']`} {
		if bytes.Contains(b, []byte(fmt.Sprintf(form, id))) {
			return true
		}
	}
	return false
}

// replaceID swaps a line's id field for old with one for id.
func (f Format) replaceID(line, old, id string) string {
	if !f.sb() {
		return strings.Replace(line, markID+" "+old, markID+" "+id, 1)
	}
	for _, form := range []string{`[ot: "%s"]`, `[ot:: "%s"]`, `[ot: %s]`, `[ot:: %s]`, `[ot: '%s']`, `[ot:: '%s']`} {
		if from := fmt.Sprintf(form, old); strings.Contains(line, from) {
			return strings.Replace(line, from, sbAttr("ot", quoteSB(id)), 1)
		}
	}
	return line
}

// fence is the folder a vault in this format never reads: SilverBullet's
// Library.
func (f Format) fence() string {
	if f.sb() {
		return LibraryDir
	}
	return ""
}

// ErrTaskNotesFormat refuses a TaskNotes folder in a vault that is not in the
// Obsidian format: TaskNotes is an Obsidian plugin.
var ErrTaskNotesFormat = errors.New("a TaskNotes folder can only be linked to a vault in the Obsidian format")

// ValidTag reports a tag name (without `#`) that a task line can carry.
func ValidTag(name string) bool {
	m := tagRe.FindStringSubmatch("#" + name)
	return m != nil && m[1] == name && isTag(name)
}

// sbMarkNames names a field in a message by its SilverBullet attribute.
var sbMarkNames = strings.NewReplacer(markDue, "due", markStart, "start", markDone, "completed", markRecur, "repeat", markBlocked, "blocked", markID, "ot")

// names writes a message about a line's fields with this format's names.
func (f Format) names(msg string) string {
	if f.sb() {
		return sbMarkNames.Replace(msg)
	}
	return msg
}
