package importer

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
	"time"
)

// TickTick's CSV backup (OpenSpec change named-importers): a preamble of quoted
// values (the export date, the version and a status legend, which may span
// several lines) before a 25-column header. Lists become projects inside their
// folders, the board column is the section, checklists become subtasks.

const tickTickFormat = "ticktick-csv"

type tickTickProfile struct{}

func (tickTickProfile) Name() string        { return tickTickFormat }
func (tickTickProfile) Description() string { return "TickTick: the CSV backup from Settings, Backup" }

// tickTickRecords reads the CSV and returns the preamble records, the header and
// a reader positioned at the first task record.
func tickTickRecords(data []byte) (pre [][]string, header []string, r *csvReader, err error) {
	r = newCSVReader(trimBOM(data))
	r.FieldsPerRecord = -1
	r.LazyQuotes = true
	for range 20 {
		rec, err := r.Read()
		if err != nil {
			return nil, nil, nil, err
		}
		if len(rec) > 0 && strings.TrimSpace(rec[0]) == "Folder Name" {
			return pre, rec, r, nil
		}
		pre = append(pre, rec)
	}
	return nil, nil, nil, errors.New("no TickTick header")
}

func (tickTickProfile) Detect(data []byte) bool {
	if !bytes.HasPrefix(bytes.TrimLeft(trimBOM(data), "\""), []byte("Date:")) {
		return false
	}
	_, h, _, err := tickTickRecords(data)
	if err != nil || len(h) < 4 {
		return false
	}
	return strings.TrimSpace(h[1]) == "List Name" && strings.TrimSpace(h[2]) == "Title" && strings.TrimSpace(h[3]) == "Kind"
}

func (tickTickProfile) Read(rd io.Reader, opts Options) (*Parsed, error) {
	data, err := io.ReadAll(rd)
	if err != nil {
		return nil, err
	}
	pre, header, r, err := tickTickRecords(data)
	if le, ok := errors.AsType[*LimitError](err); ok {
		return nil, le
	}
	if err != nil {
		return nil, &FileError{"cannot find the TickTick header (Folder Name, List Name, Title, …)"}
	}
	col := map[string]int{}
	for i, h := range header {
		col[strings.TrimSpace(h)] = i
	}
	out := &Parsed{}
	for _, p := range pre {
		if len(p) > 0 && strings.HasPrefix(strings.TrimSpace(p[0]), "Version:") {
			out.Notes = append(out.Notes, "TickTick backup "+strings.TrimSpace(p[0]))
		}
	}
	loc := opts.Location()
	folders := map[string]bool{}
	lists := map[string]bool{}
	if err := r.eachRecord(col, &out.Rows, func(line int, rec []string, get func(string) string) error {
		folder, list := get("Folder Name"), get("List Name")
		folderSource, listSource := "", ""
		if folder != "" {
			folderSource = "ticktick:folder:" + folder
			if !folders[folder] {
				folders[folder] = true
				out.Rows = append(out.Rows, Row{Line: line, Kind: KindProject, SourceID: folderSource, Title: folder})
			}
		}
		if list != "" && !strings.EqualFold(list, "Inbox") {
			listSource = "ticktick:list:" + folder + "/" + list
			if !lists[listSource] {
				lists[listSource] = true
				out.Rows = append(out.Rows, Row{Line: line, Kind: KindProject, SourceID: listSource, Title: list, ParentSourceID: folderSource})
				if strings.EqualFold(get("View Mode"), "kanban") {
					out.ViewHints = append(out.ViewHints, ViewHint{ProjectSourceID: listSource, View: "board"})
				}
			}
		}
		row := Row{Line: line, Kind: KindTask, ProjectSourceID: listSource, SectionName: get("Column Name")}
		if id := get("taskId"); id != "" {
			row.SourceID = "ticktick:" + id
		} else {
			row.SourceID = fmt.Sprintf("ticktick:line:%d", line)
		}
		row.Origin = importedOrigin("ticktick", row.SourceID)
		if p := get("parentId"); p != "" {
			row.ParentSourceID = "ticktick:" + p
		}
		row.Title = get("Title")
		if row.Title == "" {
			row.fail("title is required")
		}
		row.Labels = splitList(get("Tags"))
		tickTickTaskFields(&row, get, loc)
		var items []tickTickItem
		row.Description = get("Content")
		if strings.EqualFold(get("Kind"), "CHECKLIST") {
			row.Description, items = tickTickChecklist(row.Description)
		}
		if len(out.Rows)+1+len(items) > MaxRows {
			return ErrTooManyRows
		}
		out.Rows = append(out.Rows, row)
		for i, it := range items {
			item := Row{Line: line, Kind: KindTask, SourceID: row.SourceID + ":item:" + strconv.Itoa(i+1),
				Title: it.title, ProjectSourceID: listSource, SectionName: row.SectionName, ParentSourceID: row.SourceID, Completed: it.done}
			if row.Completed {
				// Nothing is left to do under a closed task, whatever its items say.
				item.Completed, item.CompletedAt = true, row.CompletedAt
			}
			item.Origin = importedOrigin("ticktick", item.SourceID)
			out.Rows = append(out.Rows, item)
		}
		return nil
	}); err != nil {
		return nil, err
	}
	return out, nil
}

// tickTickTaskFields reads a task row's priority, due date, reminders,
// repeat rule, status and timestamps; loc is the import's zone, which the
// row's Timezone overrides.
func tickTickTaskFields(row *Row, get func(string) string, loc *time.Location) {
	switch get("Priority") {
	case "5":
		row.Priority = 1
	case "3":
		row.Priority = 2
	case "1":
		row.Priority = 3
	case "0", "":
	default:
		row.warn("priority %q not recognised; imported as p4", get("Priority"))
	}
	zone := loc
	if tz := get("Timezone"); tz != "" {
		if z, err := time.LoadLocation(tz); err == nil {
			zone = z
		}
	}
	if d := get("Due Date"); d != "" {
		due, err := tickTickDue(d, truthy(get("Is All Day")), truthy(get("Is Floating")), zone)
		if err != nil {
			row.warn("due date %q not understood; imported without a due date", d)
		} else {
			row.Due = due
		}
	}
	if rem := get("Reminder"); rem != "" {
		for part := range strings.FieldsFuncSeq(rem, func(r rune) bool { return r == ',' || r == '\n' || r == '\r' }) {
			if part = strings.TrimSpace(part); part == "" {
				continue
			}
			rr, err := reminderFromString(part, zone)
			if err != nil {
				row.warn("reminder %q not supported; dropped", part)
				continue
			}
			if !rr.Absolute && truthy(get("Is All Day")) {
				// An all-day task's trigger counts from midnight (PT9H is 09:00 on
				// the day, as in iCalendar); ours count from 09:00.
				rr.Offset -= 9 * 60
			}
			row.Reminders = append(row.Reminders, rr)
		}
	}
	if rep := get("Repeat"); rep != "" {
		setRecurrence(row, rep)
	}
	switch get("Status") {
	case "2":
		row.Completed = true
	case "-1":
		row.Completed = true
		row.Labels = append(row.Labels, "canceled")
	}
	if row.Completed {
		if ts, err := tickTickTime(get("Completed Time"), zone); err == nil {
			row.CompletedAt = ts
		}
	}
	if ts, err := tickTickTime(get("Created Time"), zone); err == nil {
		row.CreatedAt = ts
	}
}

// tickTickDue reads "2026-10-14T16:00:00+0000" as the date (all-day) or the
// wall clock the user saw: in the task's zone, or as written when floating.
func tickTickDue(s string, allDay, floating bool, zone *time.Location) (*Due, error) {
	t, err := time.Parse("2006-01-02T15:04:05-0700", s)
	if err != nil {
		if t, err = time.Parse(time.RFC3339, s); err != nil {
			return parseDue(s, zone)
		}
	}
	if !floating {
		t = t.In(zone)
	}
	if allDay {
		return &Due{Date: t.Format("2006-01-02")}, nil
	}
	return &Due{Date: t.Format("2006-01-02"), Time: t.Format("15:04")}, nil
}

// tickTickTime reads a timestamp such as "2026-10-14T08:00:00+0000" (an offset
// without a colon, which RFC 3339 layouts refuse).
func tickTickTime(s string, zone *time.Location) (int64, error) {
	if t, err := time.Parse("2006-01-02T15:04:05-0700", strings.TrimSpace(s)); err == nil {
		return t.UnixMilli(), nil
	}
	return parseTimestamp(s, zone)
}

// tickTickItem is one item of a checklist.
type tickTickItem struct {
	done  bool
	title string
}

// tickTickLines puts every checklist item on a line of its own: a backup may
// write several on one line, each starting at its "▪" or "▫".
var tickTickLines = strings.NewReplacer("\r\n", "\n", "\r", "\n", "▪", "\n▪", "▫", "\n▫")

// tickTickChecklist splits a checklist task's content into its description,
// the lines without a mark, and its items.
func tickTickChecklist(content string) (string, []tickTickItem) {
	var text []string
	var items []tickTickItem
	for line := range strings.SplitSeq(tickTickLines.Replace(content), "\n") {
		done, title, ok := tickTickMark(line)
		if !ok {
			text = append(text, line)
			continue
		}
		if n := len(text); n > 0 && strings.TrimSpace(text[n-1]) == "" {
			text = text[:n-1] // the break before the item
		}
		if title != "" {
			items = append(items, tickTickItem{done, title})
		}
	}
	return strings.TrimSpace(strings.Join(text, "\n")), items
}

// tickTickMark reads the mark a checklist item starts with: "▪" is a checked
// item, "▫" an open one. ok is false for a line without a mark.
func tickTickMark(s string) (done bool, title string, ok bool) {
	s = strings.TrimSpace(s)
	for _, m := range []string{"▪", "- [x]", "[x]"} {
		if rest, found := strings.CutPrefix(s, m); found {
			return true, strings.TrimSpace(rest), true
		}
	}
	for _, m := range []string{"▫", "- [ ]", "[ ]"} {
		if rest, found := strings.CutPrefix(s, m); found {
			return false, strings.TrimSpace(rest), true
		}
	}
	return false, "", false
}
