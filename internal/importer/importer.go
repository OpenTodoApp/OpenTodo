// Package importer turns files (the app's own JSON export, CSV, and JSON exports
// of other task managers) into ordinary operations in the op log (OpenSpec change
// `data-import`). Every format is read by a Profile into normalised Rows; the
// planner resolves projects, labels, parents and duplicates against the user's
// current data; the job writes the result through sync.Apply with device "import".
package importer

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"

	// Zoned date-times are converted with the IANA database; the distroless image
	// ships no zoneinfo, so it is embedded (about 450 KB).
	_ "time/tzdata"

	"github.com/OpenTodoApp/opentodo/internal/origin"
)

// Device is the op device id of every imported field.
const Device = "import"

// Limits keep a small host responsive. The file size limit is configured
// (OPENTODO_IMPORT_MAX_MB) and enforced by the HTTP layer.
const (
	MaxRows         = 50000
	MaxStoredErrors = 1000
	// MaxPreviewRows bounds the per-row list in a preview response. Totals always
	// count every row; rows in error, skipped or updated are listed first.
	MaxPreviewRows = 5000
	// MaxComments bounds the comments one import creates (OpenSpec change
	// todoist-notes-comments, D3). An import's comments do not count against
	// the per-account comment limit, so this cap bounds them; a comment past
	// it goes into its task's description instead.
	MaxComments = 5000
)

// Row kinds.
const (
	KindProject = "project"
	KindTask    = "task"
	KindLabel   = "label"
	// Own-export entities (and json-items sections), OpenSpec change import-completeness.
	KindSection  = "section"
	KindReminder = "reminder"
	KindView     = "view"
	// KindRule is an automation rule (OpenSpec change automation-rules),
	// restored verbatim from an own export with its ids.
	KindRule = "rule"
	// KindUserPrefs is the date and time preferences row (OpenSpec change
	// date-time-preferences): restored from an own export, never undone.
	KindUserPrefs = "user_prefs"
	// KindReview is the "last weekly review" row (OpenSpec change
	// stats-and-review): restored from an own export like user_prefs, never undone.
	KindReview = "review"
	// KindProjectPrefs is a personal per-project preferences row: the activity
	// feed's seen marker and the review stamp (open-loops-method D4); restored
	// from an own export like user_prefs, never undone.
	KindProjectPrefs = "project_prefs"
	// KindTimeEntry is a time entry on a task (OpenSpec change time-tracking).
	KindTimeEntry = "time_entry"
	// KindPlace is a saved place (OpenSpec change task-locations), restored
	// verbatim from an own export like a label.
	KindPlace = "place"
	// KindAttachment is a file or link attachment (OpenSpec change attachments).
	KindAttachment = "attachment"
	// KindField is a custom field definition (OpenSpec change custom-fields),
	// restored verbatim from an own export like a section.
	KindField = "field"
	// KindNote is a standalone note (OpenSpec change notes-overview, D9),
	// restored verbatim from an own export; other importers never create one.
	KindNote = "note"
	// KindTheme is a custom theme (OpenSpec change theme-editor, D1), restored
	// verbatim from an own export with its id, like a rule.
	KindTheme = "theme"
	// KindObjective is a quarterly or weekly objective (OpenSpec change
	// plan-objectives, D7), restored verbatim from an own export with its id.
	KindObjective = "objective"
	// KindMemory is a fact the assistant remembers (OpenSpec change
	// assistant-memory, D1), restored verbatim from an own export with its id.
	KindMemory = "memory"
	// KindPerson and KindPersonLink are the people the user keeps and their links
	// to tasks (OpenSpec change people, D1), restored verbatim from an own export.
	KindPerson     = "person"
	KindPersonLink = "person_link"
	// KindCircle is a circle they are in (people-in-touch D1).
	KindCircle = "circle"
	// KindPersonTie is what one of them is to another (people-orbit D1).
	KindPersonTie = "person_tie"
	// KindPersonTouch is a day the user was in touch with one of them (people-history D1).
	KindPersonTouch = "person_touch"
	// KindComment is a comment on a task (OpenSpec change todoist-notes-comments):
	// only the Todoist CSV profile creates one, from a note row.
	KindComment = "comment"
)

// Due is a floating due date with an optional wall-clock time.
type Due struct {
	Date string `json:"date"`
	Time string `json:"time,omitempty"`
}

// Row is one normalised record read from a file.
type Row struct {
	// Line is the 1-based row number in the source (the CSV line, or the position
	// of the object in its JSON array); 0 when the source has no useful position.
	Line     int
	SourceID string
	Kind     string
	Title    string
	// deviceSkip is the reason a device-content import skips the row
	// (encrypted-reimport D2); empty otherwise.
	deviceSkip string

	Description     string
	ProjectName     string
	ProjectSourceID string
	SectionName     string
	ParentSourceID  string
	// BlockedBySourceIDs name rows of the same file this task waits for
	// (task-dependencies D10); resolved in a final pass once every task has an id.
	BlockedBySourceIDs []string
	Priority           int // 0 means "not given" (imported as 4)
	Due                *Due
	Labels             []string // label names
	Completed          bool
	CompletedAt        int64 // 0 with Completed set means "now"
	CreatedAt          int64
	// Recurrence is a canonical rule (internal/recurrence) or "".
	Recurrence string
	// Reminders of the task, created with it.
	Reminders []Reminder
	Warnings  []string
	// Err marks a row that cannot be imported; the reason is shown per row.
	Err string
	// File is the archive entry the row came from (ZIP uploads), shown with Line.
	File string
	// EstimateMinutes is the task's duration estimate (0 = none).
	EstimateMinutes int
	// Deadline is the day the task must be finished by, "YYYY-MM-DD" or ""
	// (OpenSpec change deadlines).
	Deadline string
	// Start is "someday", a start date "YYYY-MM-DD" or ""; Evening marks This
	// Evening (OpenSpec change someday-and-evening).
	Start   string
	Evening bool
	// Energy is "deep", "medium", "low" or "" (OpenSpec change task-energy):
	// only the CSV column sets it; other apps' importers leave it empty.
	Energy string
	// Links are attachment references the file only gives as URLs; they become
	// link attachments of the task (OpenSpec change attachments, design D12).
	Links []Link
	// TimeEntries are tracked time per day (Super Productivity, OpenSpec change
	// migration-everywhere D4); the planner writes them as time entries of the
	// importing account.
	TimeEntries []TimeEntry
	// Files are attachment files the export carries with their bytes (a
	// Vikunja ZIP); they become file attachments of the task.
	Files []FileAttachment
	// Archived marks a project row archived in the source app.
	Archived bool
	// AssignSelf assigns the task to the importing account (a Linear issue
	// assigned to the importer's own email address).
	AssignSelf bool
	// Fields are typed values beyond the task model (Linear estimates, Asana
	// custom columns, Trello custom fields); the planner writes them as custom
	// field values of the task's project (more-importers D3).
	Fields []FieldValue

	// Comments become comments of the task, authored by the importing account
	// (todoist-notes-comments); only the Todoist CSV profile sets them.
	Comments []Comment

	// Origin is where the task came from (OpenSpec change task-origin): an issue
	// for Linear, the source id for Todoist, Things and TickTick; nil otherwise.
	Origin *origin.Origin

	// Habit makes a task row a habit series with its check-ins (OpenSpec
	// change ticktick-habits-import); only the TickTick habits profile sets it.
	Habit *Habit

	// Entity carries an own-export record verbatim (its id plus every field), so the
	// round trip is exact. Only the opentodo profile sets it.
	Entity map[string]json.RawMessage
}

// importedOrigin is the origin of a task read from a named profile's export
// (task-origin, "Imported origins"): {kind: "import", provider: profile, id: the
// source id without its "<profile>:" prefix}, the id duplicate detection keys on.
// A row numbered only by its line has no source identity and gets none.
func importedOrigin(profile, sourceID string) *origin.Origin {
	id, ok := strings.CutPrefix(sourceID, profile+":")
	if !ok || id == "" || strings.HasPrefix(id, "line:") {
		return nil
	}
	o := origin.Origin{Kind: origin.KindImport, Provider: profile, ID: id}
	if o.Validate() != nil {
		return nil
	}
	return &o
}

func (r *Row) warn(format string, args ...any) {
	r.Warnings = append(r.Warnings, fmt.Sprintf(format, args...))
}

func (r *Row) fail(format string, args ...any) {
	if r.Err == "" {
		r.Err = fmt.Sprintf(format, args...)
	}
}

// Comment is a comment a file gives for its task: the original author's name
// and time ("" and zero when the file does not say) and the text.
type Comment struct {
	Author string
	At     time.Time
	Text   string
}

// Link is a link attachment read from a file.
type Link struct{ Name, URL string }

// FileAttachment is a file an export carries with its bytes.
type FileAttachment struct {
	Name, Mime string
	Data       []byte
}

// TimeEntry is time tracked on one day, as a file gives it: a day
// ("YYYY-MM-DD") and the minutes spent that day, with no clock times.
type TimeEntry struct {
	Day     string
	Minutes int
}

// Custom field value types a profile may produce (more-importers D3).
const (
	FieldNumber   = "number"
	FieldText     = "text"
	FieldChoice   = "choice"
	FieldCheckbox = "checkbox"
	FieldDate     = "date"
)

// FieldValue is one named, typed value read from a file: a float64 for a
// number, a bool for a checkbox, a string otherwise ("YYYY-MM-DD" for a date).
type FieldValue struct {
	Name  string
	Type  string
	Value any
}

// addLink keeps an http(s) URL as a link attachment, or warns that the value
// cannot be kept (a file the export only names, a local path).
func (r *Row) addLink(name, rawURL string) {
	u, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		r.warn("attachment %q dropped (only links can be imported; use the original app's export of files)", firstNonEmpty(name, rawURL))
		return
	}
	if strings.TrimSpace(name) == "" {
		name = u.Host + u.Path
	}
	r.Links = append(r.Links, Link{Name: name, URL: u.String()})
}

func firstNonEmpty(a, b string) string {
	if strings.TrimSpace(a) != "" {
		return a
	}
	return b
}

// Parsed is the result of reading a file with a profile.
type Parsed struct {
	Format     string
	Version    int      // own export version, 0 otherwise
	Recognised []string // CSV columns that are mapped
	Ignored    []string // CSV columns that are not
	Rows       []Row
	// Notes are file-level remarks shown in the preview (for example records
	// of a kind that is not imported).
	Notes []string
	// ViewHints name projects that were boards in the source app; the web app
	// opens them as boards on the importing device (named-importers D8).
	ViewHints []ViewHint
	// Files are the attachment files of an own ZIP export, by attachment id.
	Files map[string][]byte
	// ExportedBy is the account id an own export names as its author
	// (time-tracking D11); "" for older files.
	ExportedBy string
	// Template is set for an own export that declares itself a template
	// (OpenSpec change project-templates, design D7).
	Template *TemplateInfo
	// Roles and Available are a Notion export's column mapping and every
	// column it could use (migration-everywhere D3).
	Roles     map[string]*string
	Available []string
	// Workspaces are an own export's workspaces (OpenSpec change workspaces),
	// mapped onto the importing account's by Service.mapWorkspaces.
	Workspaces []ExportedWorkspace
}

// TemplateInfo is the optional `template` object of a template file.
type TemplateInfo struct {
	Day string `json:"day,omitempty"`
}

// ViewHint asks the importing device to show a project in a view ("board").
type ViewHint struct {
	ProjectSourceID string
	View            string
}

// Profile reads one file format.
type Profile interface {
	// Name is the stable identifier used in options, jobs and the API.
	Name() string
	// Description is a short human explanation shown next to the name.
	Description() string
	// Detect reports whether data looks like this format.
	Detect(data []byte) bool
	// Read parses the whole file into rows. Row-level problems are recorded on the
	// rows; an error means the file as a whole cannot be read.
	Read(r io.Reader, opts Options) (*Parsed, error)
}

// Profiles lists every format in detection order: the own export first, then each
// named app's JSON shape by its structural signature (more-importers D2), then the
// generic JSON shapes, then the named CSV exports and generic CSV.
var Profiles = []Profile{opentodoProfile{}, tududiProfile{}, thingsDBProfile{},
	vikunjaProfile{}, superProductivityProfile{}, googleTasksProfile{}, trelloProfile{}, msTodoProfile{}, appleRemindersProfile{}, anydoProfile{}, icsProfile{}, enexProfile{}, omnifocusBackupProfile{},
	itemsProfile{}, listsProfile{}, genericProfile{},
	todoistProfile{}, tickTickProfile{}, tickTickHabitsProfile{}, loopHabitsProfile{}, linearProfile{}, omnifocusProfile{}, asanaProfile{}, csvProfile{}, notionProfile{}, markdownProfile{}}

// formatAliases are format names that select a profile for a container: a
// Todoist backup is a ZIP of todoist-csv files.
var formatAliases = map[string]string{todoistBackupFormat: todoistFormat}

// formatProfile maps a requested format to the profile that reads its files.
func formatProfile(format string) string {
	if p, ok := formatAliases[format]; ok {
		return p
	}
	return format
}

// ProfileNames returns the identifiers of every supported format.
func ProfileNames() []string {
	out := make([]string, 0, len(Profiles)+len(formatAliases))
	for _, p := range Profiles {
		out = append(out, p.Name())
		for alias, target := range formatAliases {
			if target == p.Name() {
				out = append(out, alias)
			}
		}
	}
	return out
}

// omnifocusSiblings maps each OmniFocus format to itself and the other.
var omnifocusSiblings = map[string][2]Profile{
	omnifocusFormat:       {omnifocusProfile{}, omnifocusBackupProfile{}},
	omnifocusBackupFormat: {omnifocusBackupProfile{}, omnifocusProfile{}},
}

// ErrUnsupportedFormat is returned when no profile accepts a file.
var ErrUnsupportedFormat = errors.New("unsupported format")

// ErrTooManyRows is returned when a file holds more than MaxRows rows.
var ErrTooManyRows = fmt.Errorf("the file has more than %d rows", MaxRows)

// FileError means the file was recognised (or forced) but cannot be read.
type FileError struct{ Msg string }

func (e *FileError) Error() string { return e.Msg }

// OptionError means an import option is invalid; the message names it.
type OptionError struct{ Msg string }

func (e *OptionError) Error() string { return e.Msg }

// Detect picks the profile for data: the forced one when override is set,
// otherwise the first profile whose signature matches.
func Detect(data []byte, override string) (Profile, error) {
	if override != "" {
		override = formatProfile(override)
		// OmniFocus's two files are siblings (omnifocus-backup-import D7): the
		// one chosen reads the other when the file is the other.
		if sib, ok := omnifocusSiblings[override]; ok && !sib[0].Detect(data) && sib[1].Detect(data) {
			return sib[1], nil
		}
		for _, p := range Profiles {
			if p.Name() == override {
				return p, nil
			}
		}
		return nil, &OptionError{fmt.Sprintf("format: unknown format %q (supported: %s)", override, strings.Join(ProfileNames(), ", "))}
	}
	data = trimBOM(data)
	for _, p := range Profiles {
		if p.Detect(data) {
			return p, nil
		}
	}
	return nil, fmt.Errorf("%w: supported formats are %s", ErrUnsupportedFormat, strings.Join(ProfileNames(), ", "))
}

// Parse detects and reads a file; a ZIP is read as a container of files.
func Parse(data []byte, opts Options) (*Parsed, error) {
	if opts.exportedAt.IsZero() {
		opts.exportedAt = time.Now()
	}
	if isZip(data) {
		// An Excel workbook is a ZIP read as one file (ticktick-habits-import D1).
		if isXLSX(data) {
			if opts.Format != "" && formatProfile(opts.Format) != tickTickHabitsFormat {
				return nil, &FileError{fmt.Sprintf("format %s does not match the file (an Excel workbook, read as %s)", opts.Format, tickTickHabitsFormat)}
			}
			return parseOne(tickTickHabitsProfile{}, data, opts)
		}
		return parseArchive(data, opts)
	}
	if err := checkShape(data); err != nil {
		return nil, err
	}
	// One Markdown file is a note (notes-import D2): told by its name, as any text is Markdown.
	if opts.Format == "" && isMarkdownName(opts.fileName) {
		return parseOne(markdownProfile{}, data, opts)
	}
	p, err := Detect(data, opts.Format)
	if err != nil {
		return nil, err
	}
	return parseOne(p, data, opts)
}

// parseOne reads one file with a known profile.
func parseOne(p Profile, data []byte, opts Options) (*Parsed, error) {
	if err := checkShape(data); err != nil {
		return nil, err
	}
	parsed, err := p.Read(bytes.NewReader(trimBOM(data)), opts)
	if err != nil {
		return nil, err
	}
	parsed.Format = p.Name()
	if len(parsed.Rows) > MaxRows {
		return nil, ErrTooManyRows
	}
	// A parked row with a date keeps the date (someday-and-evening D9).
	for i := range parsed.Rows {
		if r := &parsed.Rows[i]; r.Start == "someday" && r.Due != nil {
			r.Start = ""
			r.warn("Someday dropped (the task has a due date)")
		}
	}
	return parsed, nil
}

func trimBOM(b []byte) []byte { return bytes.TrimPrefix(b, []byte("\xef\xbb\xbf")) }

// Options are the user's choices for one preview or job.
type Options struct {
	// Format forces a profile instead of detection.
	Format string `json:"format,omitempty"`
	// TargetProject receives tasks without a project; empty means Inbox.
	TargetProject string `json:"targetProject,omitempty"`
	// TimeZone converts zoned date-times into floating ones (IANA name, default UTC).
	TimeZone string `json:"timeZone,omitempty"`
	// Sections is "section" (default: a section of the task's project), "label"
	// (a section becomes a label) or "ignore".
	Sections string `json:"sections,omitempty"`
	// Duplicates is "skip" (default) or "import" for possible duplicates.
	Duplicates string `json:"duplicates,omitempty"`
	// Errors is "skip_rows" (default) or "abort".
	Errors string `json:"errors,omitempty"`
	// Existing applies to own-export rows whose id exists: "skip" (default) or "overwrite".
	Existing string `json:"existing,omitempty"`
	// Workspace is the id of the account's workspace that receives every
	// created project, label, view and project-less task (OpenSpec change
	// import-workspace). Empty: the default workspace, or an own export's own
	// mapping.
	Workspace string `json:"workspace,omitempty"`
	// Columns maps a Notion database's roles (status, due, labels, priority,
	// project, notes) to a column name, or to null for "not imported"; a role
	// left out keeps the preview's guess (migration-everywhere D3).
	Columns map[string]*string `json:"columns,omitempty"`
	// Content is "device" when the file comes without its content values, which
	// the importing device writes itself once the job is done (OpenSpec change
	// encrypted-reimport, design D2); empty: the server imports the content.
	Content string `json:"content,omitempty"`
	// ClientToken is a random id the importing device chose and stored with the
	// job, so it finds its own job again after a reload (encrypted-reimport D5).
	ClientToken string `json:"clientToken,omitempty"`

	loc *time.Location
	// Set by the Service for one preview or job, never by the client:
	maxBytes      int64     // upload limit, which bounds unpacked archives
	tempDir       string    // where an uploaded database is copied to be read
	exportedAt    time.Time // reference date for dates written without a year
	importerEmail string    // the importing account's email (Linear assignees)
	importerName  string    // the importing account's display name (Trello members)
	entryName     string    // archive entry being read
	fileName      string    // the uploaded file's name (an Asana CSV names its project)
	thingsWAL     []byte    // a Things database's WAL from the same archive
	// vikunjaFiles are a Vikunja export's files/<file id> entries; nil when only
	// data.json was uploaded.
	vikunjaFiles map[string][]byte
	// ownFiles are the attachment files of an own ZIP export, by attachment id.
	ownFiles map[string][]byte
}

var clientToken = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

// DefaultMaxBytes is the upload limit when the Service was not told another.
const DefaultMaxBytes = 20 << 20

func (o Options) maxBytesOrDefault() int64 {
	if o.maxBytes > 0 {
		return o.maxBytes
	}
	return DefaultMaxBytes
}

// Normalize fills defaults and validates every option except TargetProject, which
// needs the user's data (see Service).
func (o *Options) Normalize() error {
	o.Format = strings.TrimSpace(o.Format)
	if o.Format == "auto" {
		o.Format = ""
	}
	if o.Format != "" {
		if _, err := Detect(nil, formatProfile(o.Format)); err != nil {
			return err
		}
	}
	o.TimeZone = strings.TrimSpace(o.TimeZone)
	if o.TimeZone == "" {
		o.TimeZone = "UTC"
	}
	loc, err := time.LoadLocation(o.TimeZone)
	if err != nil || o.TimeZone == "Local" {
		return &OptionError{fmt.Sprintf("timeZone: unknown time zone %q", o.TimeZone)}
	}
	o.loc = loc
	if err := oneOf(&o.Sections, "sections", "section", "label", "ignore"); err != nil {
		return err
	}
	if err := oneOf(&o.Duplicates, "duplicates", "skip", "import"); err != nil {
		return err
	}
	if err := oneOf(&o.Errors, "errors", "skip_rows", "abort"); err != nil {
		return err
	}
	if err := oneOf(&o.Existing, "existing", "skip", "overwrite"); err != nil {
		return err
	}
	switch o.Content = strings.TrimSpace(o.Content); o.Content {
	case "", ContentServer:
		o.Content = ""
	case ContentDevice:
	default:
		return &OptionError{fmt.Sprintf("content: must be %q or %q", ContentServer, ContentDevice)}
	}
	if o.ClientToken != "" && !clientToken.MatchString(o.ClientToken) {
		return &OptionError{"clientToken: 1 to 64 letters, digits, - or _"}
	}
	o.TargetProject = strings.TrimSpace(o.TargetProject)
	o.Workspace = strings.TrimSpace(o.Workspace)
	for role := range o.Columns {
		if !slices.Contains(NotionRoles, role) {
			return &OptionError{fmt.Sprintf("columns: unknown role %q (roles: %s)", role, strings.Join(NotionRoles, ", "))}
		}
	}
	return nil
}

// SetFileName records the uploaded file's name; a profile whose file is one
// project (an Asana CSV) names the project after it.
func (o *Options) SetFileName(name string) {
	o.fileName = strings.TrimSpace(name)
}

// Location returns the normalised time zone (UTC before Normalize).
func (o Options) Location() *time.Location {
	if o.loc == nil {
		return time.UTC
	}
	return o.loc
}

func oneOf(v *string, name string, allowed ...string) error {
	*v = strings.TrimSpace(*v)
	if *v == "" {
		*v = allowed[0]
		return nil
	}
	if slices.Contains(allowed, *v) {
		return nil
	}
	return &OptionError{fmt.Sprintf("%s: must be one of %s", name, strings.Join(allowed, ", "))}
}
