package vault

import "strings"

// A whole vault note's `project` property (OpenSpec change
// whole-vault-note-project): the project of its lines that name none.

// notePID is the project a line of note p belongs to when it names none: the
// one its `project` property names, else its folder's.
func (e *engine) notePID(v *view, p, text string) string {
	if val, ok := e.whole.noteProjectValue(text); ok {
		if pid, found := v.projectByPath(val); found {
			return pid
		}
	}
	return e.folderPID(p)
}

// noteProjectValue is the text of a note's `project` property: a key of its
// front matter with one value on its line, quotes taken off. Not read in a
// SilverBullet space.
func (c wholeConfig) noteProjectValue(text string) (string, bool) {
	if c.space() {
		return "", false
	}
	lines := strings.Split(text, "\n")
	if strings.TrimSuffix(lines[0], "\r") != "---" {
		return "", false
	}
	for _, l := range lines[1:] {
		l = strings.TrimSuffix(l, "\r")
		if strings.TrimRight(l, " \t") == "---" {
			return "", false
		}
		rest, ok := strings.CutPrefix(l, "project:")
		if !ok {
			continue
		}
		val := strings.Trim(rest, " \t")
		if len(val) >= 2 && (val[0] == '"' || val[0] == '\'') && val[len(val)-1] == val[0] {
			val = strings.TrimSpace(val[1 : len(val)-1])
		}
		return val, val != ""
	}
	return "", false
}
