package importer

import (
	"fmt"
	"io"
	"path"
	"regexp"
	"strings"
	"time"
	"unicode"
)

// Markdown notes (OpenSpec change notes-import, D2): one note per Markdown file,
// from a ZIP of a folder (an Obsidian vault, Bear's Markdown or TextBundle
// export, Apple Notes through an exporter app, any folder of .md files) or one
// .md file. Never detected from bytes alone: by the file names.

const markdownFormat = "markdown-notes"

// MaxNoteLabels bounds the labels one imported note takes from its tags.
const MaxNoteLabels = 10

type markdownProfile struct{}

func (markdownProfile) Name() string { return markdownFormat }
func (markdownProfile) Description() string {
	return "Markdown notes: a ZIP of .md files (Obsidian, Bear, Apple Notes exports) or one .md file"
}

// Detect never matches by content: Markdown is any text. Parse picks the
// profile by file name, parseArchive by the entries' names.
func (markdownProfile) Detect([]byte) bool { return false }

func (markdownProfile) Read(r io.Reader, opts Options) (*Parsed, error) {
	data, err := io.ReadAll(r)
	if err != nil {
		return nil, err
	}
	name := opts.entryName
	if name == "" {
		name = opts.fileName
	}
	return &Parsed{Rows: []Row{markdownNote(name, data)}}, nil
}

// isMarkdownName reports whether a file name is a Markdown file.
func isMarkdownName(name string) bool {
	ext := strings.ToLower(path.Ext(name))
	return ext == ".md" || ext == ".markdown"
}

// isMarkdownArchive reports whether a ZIP holds Markdown notes: at least one
// .md file, and no file another profile reads (CSV, JSON, a database).
func isMarkdownArchive(entries []archiveEntry) bool {
	md := false
	for _, e := range entries {
		if strings.HasPrefix(e.name, ".") || strings.Contains(e.name, "/.") {
			continue // app settings (.obsidian/) and trash (.trash/)
		}
		switch strings.ToLower(path.Ext(e.name)) {
		case ".md", ".markdown":
			md = true
		case ".csv", ".json", ".sqlite", ".ics", ".enex":
			return false
		}
	}
	return md
}

// parseMarkdownArchive reads every Markdown file of the archive as a note; the
// other files (images, attachments, app settings) are counted, not imported.
func parseMarkdownArchive(entries []archiveEntry, opts Options) (*Parsed, error) {
	if opts.Format != "" && opts.Format != markdownFormat {
		return nil, &FileError{fmt.Sprintf("format %s does not match the archive (Markdown notes)", opts.Format)}
	}
	out := &Parsed{Format: markdownFormat}
	other := 0
	for _, e := range entries {
		if strings.HasPrefix(e.name, ".") || strings.Contains(e.name, "/.") {
			continue
		}
		if !isMarkdownName(e.name) {
			other++
			continue
		}
		row := markdownNote(e.name, e.data)
		row.Line, row.File = 1, path.Base(e.name)
		out.Rows = append(out.Rows, row)
		if len(out.Rows) > MaxRows {
			return nil, ErrTooManyRows
		}
	}
	if other > 0 {
		out.Notes = append(out.Notes, fmt.Sprintf("%d other %s (images, attachments) not imported: a notes import brings the text", other, plural(other, "file", "files")))
	}
	return out, nil
}

var (
	frontMatterRE = regexp.MustCompile(`(?s)\A---[ \t]*\n(.*?)\n---[ \t]*(?:\n|\z)`)
	// An inline tag: #word, #nested/tag (Obsidian, Bear), not a heading's "# "
	// and not a number alone (#12 is an issue reference).
	inlineTagRE = regexp.MustCompile(`(?:^|[\s(])#([\p{L}\p{N}_][\p{L}\p{N}_/\-]*)`)
	fenceRE     = regexp.MustCompile("(?s)```.*?```|`[^`\n]*`")
)

// markdownNote reads one Markdown file into a note row: the title from the
// front matter, a first-line heading or the file name; tags from the front
// matter and inline #tags as labels; the rest as the note's text.
func markdownNote(name string, data []byte) Row {
	text := strings.ReplaceAll(string(trimBOM(data)), "\r\n", "\n")
	row := Row{Kind: KindNote, SourceID: "markdown:" + name, Line: 1}
	var title string
	var tags []string
	if m := frontMatterRE.FindStringSubmatchIndex(text); m != nil {
		title, tags, row.CreatedAt = frontMatter(text[m[2]:m[3]])
		text = text[m[1]:]
	}
	body := strings.TrimLeft(text, "\n")
	if first, rest, _ := strings.Cut(body, "\n"); title == "" && strings.HasPrefix(first, "# ") {
		title, body = strings.TrimSpace(first[2:]), strings.TrimLeft(rest, "\n")
	}
	if title == "" {
		title = fileTitle(name)
	}
	row.Title = cutRunes(title, 500)
	row.Description = strings.TrimRight(body, " \n")
	for _, m := range inlineTagRE.FindAllStringSubmatch(fenceRE.ReplaceAllString(body, ""), -1) {
		if strings.IndexFunc(m[1], func(r rune) bool { return !unicode.IsDigit(r) }) >= 0 {
			tags = append(tags, m[1])
		}
	}
	row.Labels = noteLabels(tags, &row)
	return row
}

// fileTitle is a note title from its file name: a TextBundle's folder name, else
// the file's name without its extension.
func fileTitle(name string) string {
	dir, base := path.Dir(name), path.Base(name)
	if strings.EqualFold(path.Ext(dir), ".textbundle") && strings.HasPrefix(strings.ToLower(base), "text.") {
		base = path.Base(dir)
	}
	return strings.TrimSuffix(base, path.Ext(base))
}

// frontMatter reads the few keys a note takes from YAML front matter: title,
// tags (a list, inline or one per line) and created (or date).
func frontMatter(fm string) (title string, tags []string, created int64) {
	key := ""
	for line := range strings.SplitSeq(fm, "\n") {
		if item, ok := strings.CutPrefix(strings.TrimSpace(line), "- "); ok {
			if key == "tags" {
				tags = append(tags, unquote(item))
			}
			continue
		}
		k, v, ok := strings.Cut(line, ":")
		if !ok || strings.HasPrefix(line, " ") {
			continue
		}
		key, v = strings.ToLower(strings.TrimSpace(k)), strings.TrimSpace(v)
		switch key {
		case "title":
			title = unquote(v)
		case "tags", "tag":
			key = "tags"
			for _, t := range strings.FieldsFunc(strings.Trim(v, "[]"), func(r rune) bool { return r == ',' || r == ' ' }) {
				tags = append(tags, unquote(t))
			}
		case "created", "date", "created_at":
			created = frontMatterTime(unquote(v))
		}
	}
	return title, tags, created
}

func unquote(s string) string {
	s = strings.TrimSpace(s)
	if len(s) >= 2 && (s[0] == '"' && s[len(s)-1] == '"' || s[0] == '\'' && s[len(s)-1] == '\'') {
		s = s[1 : len(s)-1]
	}
	return strings.TrimPrefix(s, "#")
}

func frontMatterTime(v string) int64 {
	for _, layout := range []string{time.RFC3339, "2006-01-02T15:04:05", "2006-01-02 15:04:05", "2006-01-02 15:04", "2006-01-02"} {
		if t, err := time.Parse(layout, v); err == nil {
			return t.UnixMilli()
		}
	}
	return 0
}

// noteLabels keeps a note's tags as label names: trimmed, without repeats
// (case ignored), at most MaxNoteLabels (the row says how many were left).
func noteLabels(tags []string, row *Row) []string {
	seen := map[string]bool{}
	var out []string
	for _, t := range tags {
		t = strings.TrimSpace(t)
		if t == "" || seen[strings.ToLower(t)] {
			continue
		}
		seen[strings.ToLower(t)] = true
		out = append(out, cutRunes(t, 100))
	}
	if len(out) > MaxNoteLabels {
		row.warn("%d tags left out: a note takes at most %d labels", len(out)-MaxNoteLabels, MaxNoteLabels)
		out = out[:MaxNoteLabels]
	}
	return out
}

func cutRunes(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}
