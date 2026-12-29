package importer

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// opentodoProfile reads the app's own export (`GET /api/v1/export`). Records are
// carried verbatim, ids and tombstones included, so the round trip is exact.
type opentodoProfile struct{}

func (opentodoProfile) Name() string { return "opentodo" }
func (opentodoProfile) Description() string {
	return "OpenTodo JSON export (exact round trip: ids, labels, sub-projects, sections, subtasks, notes, recurrence, reminders, views, your comments, tombstones)"
}

func (opentodoProfile) Detect(data []byte) bool {
	top, ok := topLevel(data)
	if !ok {
		return false
	}
	var format string
	return json.Unmarshal(top["format"], &format) == nil && format == "opentodo-export"
}

func (opentodoProfile) Read(r io.Reader, opts Options) (*Parsed, error) {
	var doc struct {
		Format   string                       `json:"format"`
		Version  int                          `json:"version"`
		Labels   []map[string]json.RawMessage `json:"labels"`
		Projects []map[string]json.RawMessage `json:"projects"`
		Tasks    []map[string]json.RawMessage `json:"tasks"`
		Sections []map[string]json.RawMessage `json:"sections"`
		// Notes are standalone notes (notes-overview D9); like a task's, a
		// note's pending appends are its `appends` list, unfolded below.
		Notes []map[string]json.RawMessage `json:"notes"`
		// Fields are custom field definitions (custom-fields); a task's values
		// are its `fields` object, unfolded into `fields.<id>` keys below.
		Fields    []map[string]json.RawMessage `json:"fields"`
		Reminders []map[string]json.RawMessage `json:"reminders"`
		Views     []map[string]json.RawMessage `json:"views"`
		// Rules are automation rules (automation-rules); ids of labels,
		// projects, sections and webhooks are kept as exported.
		Rules []map[string]json.RawMessage `json:"rules"`
		// Comments with reactions folded (editor-everywhere D8); only the
		// importing account's are imported (import-own-comments D1).
		Comments []map[string]json.RawMessage `json:"comments"`
		// Attachments are file and link metadata (OpenSpec attachments, design D12).
		Attachments []map[string]json.RawMessage `json:"attachments"`
		// TimeEntries are the entries the exporting account could read
		// (time-tracking D11), its own and other members' on shared tasks.
		TimeEntries []map[string]json.RawMessage `json:"time_entries"`
		// Places are the exporting account's saved places (task-locations D1);
		// tasks link to them by id in location.place_id.
		Places []map[string]json.RawMessage `json:"places"`
		// Themes are the exporting account's custom themes (theme-editor D1),
		// chosen in user_prefs as "user:<id>"; ids are kept, so the choices hold.
		Themes []map[string]json.RawMessage `json:"themes"`
		// Objectives are the account's quarterly and weekly objectives
		// (plan-objectives D7), tombstones included.
		Objectives []map[string]json.RawMessage `json:"objectives"`
		// Memory is what the assistant remembers (assistant-memory D1), tombstones included.
		Memory []map[string]json.RawMessage `json:"memory"`
		// People and PersonLinks are the people the user keeps and their links to
		// tasks (people D1), tombstones included.
		People        []map[string]json.RawMessage `json:"people"`
		PersonLinks   []map[string]json.RawMessage `json:"person_links"`
		Circles       []map[string]json.RawMessage `json:"circles"`
		PersonTies    []map[string]json.RawMessage `json:"person_ties"`
		PersonTouches []map[string]json.RawMessage `json:"person_touches"`
		// UserID is the exporting account.
		UserID string `json:"userId"`
		// UserPrefs is the exporting account's date and time preferences row
		// (date-time-preferences D1); it is restored like any other record.
		UserPrefs []map[string]json.RawMessage `json:"user_prefs"`
		// Review is when the exporting account last finished a weekly review
		// (stats-and-review D4).
		Review []map[string]json.RawMessage `json:"review"`
		// ProjectPrefs are the exporting account's personal per-project rows
		// (activity-feed D1, open-loops-method D4), keyed by project id.
		ProjectPrefs []map[string]json.RawMessage `json:"project_prefs"`
		// Template marks a template file (project-templates D1); import is unchanged.
		Template *TemplateInfo `json:"template"`
		// Workspaces of the exporting account (OpenSpec change workspaces);
		// members and groups in it are never imported.
		Workspaces []ExportedWorkspace `json:"workspaces"`
	}
	if err := json.NewDecoder(r).Decode(&doc); err != nil {
		return nil, &FileError{fmt.Sprintf("not a readable OpenTodo export: %v", err)}
	}
	if doc.Format != "opentodo-export" {
		return nil, &FileError{`not an OpenTodo export: "format" must be "opentodo-export"`}
	}
	if doc.Version < 1 {
		return nil, &FileError{fmt.Sprintf("unsupported export version %d", doc.Version)}
	}
	out := &Parsed{Version: doc.Version, Template: doc.Template, Workspaces: doc.Workspaces}
	if doc.Template != nil {
		out.Notes = append(out.Notes, "This file is a template. Importing it creates it once, with its own ids and dates; to start a fresh copy with dates moved to a start day, use From a template in the sidebar.")
	}
	taskTitles := map[string]string{}
	for _, e := range doc.Tasks {
		unfoldFieldValues(e)
		var id, title string
		_ = json.Unmarshal(e["id"], &id)
		_ = json.Unmarshal(e["title"], &title)
		taskTitles[id] = title
	}
	for _, list := range [][]map[string]json.RawMessage{doc.Tasks, doc.Notes} {
		for _, e := range list {
			unfoldAppends(e)
		}
	}
	add := func(kind, titleField string, list []map[string]json.RawMessage) {
		for i, e := range list {
			row := Row{Line: i + 1, Kind: kind, Entity: e}
			var id string
			if err := json.Unmarshal(e["id"], &id); err != nil || id == "" {
				row.fail("%s #%d has no id", kind, i+1)
			}
			row.SourceID = id
			_ = json.Unmarshal(e[titleField], &row.Title)
			kindRow(&row, e, taskTitles)
			out.Rows = append(out.Rows, row)
		}
	}
	// Dependency order so the preview reads top-down; the op log does not care.
	add(KindLabel, "name", doc.Labels)
	add(KindPlace, "name", doc.Places)
	add(KindProject, "name", doc.Projects)
	add(KindSection, "name", doc.Sections)
	add(KindField, "name", doc.Fields)
	add(KindTask, "title", doc.Tasks)
	add(KindNote, "title", doc.Notes)
	add(KindComment, "", doc.Comments) // before attachments, which may name them
	add(KindReminder, "", doc.Reminders)
	add(KindView, "name", doc.Views)
	add(KindRule, "name", doc.Rules)
	add(KindTheme, "", doc.Themes)
	add(KindObjective, "title", doc.Objectives)
	add(KindMemory, "text", doc.Memory)
	add(KindPerson, "name", doc.People)
	add(KindPersonLink, "", doc.PersonLinks)
	add(KindCircle, "", doc.Circles)
	add(KindPersonTie, "", doc.PersonTies)
	add(KindPersonTouch, "", doc.PersonTouches)
	add(KindUserPrefs, "", doc.UserPrefs)
	add(KindReview, "", doc.Review)
	add(KindProjectPrefs, "", doc.ProjectPrefs)
	add(KindAttachment, "name", doc.Attachments)
	add(KindTimeEntry, "", doc.TimeEntries)
	out.ExportedBy = doc.UserID
	if files := countFileAttachments(doc.Attachments); files > 0 && opts.ownFiles == nil {
		out.Notes = append(out.Notes, fmt.Sprintf("%d file %s not imported: the files are in the ZIP export (Settings → Data → Export with files)", files, plural(files, "attachment is", "attachments are")))
	}
	out.Files = opts.ownFiles
	return out, nil
}

// kindRow gives an exported row its title by kind, and prepares the entity
// of a kind that needs it before planning.
func kindRow(row *Row, e map[string]json.RawMessage, taskTitles map[string]string) {
	if row.Kind == KindReminder {
		var task string
		_ = json.Unmarshal(e["task_id"], &task)
		row.Title = "Reminder: " + taskTitles[task]
	}
	if row.Kind == KindUserPrefs {
		row.Title = "Preferences"
		dropUnrestored(e)
	}
	if row.Kind == KindReview {
		row.Title = "Last weekly review"
	}
	if row.Kind == KindComment {
		var task string
		_ = json.Unmarshal(e["task_id"], &task)
		row.Title = "Comment: " + taskTitles[task]
	}
	if row.Kind == KindTimeEntry {
		var task string
		_ = json.Unmarshal(e["task_id"], &task)
		row.Title = "Time entry: " + taskTitles[task]
	}
	if row.Kind == KindTheme {
		var d struct {
			Name string `json:"name"`
		}
		_ = json.Unmarshal(e["doc"], &d)
		row.Title = "Theme: " + d.Name
	}
	if row.Kind == KindProjectPrefs {
		row.Title = "Project preferences"
	}
	// A workspace field (workspace-fields D1) has no project: its empty
	// project_id is the default, never written as an op.
	if row.Kind == KindField && string(e["project_id"]) == `""` {
		delete(e, "project_id")
	}
}

// unfoldFieldValues turns an exported task's `fields` object back into one
// `fields.<id>` key per value, the op field names (custom-fields D3). A value
// whose id is not a valid op field name is left in the object and reported as
// an unknown field by the planner.
func unfoldFieldValues(task map[string]json.RawMessage) {
	raw, ok := task["fields"]
	if !ok {
		return
	}
	var values map[string]json.RawMessage
	if json.Unmarshal(raw, &values) != nil {
		return
	}
	left := map[string]json.RawMessage{}
	for id, v := range values {
		if _, valid := opsync.FieldValueID(opsync.FieldValuePrefix + id); valid {
			task[opsync.FieldValuePrefix+id] = v
		} else {
			left[id] = v
		}
	}
	delete(task, "fields")
	if len(left) > 0 {
		task["fields"], _ = json.Marshal(left)
	}
}

// unfoldAppends turns an exported task's or note's `appends` list (pending
// appends oldest first, notes-overview D13) back into one `appends.<id>` key
// per pending text, the op field names, so devices fold them after the
// import. Empty texts and ids that are not valid op field names are dropped.
func unfoldAppends(e map[string]json.RawMessage) {
	raw, ok := e["appends"]
	if !ok {
		return
	}
	delete(e, "appends")
	var list []opsync.PendingAppend
	if json.Unmarshal(raw, &list) != nil {
		return
	}
	for _, a := range list {
		if _, valid := opsync.AppendID(opsync.AppendPrefix + a.ID); valid && a.Text != "" {
			e[opsync.AppendPrefix+a.ID], _ = json.Marshal(a.Text)
		}
	}
}

// topLevel decodes a JSON object's keys without decoding the values deeply.
func topLevel(data []byte) (map[string]json.RawMessage, bool) {
	data = bytes.TrimSpace(data)
	if len(data) == 0 || data[0] != '{' {
		return nil, false
	}
	var top map[string]json.RawMessage
	if err := json.Unmarshal(data, &top); err != nil {
		return nil, false
	}
	return top, true
}

func plural(n int, one, many string) string {
	if n == 1 {
		return one
	}
	return many
}

// countFileAttachments counts the live attachments that are files (not links).
func countFileAttachments(list []map[string]json.RawMessage) int {
	n := 0
	for _, a := range list {
		if opsync.IsNull(a["url"]) && opsync.IsNull(a["deleted_at"]) {
			n++
		}
	}
	return n
}

// unrestored are the preference fields an import never brings back: the apps a
// person's links may open are chosen by the person who clicks (app-links D1), a
// file must not place a link in the sidebar (your-apps D8; an app adds itself
// again), and a restore never resumes a Focus session from the past
// (sync-focus-sessions D6).
var unrestored = []string{"app_link_schemes", "apps", "focus_run"}

func dropUnrestored(e map[string]json.RawMessage) {
	for _, f := range unrestored {
		delete(e, f)
	}
}
