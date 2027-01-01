package importer

import (
	"archive/zip"
	"bytes"
	"fmt"
	"io"
	"path"
	"slices"
	"strings"
	"time"
)

// ZIP uploads (OpenSpec change named-importers, design D2): a container, not a
// format. Entries are read in memory, never written to disk, under limits that
// keep a crafted archive from exhausting the server. All entries must be files of
// one format; a zipped "Things Database.thingsdatabase" folder hands its
// main.sqlite (and WAL) to the things-db profile.

const (
	// MaxArchiveEntries bounds the entries of an uploaded ZIP.
	MaxArchiveEntries = 1000
	// archiveExpansion bounds the unpacked size as a multiple of the upload limit.
	archiveExpansion = 10
)

func isZip(data []byte) bool { return bytes.HasPrefix(data, []byte("PK\x03\x04")) }

type archiveEntry struct {
	name string // path inside the archive
	data []byte
	mod  time.Time
}

// readArchive lists and reads the data entries of a ZIP within the limits.
func readArchive(data []byte, maxBytes int64) ([]archiveEntry, error) {
	limit := maxBytes * archiveExpansion
	return readArchiveWithin(data, limit, limit)
}

// readArchiveWithin is readArchive unpacking at most budget bytes; limit is
// the whole import's unpacked limit, which the refusal names.
func readArchiveWithin(data []byte, budget, limit int64) ([]archiveEntry, error) {
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return nil, &FileError{fmt.Sprintf("not a readable ZIP archive: %v", err)}
	}
	if len(zr.File) > MaxArchiveEntries {
		return nil, &FileError{fmt.Sprintf("the archive has more than %d entries", MaxArchiveEntries)}
	}
	if budget < 0 {
		budget = 0
	}
	// Compared one entry at a time, so a sum of huge declared sizes cannot wrap around.
	remaining := uint64(budget)
	for _, f := range zr.File {
		if f.UncompressedSize64 > remaining {
			return nil, &FileError{fmt.Sprintf("the archive is too large when unpacked (more than %d MB)", limit>>20)}
		}
		remaining -= f.UncompressedSize64
	}
	var out []archiveEntry
	var total int64
	for _, f := range zr.File {
		name := f.Name
		if f.FileInfo().IsDir() || strings.HasSuffix(name, "/") {
			continue
		}
		if strings.HasPrefix(name, "/") || strings.Contains(name, "\\") || containsDotDot(name) {
			return nil, &FileError{fmt.Sprintf("the archive contains an unsafe entry name %q", name)}
		}
		base := path.Base(name)
		if strings.HasPrefix(name, "__MACOSX/") || strings.HasPrefix(base, ".") {
			continue
		}
		rc, err := f.Open()
		if err != nil {
			return nil, &FileError{fmt.Sprintf("cannot read %s in the archive: %v", name, err)}
		}
		// The declared sizes can lie: enforce the limit on what is actually read.
		b, err := io.ReadAll(io.LimitReader(rc, budget-total+1))
		_ = rc.Close()
		if err != nil {
			return nil, &FileError{fmt.Sprintf("cannot read %s in the archive: %v", name, err)}
		}
		total += int64(len(b))
		if total > budget {
			return nil, &FileError{fmt.Sprintf("the archive is too large when unpacked (more than %d MB)", limit>>20)}
		}
		out = append(out, archiveEntry{name: name, data: b, mod: f.Modified})
	}
	if len(out) == 0 {
		return nil, &FileError{"the archive contains no files"}
	}
	return out, nil
}

func containsDotDot(name string) bool {
	return slices.Contains(strings.Split(name, "/"), "..")
}

// expandInner replaces ZIP entries by their own entries, one level deep: a
// Notion export can arrive as a ZIP of "Part-N" ZIPs. The unpacked total stays
// under the same limit as one archive: each inner archive unpacks only within
// what the entries before it left, so the total is bounded while reading, not
// after every inner archive is already in memory.
func expandInner(entries []archiveEntry, maxBytes int64) ([]archiveEntry, error) {
	limit := maxBytes * archiveExpansion
	var out []archiveEntry
	var total int64
	for _, e := range entries {
		if !strings.HasSuffix(strings.ToLower(e.name), ".zip") || !isZip(e.data) {
			out = append(out, e)
			total += int64(len(e.data))
			continue
		}
		if total >= limit {
			return nil, &FileError{fmt.Sprintf("the archive is too large when unpacked (more than %d MB)", limit>>20)}
		}
		inner, err := readArchiveWithin(e.data, limit-total, limit)
		if err != nil {
			return nil, fmt.Errorf("%s: %w", e.name, err)
		}
		for _, ie := range inner {
			total += int64(len(ie.data))
			out = append(out, ie)
		}
	}
	if len(out) > MaxArchiveEntries {
		return nil, &FileError{fmt.Sprintf("the archive has more than %d entries", MaxArchiveEntries)}
	}
	if total > limit {
		return nil, &FileError{fmt.Sprintf("the archive is too large when unpacked (more than %d MB)", limit>>20)}
	}
	return out, nil
}

// archiveFormatOf names the format of an archive's entries as parseArchive
// would read them without a chosen format ("" when none matches).
func archiveFormatOf(entries []archiveEntry) string {
	for _, e := range entries {
		if e.name == "export.json" && (opentodoProfile{}).Detect(e.data) {
			return "opentodo"
		}
		if path.Base(e.name) == "main.sqlite" {
			return thingsFormat
		}
	}
	if _, ok := loopHabitsIndex(entries); ok {
		return loopHabitsFormat
	}
	if isNotionArchive(entries) {
		return notionFormat
	}
	if _, ok := isVikunjaArchive(entries); ok {
		return vikunjaFormat
	}
	if isMarkdownArchive(entries) {
		return markdownFormat
	}
	if p, err := Detect(entries[0].data, ""); err == nil {
		return archiveFormat(p.Name())
	}
	return ""
}

// DetectedFormat is the format data is read as when no format is chosen, ""
// when none matches: the preview names it when the chosen format differs.
func DetectedFormat(data []byte, maxBytes int64) string {
	if isXLSX(data) {
		return tickTickHabitsFormat
	}
	if isZip(data) {
		entries, err := readArchive(data, maxBytes)
		if err == nil && isOmniFocusArchive(entries) {
			return omnifocusBackupFormat
		}
		if err == nil {
			entries, err = expandInner(entries, maxBytes)
		}
		if err != nil || len(entries) == 0 {
			return ""
		}
		return archiveFormatOf(entries)
	}
	if p, err := Detect(data, ""); err == nil {
		return p.Name()
	}
	return ""
}

// parseArchive reads every entry with one profile and concatenates the rows.
func parseArchive(data []byte, opts Options) (*Parsed, error) {
	entries, err := readArchive(data, opts.maxBytesOrDefault())
	if err != nil {
		return nil, err
	}
	// An OmniFocus package: transaction ZIPs replayed in order, not expanded
	// as independent files (omnifocus-backup-import D1).
	if isOmniFocusArchive(entries) {
		return parseOmniFocusArchive(entries, opts)
	}
	if entries, err = expandInner(entries, opts.maxBytesOrDefault()); err != nil {
		return nil, err
	}
	// The newest entry time is when the export was made: Todoist dates without a
	// year take it from there.
	for _, e := range entries {
		if e.mod.After(opts.exportedAt) && e.mod.Year() > 1980 {
			opts.exportedAt = e.mod
		}
	}
	// An own ZIP export (attachments D12): export.json plus attachments/<id>/<name>.
	for _, e := range entries {
		if e.name != "export.json" || !(opentodoProfile{}).Detect(e.data) {
			continue
		}
		files := map[string][]byte{}
		for _, f := range entries {
			parts := strings.Split(f.name, "/")
			if len(parts) == 3 && parts[0] == "attachments" && parts[1] != "" {
				files[parts[1]] = f.data
			}
		}
		opts.ownFiles = files
		return parseOne(opentodoProfile{}, e.data, opts)
	}
	// A zipped Things database folder.
	for _, e := range entries {
		if path.Base(e.name) == "main.sqlite" {
			for _, w := range entries {
				if path.Base(w.name) == "main.sqlite-wal" && path.Dir(w.name) == path.Dir(e.name) {
					opts.thingsWAL = w.data
				}
			}
			if opts.Format != "" && opts.Format != thingsFormat {
				return nil, &FileError{fmt.Sprintf("format %s does not match the archive (a Things database)", opts.Format)}
			}
			return parseOne(thingsDBProfile{}, e.data, opts)
		}
	}
	// Loop Habit Tracker's CSV export: Habits.csv, a folder of Checkmarks.csv per habit.
	if index, ok := loopHabitsIndex(entries); ok {
		return parseLoopArchive(index, entries, opts)
	}
	// A Notion export: database CSVs named with their page id, row pages beside them.
	if isNotionArchive(entries) {
		return parseNotionArchive(entries, opts)
	}
	// A Vikunja export: data.json, with the attachment files beside it.
	if data, ok := isVikunjaArchive(entries); ok {
		if opts.Format != "" && opts.Format != vikunjaFormat {
			return nil, &FileError{fmt.Sprintf("format %s does not match the archive (a Vikunja export)", opts.Format)}
		}
		opts.vikunjaFiles = vikunjaFiles(entries)
		return parseOne(vikunjaProfile{}, data, opts)
	}
	// Markdown notes (notes-import D2): a folder of .md files.
	if isMarkdownArchive(entries) {
		return parseMarkdownArchive(entries, opts)
	}
	var prof Profile
	for _, e := range entries {
		p, err := Detect(e.data, formatProfile(opts.Format))
		if err != nil {
			return nil, &FileError{fmt.Sprintf("%s in the archive matches no supported format", e.name)}
		}
		if prof != nil && p.Name() != prof.Name() {
			return nil, &FileError{fmt.Sprintf("the archive mixes formats (%s and %s); upload one format at a time", prof.Name(), p.Name())}
		}
		prof = p
	}
	out := &Parsed{}
	for _, e := range entries {
		o := opts
		o.entryName = e.name
		parsed, err := parseOne(prof, e.data, o)
		if err != nil {
			return nil, fmt.Errorf("%s: %w", e.name, err)
		}
		for i := range parsed.Rows {
			parsed.Rows[i].File = path.Base(e.name)
		}
		out.Rows = append(out.Rows, parsed.Rows...)
		out.Notes = mergeNames(out.Notes, parsed.Notes) // one note per remark, not per file
		out.Recognised = mergeNames(out.Recognised, parsed.Recognised)
		out.Ignored = mergeNames(out.Ignored, parsed.Ignored)
		out.ViewHints = append(out.ViewHints, parsed.ViewHints...)
		if len(out.Rows) > MaxRows {
			return nil, ErrTooManyRows
		}
	}
	out.Format = archiveFormat(prof.Name())
	return out, nil
}

// archiveFormat names the format of a ZIP of profile files (a Todoist backup).
func archiveFormat(profile string) string {
	if profile == todoistFormat {
		return todoistBackupFormat
	}
	return profile
}

func mergeNames(a, b []string) []string {
	seen := map[string]bool{}
	for _, s := range a {
		seen[s] = true
	}
	for _, s := range b {
		if !seen[s] {
			a = append(a, s)
			seen[s] = true
		}
	}
	return a
}
