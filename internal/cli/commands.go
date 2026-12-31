package cli

// The command model (OpenSpec change `agent-ready-cli`, design D3): one table
// describes every command and subcommand with its arguments, flags, whether it
// writes or destroys, dry-run and idempotency-key support and its JSON output.
// Human help (`ot help <command>`) and machine discovery (`ot schema`) are both
// printed from it, and TestSchemaCoversEveryCommandAndFlag fails when a
// command's real flag set and this table disagree.

// argSpec is one positional argument.
type argSpec struct {
	Name       string `json:"name"`
	Required   bool   `json:"required"`
	Repeatable bool   `json:"repeatable"`
}

// flagSpec is one flag. Type is string, bool, int or string_list (repeatable).
type flagSpec struct {
	Name        string   `json:"name"`
	Short       string   `json:"short,omitempty"`
	Type        string   `json:"type"`
	Enum        []string `json:"enum,omitempty"`
	Default     any      `json:"default,omitempty"`
	Description string   `json:"description"`
}

// cmdSpec is one command as `ot schema` lists it. Name is the full command
// ("add", "project add"); the dispatcher runs the first word.
type cmdSpec struct {
	Name           string         `json:"name"`
	Aliases        []string       `json:"aliases,omitempty"`
	Summary        string         `json:"summary"`
	Args           []argSpec      `json:"args"`
	Flags          []flagSpec     `json:"flags"`
	Writes         bool           `json:"writes"`
	Destructive    bool           `json:"destructive"`
	DryRun         bool           `json:"dry_run"`
	IdempotencyKey bool           `json:"idempotency_key"`
	Output         map[string]any `json:"output_schema"`
}

// OutputVersion is the version of the documented --json shapes. Within a
// version fields are only added (design D1).
const OutputVersion = 1

func ref(name string) map[string]any { return map[string]any{"$ref": "#/schemas/" + name} }

func arrayOf(name string) map[string]any {
	return map[string]any{"type": "array", "items": ref(name)}
}

func oneOrMany(name string) map[string]any {
	return map[string]any{"oneOf": []any{ref(name), arrayOf(name)}}
}

var (
	globalFlagSpecs = []flagSpec{
		{Name: "profile", Type: "string", Description: "profile from the config file"},
		{Name: "server", Type: "string", Description: "server URL, overriding the profile and OPENTODO_URL"},
		{Name: "json", Type: "bool", Description: "print only JSON on stdout (documented schemas, output_version 1)"},
		{Name: "dry-run", Type: "bool", Description: "write commands: resolve and validate, print the requests that would be sent, send no write"},
		{Name: "read-only", Type: "bool", Description: "refuse every write command before any request (also OPENTODO_READ_ONLY=1)"},
		{Name: "workspace", Type: "string", Description: "workspace name or id the command acts on (also OPENTODO_WORKSPACE and the profile's workspace; default: the account's default workspace)"},
	}
	yesFlag    = flagSpec{Name: "yes", Short: "y", Type: "bool", Description: "confirm a destructive command (required off a terminal and with --json)"}
	idemFlag   = flagSpec{Name: "idempotency-key", Type: "string", Description: "1-128 characters of [A-Za-z0-9._:-]; running again with the same key returns the same entity instead of creating another"}
	limitFlag  = flagSpec{Name: "limit", Type: "int", Description: "print at most n tasks"}
	taskFields = []flagSpec{
		{Name: "project", Type: "string", Description: "project name or id (edit: none moves to the Inbox)"},
		{Name: "section", Type: "string", Description: "section of the task's project: name or id (edit: none takes it out of its section)"},
		{Name: "parent", Type: "string", Description: "the parent task, an open task: id or unique id prefix; without --project the task takes the parent's project (edit: none moves to the top level)"},
		{Name: "due", Type: "string", Description: "YYYY-MM-DD, today, tomorrow or a weekday (edit: none clears)"},
		{Name: "time", Type: "string", Description: "due time HH:MM"},
		{Name: "priority", Type: "int", Enum: []string{"1", "2", "3", "4"}, Description: "1 (highest) to 4 (lowest)"},
		{Name: "label", Type: "string_list", Description: "label name or id, repeatable (created when missing; edit replaces the list)"},
		{Name: "note", Type: "string", Description: "description"},
		{Name: "repeat", Type: "string", Description: "recurrence rule in any spelling of the grammar, sent canonical (edit: none clears)"},
		{Name: "origin-url", Type: "string", Description: "http(s) URL the task comes from, sent as its origin; GitHub, GitLab, Jira and Linear issue links give the provider and issue id, derived locally (edit: none clears)"},
		{Name: "deadline", Type: "string", Description: "the day it must be finished by: YYYY-MM-DD, today, tomorrow or a weekday (edit: none clears)"},
		{Name: "start", Type: "string", Description: "someday parks the task; a date (YYYY-MM-DD, today, tomorrow or a weekday) defers it; the due date is kept (edit: none clears)"},
		{Name: "evening", Type: "bool", Description: "put the task in This Evening (edit: --evening=false takes it out)"},
		{Name: "span", Type: "bool", Description: "draw the task across the days from its start to its due date, both included; a span needs --start and --due (a start before the due date)"},
		{Name: "no-span", Type: "bool", Description: "draw the task on its due date only; the start date stays"},
		{Name: "part", Type: "string", Enum: []string{"morning", "afternoon", "evening", "none"}, Description: "the part of the day; sets This Evening too (evening) or clears it"},
		{Name: "energy", Type: "string", Enum: []string{"deep", "medium", "low", "minimal", "none"}, Description: "the energy the task asks for (edit: none clears)"},
		{Name: "sector", Type: "string", Description: "the time sector: this-week, next-week, this-month, next-month, this-quarter, next-quarter (weeks from Monday) or a period such as 2026-W45, 2026-11 or 2026-Q4; written as sent, the due date is kept (edit: none clears)"},
		{Name: "blocked-by", Type: "string_list", Description: "a task this one waits for: id or unique id prefix, repeatable (edit replaces the list; none clears)"},
		{Name: "location", Type: "string", Description: "a saved location's name or id, or lat,lon (edit: none clears)"},
		{Name: "no-default-reminder", Type: "bool", Description: "add no default reminder when the task gets a due date (--remind also leaves it out)"},
	}
	// addOnlyFields are the quick-add flags of `ot add` (quick-add-recurrence D6).
	addOnlyFields = []flagSpec{
		{Name: "remind", Type: "string_list", Description: "reminder without the reminder word: \"30 min before\", \"at due time\", \"at 9\", \"tomorrow at 9\" (repeatable)"},
		{Name: "natural", Type: "bool", Description: "parse the title like the app's quick add: dates, #project, @label, &name, p1, +30m, every …, remind me …"},
		{Name: "lang", Type: "string", Description: "languages for --natural and --remind, e.g. de,en (default: the locale; English always)"},
		{Name: "done", Type: "bool", Description: "log a win: create the task already completed now (refuses --repeat and --remind)"},
		{Name: "new", Type: "bool", Description: "in a reusable list, create a new task even when an item with the same title is there"},
	}
	refsArg = []argSpec{{Name: "ref", Required: true, Repeatable: true}}

	noteSources      = []string{"all", "note", "task", "project"}
	noteLimitFlag    = flagSpec{Name: "limit", Type: "int", Description: "print at most n notes"}
	noteBodyFlag     = flagSpec{Name: "body", Type: "string", Description: "the text (Markdown)"}
	noteBodyFileFlag = flagSpec{Name: "body-file", Type: "string", Description: "read the text from a file, - for standard input"}
)

// sortFlag is the list commands' --sort (urgency-sort).
var sortFlag = flagSpec{Name: "sort", Type: "string", Enum: []string{"default", "urgency"}, Default: "default", Description: "order: default, or urgency for the most urgent first by the urgency score (a URG column; urgency in --json; replaces the Today limit's waiting heading)"}

var cmdSpecs = []cmdSpec{
	{Name: "login", Summary: "sign in with email and password and store an API token", Args: []argSpec{{Name: "server-url"}},
		Flags: []flagSpec{{Name: "email", Type: "string", Description: "account email (prompted when omitted)"}}, Writes: true, DryRun: true, Output: ref("auth_result")},
	{Name: "auth set-token", Summary: "store a token created elsewhere in the profile", Args: []argSpec{{Name: "token", Required: true}}, Writes: true, DryRun: true, Output: ref("auth_result")},
	{Name: "auth status", Summary: "show the server, account, token name and scope", Output: ref("auth_status")},
	{Name: "auth logout", Summary: "revoke the stored token on the server and remove it locally", Flags: []flagSpec{yesFlag}, Writes: true, Destructive: true, DryRun: true, Output: ref("auth_result")},
	{Name: "list", Summary: "list tasks (default: all open tasks)", Flags: []flagSpec{
		{Name: "inbox", Type: "bool", Description: "tasks without a project"},
		{Name: "today", Type: "bool", Description: "due today or earlier, overdue first"},
		{Name: "upcoming", Type: "bool", Description: "due after today"},
		{Name: "completed", Type: "bool", Description: "completed tasks, most recent first"},
		{Name: "all", Type: "bool", Description: "open and completed tasks"},
		{Name: "project", Type: "string", Description: "tasks of one project (name or id)"},
		{Name: "parent", Type: "string", Description: "only the direct subtasks of this task: id or unique id prefix (combines with the other flags)"},
		{Name: "someday", Type: "bool", Description: "open tasks parked in Someday (combines with --project)"},
		{Name: "anytime", Type: "bool", Description: "open tasks with no due date, deadline or start (combines with --project)"},
		{Name: "blocked", Type: "bool", Description: "open tasks waiting for an open task (combines with --project)"},
		{Name: "available", Type: "bool", Description: "open tasks that can be done now: not blocked, not waiting for an earlier step, neither in Someday nor starting later (combines with --project)"},
		{Name: "completed-after", Type: "string", Description: "only tasks completed at or after: YYYY-MM-DD (local), an RFC 3339 time or Unix ms"},
		{Name: "completed-before", Type: "string", Description: "only tasks completed before: YYYY-MM-DD (local), an RFC 3339 time or Unix ms"},
		{Name: "sector", Type: "string", Description: "only tasks with this time sector: this-week, next-week, this-month, next-month, this-quarter, next-quarter, a period such as 2026-W45, or carried for periods that have ended"},
		sortFlag, limitFlag,
	}, Output: arrayOf("task")},
	{Name: "today", Summary: "alias for `ot list --today`; with a Today limit, the tasks waiting for a slot follow under their own heading", Flags: []flagSpec{
		{Name: "all", Type: "bool", Description: "with a Today limit: every task in one list, without the waiting heading"}, sortFlag, limitFlag,
	}, Output: arrayOf("task")},
	{Name: "inbox", Summary: "alias for `ot list --inbox`", Flags: []flagSpec{sortFlag, limitFlag}, Output: arrayOf("task")},
	{Name: "upcoming", Summary: "alias for `ot list --upcoming`", Flags: []flagSpec{sortFlag, limitFlag}, Output: arrayOf("task")},
	{Name: "add", Summary: "create a task and print its id", Args: []argSpec{{Name: "title", Required: true, Repeatable: true}},
		Flags: append(append(append([]flagSpec{}, taskFields...), addOnlyFields...), idemFlag), Writes: true, DryRun: true, IdempotencyKey: true, Output: ref("task")},
	{Name: "edit", Summary: "change a task (values equal to the current ones send nothing)", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: append([]flagSpec{{Name: "title", Type: "string", Description: "new title"}}, append(append([]flagSpec{}, taskFields...),
			flagSpec{Name: "rotate", Type: "string", Description: "people who take turns on a recurring task in a shared project, in order: member names or emails, comma-separated; completing the task assigns the next of them"},
			flagSpec{Name: "no-rotate", Type: "bool", Description: "stop taking turns (the assignee stays)"},
			flagSpec{Name: "subtasks", Type: "bool", Description: "when the edit changes the project, move the task's subtasks at every depth too (one request each)"})...), Writes: true, DryRun: true, Output: ref("task")},
	{Name: "done", Summary: "complete one or more tasks", Args: refsArg, Flags: []flagSpec{
		{Name: "subtasks", Type: "bool", Description: "also complete each task's open subtasks at every depth, before the task (one request each)"},
		{Name: "completed-at", Type: "string", Description: "when it was done: YYYY-MM-DD (local) or an RFC 3339 time, never in the future; on a completed task it corrects the time (status changed); refused for an open repeating task and for an agent token"},
	}, Writes: true, DryRun: true, Output: oneOrMany("task_result")},
	{Name: "reopen", Summary: "reopen one or more completed tasks", Args: refsArg, Writes: true, DryRun: true, Output: oneOrMany("task_result")},
	{Name: "rm", Summary: "delete one or more tasks (soft delete)", Args: refsArg, Flags: []flagSpec{yesFlag,
		{Name: "subtasks", Type: "bool", Description: "also delete each task's subtasks at every depth, before the task (one request each)"}}, Writes: true, Destructive: true, DryRun: true, Output: oneOrMany("task_result")},
	{Name: "project list", Aliases: []string{"project ls"}, Summary: "list projects", Flags: []flagSpec{{Name: "all", Type: "bool", Description: "include archived projects"}}, Output: arrayOf("project")},
	{Name: "project add", Aliases: []string{"project create"}, Summary: "create a project and print its id", Args: []argSpec{{Name: "name", Required: true, Repeatable: true}},
		Flags: []flagSpec{{Name: "color", Type: "string", Description: "colour as #rrggbb (default: derived from the name)"}, projectParentFlag(false), idemFlag}, Writes: true, DryRun: true, IdempotencyKey: true, Output: ref("project")},
	{Name: "project move", Summary: "move a project to the workspace named by --workspace (only its owner)", Args: []argSpec{{Name: "ref", Required: true}}, Writes: true, DryRun: true, Output: ref("project")},
	{Name: "project rename", Summary: "rename a project", Args: []argSpec{{Name: "ref", Required: true}, {Name: "new-name", Required: true, Repeatable: true}}, Writes: true, DryRun: true, Output: ref("project")},
	{Name: "project edit", Summary: "change a project's parent, its reusable-list mode or whether Anytime shows it", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: []flagSpec{
			projectParentFlag(true),
			{Name: "reusable", Type: "bool", Description: "make it a reusable list: adding an item already there reopens it"},
			{Name: "no-reusable", Type: "bool", Description: "make it an ordinary project again"},
			{Name: "aisles", Type: "bool", Description: "sort new items of the reusable list into aisle sections"},
			{Name: "no-aisles", Type: "bool", Description: "stop sorting new items into aisle sections"},
			{Name: "anytime", Type: "bool", Description: "show its tasks in Anytime again"},
			{Name: "no-anytime", Type: "bool", Description: "keep its tasks, and its sub-projects', out of Anytime"},
		}, Writes: true, DryRun: true, Output: ref("project")},
	{Name: "project archive", Summary: "archive a project, or restore it with --undo", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: []flagSpec{{Name: "undo", Type: "bool", Description: "restore an archived project"}}, Writes: true, DryRun: true, Output: ref("project")},
	{Name: "project rm", Aliases: []string{"project delete"}, Summary: "delete a project (soft delete)", Args: []argSpec{{Name: "ref", Required: true}}, Flags: []flagSpec{yesFlag}, Writes: true, Destructive: true, DryRun: true, Output: ref("project")},
	{Name: "section list", Aliases: []string{"section ls"}, Summary: "list the sections of a project, in order", Flags: []flagSpec{{Name: "project", Type: "string", Description: "project name or id (required)"}}, Output: arrayOf("section")},
	{Name: "section add", Aliases: []string{"section create"}, Summary: "add a section at the end of a project and print its id", Args: []argSpec{{Name: "name", Required: true, Repeatable: true}},
		Flags: []flagSpec{{Name: "project", Type: "string", Description: "project name or id (required)"}, idemFlag}, Writes: true, DryRun: true, Output: ref("section")},
	{Name: "label list", Aliases: []string{"label ls"}, Summary: "list labels", Output: arrayOf("label")},
	{Name: "label add", Aliases: []string{"label create"}, Summary: "create a label and print its id", Args: []argSpec{{Name: "name", Required: true, Repeatable: true}},
		Flags: []flagSpec{{Name: "color", Type: "string", Description: "colour as #rrggbb"}}, Writes: true, DryRun: true, Output: ref("label")},
	{Name: "label rename", Summary: "rename a label", Args: []argSpec{{Name: "ref", Required: true}, {Name: "new-name", Required: true, Repeatable: true}}, Writes: true, DryRun: true, Output: ref("label")},
	{Name: "label rm", Aliases: []string{"label delete"}, Summary: "delete a label (soft delete)", Args: []argSpec{{Name: "ref", Required: true}}, Flags: []flagSpec{yesFlag}, Writes: true, Destructive: true, DryRun: true, Output: ref("label")},
	{Name: "notes list", Aliases: []string{"notes ls"}, Summary: "list notes newest first: standalone notes, task notes and project notes (also bare `ot notes`)", Flags: []flagSpec{
		{Name: "source", Type: "string", Enum: noteSources, Default: "all", Description: "which notes: note (standalone), task, project or all"},
		{Name: "standalone", Type: "bool", Description: "only standalone notes (same as --source note)"},
		{Name: "pinned", Type: "bool", Description: "only the notes you pinned"},
		{Name: "project", Type: "string", Description: "notes of one project (name or id): its notes, its tasks' notes and its own note"},
		{Name: "label", Type: "string", Description: "notes carrying this label (name or id)"},
		{Name: "search", Type: "string", Description: "only notes whose title or text contain every word, ranked title matches first (searched on this machine)"},
		noteLimitFlag,
	}, Output: arrayOf("note")},
	{Name: "notes search", Summary: "search notes on this machine: every word in the title or text, title matches first, with a snippet", Args: []argSpec{{Name: "text", Required: true, Repeatable: true}}, Flags: []flagSpec{
		{Name: "source", Type: "string", Enum: noteSources, Default: "all", Description: "which notes: note (standalone), task, project or all"},
		{Name: "standalone", Type: "bool", Description: "only standalone notes (same as --source note)"},
		{Name: "pinned", Type: "bool", Description: "only the notes you pinned"},
		{Name: "project", Type: "string", Description: "notes of one project (name or id)"},
		{Name: "label", Type: "string", Description: "notes carrying this label (name or id)"},
		noteLimitFlag,
	}, Output: arrayOf("note")},
	{Name: "notes show", Summary: "print a note as Markdown: its text, then text appended that no device has merged yet", Args: []argSpec{{Name: "ref", Required: true}}, Output: ref("note_text")},
	{Name: "notes links", Summary: "list what a note links to and the notes that link to it (a task or project too), computed on this machine; read-only", Args: []argSpec{{Name: "ref", Required: true}}, Output: ref("note_links")},
	{Name: "notes add", Aliases: []string{"notes create"}, Summary: "create a standalone note and print its id", Args: []argSpec{{Name: "title", Required: true, Repeatable: true}},
		Flags: []flagSpec{
			{Name: "project", Type: "string", Description: "project name or id (default: a personal note)"},
			{Name: "label", Type: "string_list", Description: "label name or id, repeatable"},
			noteBodyFlag, noteBodyFileFlag, idemFlag,
		}, Writes: true, DryRun: true, IdempotencyKey: true, Output: ref("note_text")},
	{Name: "notes edit", Summary: "change a standalone note; a new body replaces the text only when nobody changed it since it was read (body_changed)", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: []flagSpec{
			{Name: "title", Type: "string", Description: "new title"},
			{Name: "project", Type: "string", Description: "project name or id; none makes it a personal note"},
			{Name: "label", Type: "string_list", Description: "label name or id, repeatable; replaces the list (none clears)"},
			noteBodyFlag, noteBodyFileFlag,
		}, Writes: true, DryRun: true, Output: ref("note_text")},
	{Name: "notes append", Summary: "add Markdown at the end of a standalone note without replacing anything", Args: []argSpec{{Name: "ref", Required: true}, {Name: "text", Repeatable: true}},
		Flags:  []flagSpec{{Name: "body-file", Type: "string", Description: "read the text from a file, - for standard input"}},
		Writes: true, DryRun: true, Output: ref("note_append")},
	{Name: "notes rm", Aliases: []string{"notes delete"}, Summary: "move one or more standalone notes to the Trash", Args: refsArg, Flags: []flagSpec{yesFlag}, Writes: true, Destructive: true, DryRun: true, Output: oneOrMany("note_result")},
	{Name: "notes pin", Summary: "pin one or more standalone notes: yours only, they come first in the app", Args: refsArg, Writes: true, DryRun: true, Output: oneOrMany("note_result")},
	{Name: "notes unpin", Summary: "unpin one or more standalone notes", Args: refsArg, Writes: true, DryRun: true, Output: oneOrMany("note_result")},
	{Name: "notes to-task", Summary: "turn a standalone note into a task (the note goes to the Trash) and print the task id", Args: []argSpec{{Name: "ref", Required: true}}, Writes: true, DryRun: true, Output: ref("task")},
	{Name: "task show", Summary: "print a task's details, its parent and subtasks, and its reminders, location reminders included (When I arrive at Post office (150 m)); read-only", Args: []argSpec{{Name: "ref", Required: true}},
		Output: ref("task_detail")},
	{Name: "task note", Summary: "print a task's note as Markdown, or replace (--set, --file, --clear) or append to it (--append); one option per call", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: []flagSpec{
			{Name: "set", Type: "string", Description: "replace the note with this text (only when nobody changed it since it was read: body_changed)"},
			{Name: "file", Type: "string", Description: "replace the note with a file's text, - for standard input"},
			{Name: "append", Type: "string", Description: "add this text at the end of the note without replacing anything"},
			{Name: "clear", Type: "bool", Description: "replace the note with empty text"},
		}, Writes: true, DryRun: true, Output: map[string]any{"oneOf": []any{ref("note_text"), ref("note_append")}}},
	{Name: "task occurrences", Summary: "list a recurring task's current and projected occurrence dates in a range (date, time, state); read-only", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: []flagSpec{
			{Name: "from", Type: "string", Description: "first day: YYYY-MM-DD, today, yesterday or a weekday (default today)"},
			{Name: "to", Type: "string", Description: "last day (default 30 days after --from; at most 366 days)"},
		}, Output: ref("occurrences")},
	{Name: "task occurrence", Summary: "act on one occurrence of a recurring task: complete it, skip it, or edit or move it alone (complete|skip|edit); prints its record", Args: []argSpec{{Name: "ref", Required: true}, {Name: "date", Required: true}, {Name: "action", Required: true}},
		Flags: []flagSpec{
			{Name: "due", Type: "string", Description: "edit: move the occurrence to this day (YYYY-MM-DD, today, tomorrow or a weekday)"},
			{Name: "time", Type: "string", Description: "edit: the occurrence's time HH:MM (none: no time)"},
			{Name: "title", Type: "string", Description: "edit: the occurrence's title"},
		}, Writes: true, DryRun: true, Output: ref("task")},
	{Name: "task split", Summary: "change a recurring task from one of its later occurrences on (This and following): the series ends the day before and a new series continues it; prints the new series", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: []flagSpec{
			{Name: "from", Type: "string", Description: "the first occurrence to change: YYYY-MM-DD, today, tomorrow or a weekday"},
			{Name: "time", Type: "string", Description: "the new time HH:MM from that day on (none: no time)"},
			{Name: "rule", Type: "string", Description: "the new recurrence rule from that day on"},
			{Name: "title", Type: "string", Description: "the new title from that day on"},
		}, Writes: true, DryRun: true, Output: ref("task")},
	{Name: "token list", Aliases: []string{"token ls"}, Summary: "list API tokens with their scopes", Output: arrayOf("token")},
	{Name: "token create", Aliases: []string{"token add"}, Summary: "create an API token and print its secret once", Args: []argSpec{{Name: "name", Required: true, Repeatable: true}},
		Flags: []flagSpec{{Name: "scope", Type: "string", Enum: tokenScopes, Default: "full", Description: "token scope: full, read or agent"},
			{Name: "limit-to", Type: "string_list", Description: "limit the token to this workspace (name or id), repeatable"}}, Writes: true, DryRun: true, Output: ref("token_created")},
	{Name: "token revoke", Aliases: []string{"token rm", "token delete"}, Summary: "revoke an API token", Args: []argSpec{{Name: "id-or-name", Required: true}}, Flags: []flagSpec{yesFlag}, Writes: true, Destructive: true, DryRun: true, Output: ref("token")},
	{Name: "mcp", Summary: "bridge stdio MCP clients to the configured server",
		Flags: []flagSpec{
			{Name: "allow-full-token", Type: "bool", Description: "allow a full-access token instead of requiring a read or agent token"},
			{Name: "decrypt", Type: "bool", Description: "end-to-end encrypted accounts: decrypt results and encrypt written text on this machine with the key stored by `ot encryption unlock`; the AI provider then receives the plaintext"},
		},
		Output: map[string]any{"type": "object", "description": "newline-delimited MCP JSON-RPC responses; notifications produce no output"}},
	{Name: "encryption unlock", Summary: "unwrap the account key with the passphrase (or --recovery key) on this machine and store it owner-only for the profile",
		Flags: []flagSpec{
			{Name: "recovery", Type: "bool", Description: "use the recovery key instead of the passphrase"},
			{Name: "passphrase-file", Type: "string", Description: "read the passphrase or recovery key from this file instead of the terminal"},
		}, Output: ref("encryption_state")},
	{Name: "encryption lock", Summary: "delete the account key stored for the profile", Output: ref("encryption_state")},
	{Name: "encryption status", Summary: "report locked, unlocked, stale or not_encrypted (never key material)", Output: ref("encryption_state")},
	{Name: "vault init", Summary: "make a folder a Markdown vault of the account (a sync device with its state in <dir>/.opentodo/) and write every project file",
		Args: []argSpec{{Name: "dir", Required: true}},
		Flags: []flagSpec{
			{Name: "adopt", Type: "bool", Description: "accept a folder that already holds .md files; they become projects on the first sync"},
			{Name: "whole", Type: "bool", Description: "sync a whole Obsidian vault: its folders become projects, task lines stay in their notes and only task lines change; with --format silverbullet, the lines tagged #ot on any page of a SilverBullet space"},
			{Name: "tag", Type: "string", Description: "in a SilverBullet space (--whole --format silverbullet), the tag that makes a line a task (default ot)"},
			{Name: "format", Type: "string", Enum: []string{"obsidian", "silverbullet"}, Default: "obsidian", Description: "how the files are written: obsidian or silverbullet"},
		},
		Writes: true, DryRun: true, Output: ref("vault_report")},
	{Name: "vault sync", Summary: "two-way sync of a vault folder (default .): pull, merge, push the file edits, write the files; --read-only pushes nothing",
		Args: []argSpec{{Name: "dir"}},
		Flags: []flagSpec{
			{Name: "take-over", Type: "bool", Description: takeOverHelp},
			{Name: "allow-trash", Type: "bool", Description: "in a whole vault, trash or take out more than 20 tasks' lines in one sync"},
		},
		Writes: true, DryRun: true, Output: ref("vault_report")},
	{Name: "vault status", Summary: "list the vault files changed since the last sync and the conflict files, without the server",
		Args: []argSpec{{Name: "dir"}}, Output: ref("vault_status")},
	{Name: "vault watch", Summary: "keep a vault in sync until interrupted: the server's live channel and a two-second file poll",
		Args: []argSpec{{Name: "dir"}},
		Flags: []flagSpec{
			{Name: "take-over", Type: "bool", Description: takeOverHelp},
			{Name: "quiet", Type: "string", Description: "a duration such as 10s: read a changed file only once it has not been saved for this long (default 1s, 10s in a SilverBullet vault)"},
		},
		Writes: true, Output: ref("vault_report")},
	{Name: "vault tasknotes", Summary: "link a folder of Obsidian TaskNotes task notes to the vault in --vault (default .): each task note becomes one task, synced by the next vault sync; --off unlinks it",
		Args: []argSpec{{Name: "folder"}},
		Flags: []flagSpec{
			{Name: "vault", Type: "string", Default: ".", Description: "the vault folder"},
			{Name: "off", Type: "bool", Description: "unlink the TaskNotes folder; the notes keep their ids and their tasks stay in the account"},
			{Name: "inside", Type: "bool", Description: "accept a folder inside the vault folder (every machine syncing the vault then needs this ot)"},
		}, Writes: true, DryRun: true, Output: ref("vault_tasknotes")},
	{Name: "vault notes", Summary: "turn the vault's standalone notes on or off: on writes every note to Notes/ on the next sync, off leaves the files and stops syncing them; offline, it only writes the vault's state",
		Args:   []argSpec{{Name: "on|off", Required: true}},
		Flags:  []flagSpec{{Name: "vault", Type: "string", Default: ".", Description: "the vault folder"}},
		Writes: true, DryRun: true, Output: ref("vault_notes")},
	{Name: "time start", Summary: "start tracking time on a task (stops the running entry)", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: []flagSpec{{Name: "note", Type: "string", Description: "note on the entry"}}, Writes: true, DryRun: true, Output: ref("time_entry")},
	{Name: "time stop", Summary: "stop the running time entry", Writes: true, DryRun: true, Output: ref("time_entry")},
	{Name: "time status", Summary: "show your running time entry and, for a Focus session, its mode, session number and planned end; read-only", Output: ref("time_running")},
	{Name: "time log", Summary: "add a closed time entry: a duration (45m, 1h30, 90) or --from and --to", Args: []argSpec{{Name: "ref", Required: true}, {Name: "duration"}},
		Flags: []flagSpec{
			{Name: "on", Type: "string", Description: "the day: YYYY-MM-DD, today, yesterday or a weekday; a duration on another day than today ends at 17:00"},
			{Name: "from", Type: "string", Description: "start time HH:MM (with --to)"},
			{Name: "to", Type: "string", Description: "end time HH:MM (with --from)"},
			{Name: "note", Type: "string", Description: "note on the entry"},
		}, Writes: true, DryRun: true, Output: ref("time_entry")},
	{Name: "time list", Aliases: []string{"time ls"}, Summary: "list time entries, newest first", Flags: []flagSpec{
		{Name: "task", Type: "string", Description: "entries of one task (id or prefix)"},
		{Name: "from", Type: "string", Description: "first local day: YYYY-MM-DD, today, yesterday or a weekday"},
		{Name: "to", Type: "string", Description: "last local day"},
		{Name: "running", Type: "bool", Description: "only the running entry"},
		{Name: "limit", Type: "int", Description: "print at most n entries"},
	}, Output: arrayOf("time_entry")},
	{Name: "time export", Summary: "download the server's time entries CSV in the local time zone", Flags: []flagSpec{
		{Name: "from", Type: "string", Description: "first local day"},
		{Name: "to", Type: "string", Description: "last local day"},
		{Name: "out", Short: "o", Type: "string", Description: "write to this file instead of stdout"},
	}, Output: map[string]any{"anyOf": []any{map[string]any{"type": "string", "description": "the CSV (with a UTF-8 BOM)"}, ref("export_file")}}},
	{Name: "audit verify", Summary: "check the audit log's hash chain on the server (owner only); exit 1 with audit_chain_broken when an event was changed, removed or moved", Output: ref("audit_verification")},
	{Name: "issues list", Aliases: []string{"issues ls"}, Summary: "list the account's GitHub and GitLab issue connections and their state (never a token)", Output: arrayOf("issue_connection")},
	{Name: "issues sync", Summary: "poll one issue connection now, or every enabled one, and print what changed", Args: []argSpec{{Name: "id"}},
		Writes: true, DryRun: true, Output: arrayOf("issues_run")},
	{Name: "rules list", Aliases: []string{"rules ls"}, Summary: "list the account's automation rules (built in the app)", Output: arrayOf("rule")},
	{Name: "rules enable", Summary: "turn an automation rule on (clears a pause for running too often)", Args: []argSpec{{Name: "id", Required: true}},
		Writes: true, DryRun: true, Output: ref("rule")},
	{Name: "rules disable", Summary: "turn an automation rule off", Args: []argSpec{{Name: "id", Required: true}},
		Writes: true, DryRun: true, Output: ref("rule")},
	{Name: "rules runs", Summary: "print an automation rule's run log, newest first", Args: []argSpec{{Name: "id", Required: true}}, Output: arrayOf("rule_run")},
	{Name: "routine list", Aliases: []string{"routine ls", "routines list", "routines ls"}, Summary: "list the account's routines with their trigger and number of steps", Output: arrayOf("rule")},
	{Name: "routine show", Aliases: []string{"routines show"}, Summary: "print a routine: its trigger, condition, steps as numbered sentences and steps that are not available", Args: []argSpec{{Name: "ref", Required: true}}, Output: ref("rule")},
	{Name: "routine runs", Aliases: []string{"routines runs"}, Summary: "print a routine's runs, newest first", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: []flagSpec{{Name: "failed", Type: "bool", Description: "only failed runs"}, {Name: "limit", Type: "int", Default: 50, Description: "print at most n runs (1 to 100)"}}, Output: arrayOf("routine_run")},
	{Name: "routine run", Aliases: []string{"routines run"}, Summary: "run a routine now, or test it (--test plans every step and writes nothing); exit 6 when the run failed",
		Args: []argSpec{{Name: "ref", Required: true}}, Flags: []flagSpec{{Name: "task", Type: "string", Description: "the trigger's task (id) for a routine whose steps read it"},
			{Name: "note", Type: "string", Description: "the standalone note (id or title) a routine on a note runs on; not with --task"},
			{Name: "test", Type: "bool", Description: "plan every step and log a test run; nothing is written"}}, Writes: true, DryRun: true, Output: ref("routine_result")},
	{Name: "routine enable", Aliases: []string{"routines enable"}, Summary: "turn a routine on (clears a pause for running too often)", Args: []argSpec{{Name: "ref", Required: true}},
		Writes: true, DryRun: true, Output: ref("rule")},
	{Name: "routine disable", Aliases: []string{"routines disable"}, Summary: "turn a routine off", Args: []argSpec{{Name: "ref", Required: true}}, Writes: true, DryRun: true, Output: ref("rule")},
	{Name: "routine create", Aliases: []string{"routine add", "routines create"}, Summary: "create a routine from a JSON or YAML file; projects, sections, labels, views and webhooks may be given by name",
		Flags: []flagSpec{{Name: "file", Type: "string", Description: "the routine file: name, trigger, condition, steps (or actions), enabled, project"},
			{Name: "project", Type: "string", Description: "the project the routine belongs to (name or id); in a shared project its editors change it and it runs as whoever turns it on"}}, Writes: true, DryRun: true, Output: ref("rule")},
	{Name: "routine edit", Aliases: []string{"routines edit"}, Summary: "replace the parts of a routine the file gives", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: []flagSpec{{Name: "file", Type: "string", Description: "the routine file"}}, Writes: true, DryRun: true, Output: ref("rule")},
	{Name: "routine rm", Aliases: []string{"routine delete", "routines rm"}, Summary: "delete a routine (soft delete)", Args: []argSpec{{Name: "ref", Required: true}}, Flags: []flagSpec{yesFlag},
		Writes: true, Destructive: true, DryRun: true, Output: ref("rule")},
	{Name: "routine undo", Aliases: []string{"routines undo"}, Summary: "take a routine run back: values it changed go back unless changed since, what it created goes to the Trash",
		Args: []argSpec{{Name: "ref", Required: true}, {Name: "run", Required: true}}, Writes: true, DryRun: true, Output: ref("routine_undo")},
	{Name: "calendar events", Summary: "list the events the calendar view shows, with whether OpenTodo may change each one",
		Flags: []flagSpec{
			{Name: "from", Type: "string", Default: "today", Description: "first day: YYYY-MM-DD, today, tomorrow or a weekday"},
			{Name: "to", Type: "string", Description: "last day (default: six days after --from; at most 92 days)"},
		}, Output: arrayOf("calendar_event")},
	{Name: "calendar event edit", Summary: "move or rename an event of a connected calendar (needs a full token and Edit events in OpenTodo on)",
		Args: []argSpec{{Name: "id", Required: true}},
		Flags: []flagSpec{
			{Name: "title", Type: "string", Description: "new title"},
			{Name: "start", Type: "string", Description: "new start: DATE or DATETHH:MM; alone it keeps the event's length"},
			{Name: "end", Type: "string", Description: "new end: DATE or DATETHH:MM"},
			{Name: "all-day", Type: "bool", Description: "make it an all-day event"},
			{Name: "on", Type: "string", Default: "today", Description: "a day near the event (it is looked for within 45 days)"},
		}, Writes: true, DryRun: true, Output: ref("calendar_event")},
	{Name: "calendar event delete", Aliases: []string{"calendar event rm"}, Summary: "delete an event of a connected calendar (needs a full token)",
		Args:   []argSpec{{Name: "id", Required: true}},
		Flags:  []flagSpec{yesFlag, {Name: "on", Type: "string", Default: "today", Description: "a day near the event (it is looked for within 45 days)"}},
		Writes: true, Destructive: true, DryRun: true, Output: ref("calendar_event")},
	{Name: "frames list", Aliases: []string{"frames ls"}, Summary: "list the account's calendar frames (recurring background windows on the Day and Week grid)", Output: arrayOf("frame")},
	{Name: "frames add", Aliases: []string{"frames create"}, Summary: "create a calendar frame and print its id", Args: []argSpec{{Name: "title", Required: true, Repeatable: true}},
		Flags: []flagSpec{
			{Name: "days", Type: "string", Default: "weekdays", Description: "days it repeats on: mon-fri, mon,wed,fri, weekdays, weekend, daily or ISO digits 1 (Monday) to 7 (Sunday)"},
			{Name: "from", Type: "string", Default: "09:00", Description: "start time HH:MM"},
			{Name: "to", Type: "string", Default: "10:00", Description: "end time HH:MM, after --from"},
			{Name: "color", Type: "string", Description: "colour as #rrggbb (default: slate)"},
			{Name: "source", Type: "string", Description: "planning source: project:<id>, label:<id> or view:<id>"},
		}, Writes: true, DryRun: true, Output: ref("frame")},
	{Name: "frames rm", Aliases: []string{"frames delete"}, Summary: "delete a calendar frame", Args: []argSpec{{Name: "ref", Required: true}}, Flags: []flagSpec{yesFlag}, Writes: true, Destructive: true, DryRun: true, Output: ref("frame")},
	{Name: "people list", Aliases: []string{"people ls"}, Summary: "list the people you keep, by name", Flags: []flagSpec{{Name: "archived", Type: "bool", Description: "the archived people instead"}}, Output: arrayOf("person")},
	{Name: "people show", Summary: "print how to reach a person, what you keep about them and the open tasks with them, in groups", Args: []argSpec{{Name: "ref", Required: true, Repeatable: true}}, Output: ref("person_detail")},
	{Name: "people notes", Summary: "list the notes that link to a person, newest change first, computed on this machine", Args: []argSpec{{Name: "ref", Required: true, Repeatable: true}}, Output: ref("person_notes")},
	{Name: "people add", Aliases: []string{"people create"}, Summary: "add a person and print their id", Args: []argSpec{{Name: "name", Required: true, Repeatable: true}},
		Flags: personFlags, Writes: true, DryRun: true, Output: ref("person")},
	{Name: "people edit", Summary: "change what you keep about a person; flags not given stay as they are", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: append([]flagSpec{{Name: "name", Type: "string", Description: "the new name"}}, personFlags...), Writes: true, DryRun: true, Output: ref("person")},
	{Name: "people link", Summary: "put a task in a person's group: something about them, unless --waiting, --talk, --lent or --borrowed", Args: []argSpec{{Name: "ref", Required: true}, {Name: "task", Required: true}},
		Flags: personGroupFlags, Writes: true, DryRun: true, Output: ref("person_tasks")},
	{Name: "people unlink", Summary: "take a task off a person", Args: []argSpec{{Name: "ref", Required: true}, {Name: "task", Required: true}}, Writes: true, DryRun: true, Output: ref("person_tasks")},
	{Name: "people archive", Summary: "take a person out of the lists with everything kept, or bring them back with --undo", Args: []argSpec{{Name: "ref", Required: true, Repeatable: true}},
		Flags: []flagSpec{{Name: "undo", Type: "bool", Description: "bring an archived person back"}}, Writes: true, DryRun: true, Output: ref("person")},
	{Name: "people remind", Summary: "remind you of a person's birthday or another of their days every year, with a task on the day", Args: []argSpec{{Name: "ref", Required: true, Repeatable: true}},
		Flags: []flagSpec{
			{Name: "day", Type: "string", Description: "which of their days, by its name (default the birthday)"},
			{Name: "before", Type: "int", Description: "how many days before the day, 0 to 60 (default 7)"},
			{Name: "off", Type: "bool", Description: "take the reminder and its task away"},
		}, Writes: true, DryRun: true, Output: ref("person_reminders")},
	{Name: "people export", Summary: "write a person, or everybody not archived, as vCards for an address book: names, how to reach them and birthdays", Args: []argSpec{{Name: "ref", Repeatable: true}},
		Flags:  []flagSpec{{Name: "out", Short: "o", Type: "string", Description: "write to this file instead of stdout"}},
		Output: map[string]any{"anyOf": []any{map[string]any{"type": "string", "description": "the vCards (3.0)"}, ref("export_file")}}},
	{Name: "people delete", Aliases: []string{"people rm"}, Summary: "delete a person (soft delete); the tasks stay", Args: []argSpec{{Name: "ref", Required: true}}, Flags: []flagSpec{yesFlag}, Writes: true, Destructive: true, DryRun: true, Output: ref("person")},
	{Name: "people tie", Summary: "say what one person is to another, such as sibling; it shows on both", Args: []argSpec{{Name: "ref", Required: true}, {Name: "other", Required: true}, {Name: "kind", Required: true, Repeatable: true}}, Writes: true, DryRun: true, Output: ref("person_ties")},
	{Name: "people untie", Summary: "take the tie between two people away", Args: []argSpec{{Name: "ref", Required: true}, {Name: "other", Required: true}}, Writes: true, DryRun: true, Output: ref("person_ties")},
	{Name: "people same", Summary: "list the pairs of people who may be the same person", Output: ref("people_same")},
	{Name: "people merge", Summary: "make the second person part of the first, with their tasks, ties and links in notes", Args: []argSpec{{Name: "ref", Required: true}, {Name: "other", Required: true}}, Flags: []flagSpec{yesFlag}, Writes: true, Destructive: true, DryRun: true, Output: ref("person")},
	{Name: "people meetings", Summary: "list a day's meetings with the people you keep, and what is good to know before each: when you were in touch, the days that come up, what to remember and the open tasks", Flags: []flagSpec{{Name: "on", Type: "string", Description: "the day: YYYY-MM-DD, today, tomorrow or a weekday (default today)"}}, Output: arrayOf("person_meeting")},
	{Name: "people due", Summary: "list the people it is time to hear from, the longest over their rhythm first, and the birthdays and other dates of the next 30 days", Output: ref("people_due")},
	{Name: "people heard", Summary: "note that you were in touch with a person, today unless --on, and maybe how and what about", Args: []argSpec{{Name: "ref", Required: true, Repeatable: true}},
		Flags: []flagSpec{{Name: "on", Type: "string", Description: "the day: YYYY-MM-DD, today, yesterday or a weekday"},
			{Name: "how", Type: "string", Description: "met, call or message"},
			{Name: "about", Type: "string", Description: "what it was about, in one line"}}, Writes: true, DryRun: true, Output: ref("person")},
	{Name: "people pause", Summary: "do not say it is time to hear from a person before a day, a week from now unless --until", Args: []argSpec{{Name: "ref", Required: true, Repeatable: true}},
		Flags: []flagSpec{{Name: "until", Type: "string", Description: "the day it is said again: YYYY-MM-DD, or a number of days, week, month or year from today"}}, Writes: true, DryRun: true, Output: ref("person")},
	{Name: "people resume", Summary: "end a person's pause", Args: []argSpec{{Name: "ref", Required: true, Repeatable: true}}, Writes: true, DryRun: true, Output: ref("person")},
	{Name: "people circles", Summary: "list the circles your people are in, each with how often to hear from them or how it fills itself, and who is in it", Output: arrayOf("circle")},
	{Name: "people circle", Summary: "make a circle and print its id, or change the one with that name; with a condition it fills itself", Args: []argSpec{{Name: "name", Required: true, Repeatable: true}},
		Flags: []flagSpec{
			{Name: "every", Type: "string", Description: "how often to hear from them: a number of days, week, month, year or none"},
			{Name: "color", Type: "string", Description: "colour as #rrggbb"},
			{Name: "name", Type: "string", Description: "the new name of a circle you have"},
			{Name: "in", Type: "string", Description: "fills itself: with people of this circle"},
			{Name: "lives-in", Type: "string", Description: "fills itself: who lives there"},
			{Name: "quiet", Type: "string", Description: "fills itself: who you were not in touch with for a number of days, week, month or year"},
			{Name: "open", Type: "string", Description: "fills itself: with whom something is open: any, waiting, talk, about, lent or borrowed"},
			{Name: "birthday", Type: "string", Description: "fills itself: whose birthday is within so many days"},
		}, Writes: true, DryRun: true, Output: ref("circle")},
	{Name: "people uncircle", Summary: "delete a circle (soft delete); its people stay", Args: []argSpec{{Name: "ref", Required: true}}, Flags: []flagSpec{yesFlag}, Writes: true, Destructive: true, DryRun: true, Output: ref("circle")},
	{Name: "people contacts", Summary: "list the contacts of a CardDAV address book (iCloud, Fastmail, Nextcloud) that match a text and what changed for those already in People, or add them or take the changes over; the app password is asked for, or read from standard input, and kept nowhere",
		Args: []argSpec{{Name: "text", Repeatable: true}},
		Flags: []flagSpec{
			{Name: "address", Type: "string", Description: "the CardDAV address, a host name or your email address, such as contacts.icloud.com"},
			{Name: "user", Type: "string", Description: "the username, for iCloud your Apple Account's email address"},
			{Name: "add", Type: "bool", Description: "add the contacts that match to People, without those already there"},
			{Name: "update", Type: "bool", Description: "take over what changed for those already in People"},
			{Name: "all", Type: "bool", Description: "with --add or --update and no text: everybody"},
		}, Writes: true, DryRun: true, Output: arrayOf("contact")},
	{Name: "habits list", Aliases: []string{"habits ls"}, Summary: "list open habits with kept, strength and streak, as every device computes them", Output: arrayOf("habit")},
	{Name: "habits show", Summary: "print one habit's numbers and its last 31 days with their states and notes", Args: []argSpec{{Name: "ref", Required: true, Repeatable: true}}, Output: ref("habit_detail")},
	{Name: "away", Summary: "set an away period: skip the occurrences of repeating tasks from one day to another and pause reminders and the digest; or end it with --end (its skips stay)",
		Args: []argSpec{{Name: "from"}, {Name: "to"}},
		Flags: []flagSpec{
			{Name: "project", Type: "string_list", Description: "only repeating tasks in this project (repeatable)"},
			{Name: "label", Type: "string_list", Description: "only repeating tasks with this label (repeatable)"},
			{Name: "keep-reminders", Type: "bool", Description: "keep reminders and the digest during the period"},
			{Name: "end", Type: "bool", Description: "end the away period now; its skips stay"},
		}, Writes: true, DryRun: true, Output: ref("away")},
	{Name: "habits log", Summary: "log a habit for today or an earlier day (done unless --tiny, --skip, --slipped or --clear) and print its new kept and strength",
		Args: []argSpec{{Name: "ref", Required: true, Repeatable: true}},
		Flags: []flagSpec{
			{Name: "date", Type: "string", Description: "the day: YYYY-MM-DD, today or yesterday (default today)"},
			{Name: "tiny", Type: "bool", Description: "log the tiny version (counts as done)"},
			{Name: "skip", Type: "bool", Description: "skip the day (keeps the streak)"},
			{Name: "slipped", Type: "bool", Description: "log a slip on an avoidance habit (resets the streak)"},
			{Name: "clear", Type: "bool", Description: "clear the day (reads as missed, or clean for an avoidance habit)"},
			{Name: "note", Type: "string", Description: "the day's check-in note"},
		}, Writes: true, DryRun: true, Output: ref("habit_detail")},
	{Name: "slots list", Aliases: []string{"slots ls"}, Summary: "list the account's calendar slots (blocks on the Day and Week grid that hold small tasks)",
		Flags: []flagSpec{
			{Name: "from", Type: "string", Description: "first day: YYYY-MM-DD, today, tomorrow or a weekday name"},
			{Name: "to", Type: "string", Description: "last day"},
		}, Output: arrayOf("slot")},
	{Name: "slots add", Aliases: []string{"slots create"}, Summary: "create a calendar slot and print its id", Args: []argSpec{{Name: "title", Required: true, Repeatable: true}},
		Flags: []flagSpec{
			{Name: "date", Type: "string", Default: "today", Description: "the day: YYYY-MM-DD, today, tomorrow or a weekday name"},
			{Name: "at", Type: "string", Default: "09:00", Description: "start time HH:MM"},
			{Name: "for", Type: "string", Default: "30m", Description: "length, 15m to 8h in 15-minute steps"},
			{Name: "color", Type: "string", Description: "colour as #rrggbb (default: slate)"},
		}, Writes: true, DryRun: true, Output: ref("slot")},
	{Name: "slots put", Summary: "add tasks to a calendar slot and date them to its day, as one batch", Args: []argSpec{{Name: "slot", Required: true}, {Name: "task", Required: true, Repeatable: true}},
		Writes: true, DryRun: true, Output: ref("slot")},
	{Name: "objectives list", Aliases: []string{"objectives ls"}, Summary: "list the current quarter's and current week's objectives (weeks from Monday)",
		Flags: []flagSpec{
			{Name: "quarter", Type: "bool", Description: "only the current quarter's"},
			{Name: "week", Type: "bool", Description: "only the current week's"},
			{Name: "period", Type: "string", Description: "only this period: a quarter YYYY-Qn or an ISO week YYYY-Www"},
		}, Output: arrayOf("objective")},
	{Name: "objectives add", Aliases: []string{"objectives create"}, Summary: "add an objective to the current (or next) quarter or week and print its id; at most 5 open per period",
		Args: []argSpec{{Name: "title", Required: true, Repeatable: true}},
		Flags: []flagSpec{
			{Name: "quarter", Type: "bool", Description: "a quarterly objective"},
			{Name: "week", Type: "bool", Description: "a weekly objective"},
			{Name: "next", Type: "bool", Description: "for next quarter or next week"},
		}, Writes: true, DryRun: true, Output: ref("objective")},
	{Name: "objectives done", Summary: "mark an objective done", Args: []argSpec{{Name: "ref", Required: true}}, Writes: true, DryRun: true, Output: ref("objective")},
	{Name: "objectives undone", Summary: "mark a done objective open again", Args: []argSpec{{Name: "ref", Required: true}}, Writes: true, DryRun: true, Output: ref("objective")},
	{Name: "objectives edit", Summary: "change an objective's title", Args: []argSpec{{Name: "ref", Required: true}},
		Flags: []flagSpec{{Name: "title", Type: "string", Description: "the new title, one line of up to 140 characters"}}, Writes: true, DryRun: true, Output: ref("objective")},
	{Name: "objectives delete", Aliases: []string{"objectives rm"}, Summary: "delete an objective (soft delete)", Args: []argSpec{{Name: "ref", Required: true}}, Flags: []flagSpec{yesFlag}, Writes: true, Destructive: true, DryRun: true, Output: ref("objective")},
	{Name: "slots rm", Aliases: []string{"slots delete"}, Summary: "delete a calendar slot (its tasks stay on its day without a time)", Args: []argSpec{{Name: "ref", Required: true}}, Flags: []flagSpec{yesFlag}, Writes: true, Destructive: true, DryRun: true, Output: ref("slot")},
	{Name: "workspaces", Summary: "list your workspaces (the current one marked)", Output: arrayOf("workspace")},
	{Name: "export", Summary: "download the full JSON export", Flags: []flagSpec{{Name: "out", Short: "o", Type: "string", Description: "write to this file instead of stdout"}},
		Output: map[string]any{"anyOf": []any{map[string]any{"type": "object", "description": "the server's export document (format opentodo-export)"}, ref("export_file")}}},
	{Name: "import", Summary: "import a file into the account (an OpenTodo export, CSV or another app's export) and wait for the job; --dry-run prints the server's preview; --workspace picks the target workspace",
		Args: []argSpec{{Name: "file", Required: true}},
		Flags: []flagSpec{
			{Name: "format", Type: "string", Description: "force a format instead of detecting it (the names `ot import` errors list, such as csv, opentodo or todoist-backup)"},
			{Name: "existing", Type: "string", Enum: []string{"skip", "overwrite"}, Description: "own export: keep or overwrite items that already exist (default skip)"},
			{Name: "duplicates", Type: "string", Enum: []string{"skip", "import"}, Description: "possible duplicates of open tasks: skip them or import them anyway (default skip)"},
			{Name: "time-zone", Type: "string", Description: "IANA time zone for date-times with a zone (default: this machine's)"},
		}, Writes: true, DryRun: true, Output: ref("import_job")},
	{Name: "schema", Summary: "print every command, flag, exit code and output schema as JSON (works offline)", Output: map[string]any{"type": "object", "description": "this document"}},
	{Name: "skill", Summary: "print the agent skill file (SKILL.md) embedded in this binary", Output: ref("skill")},
	{Name: "version", Summary: "print the client version", Output: ref("version")},
	{Name: "completion", Summary: "print the completion script for bash, zsh or fish (works offline)", Args: []argSpec{{Name: "shell", Required: true}},
		Output: map[string]any{"type": "string", "description": "the completion script"}},
	{Name: "help", Summary: "show help for a command (--json: same as `ot schema`)", Args: []argSpec{{Name: "command"}}, Output: map[string]any{"type": "object", "description": "with --json: the `ot schema` document"}},
}

func findSpec(name string) *cmdSpec {
	for i := range cmdSpecs {
		if cmdSpecs[i].Name == name {
			return &cmdSpecs[i]
		}
	}
	return nil
}

// exitCodes is the documented exit code contract (design D2).
var exitCodes = []map[string]any{
	{"code": ExitOK, "name": "ok", "meaning": "success, including \"already in that state\"", "agent": "continue"},
	{"code": ExitServer, "name": "server_error", "meaning": "the server refused or failed (validation, conflict, 5xx)", "agent": "read error.code; retry only internal or rate_limited"},
	{"code": ExitUsage, "name": "usage", "meaning": "bad arguments or local validation, including a missing --yes", "agent": "fix the command"},
	{"code": ExitAuth, "name": "auth", "meaning": "authentication or configuration (no profile, revoked token)", "agent": "ask the user to sign in"},
	{"code": ExitUnreachable, "name": "unreachable", "meaning": "the server could not be reached", "agent": "retry later"},
	{"code": ExitNotPermitted, "name": "not_permitted", "meaning": "refused by scope, role, a switch, encryption or read-only mode", "agent": "do not retry; tell the user what to change"},
	{"code": ExitRunFailed, "name": "run_failed", "meaning": "`ot routine run` ran the routine and the run failed (the run record says at which step)", "agent": "read the failed step's error; fix the routine or what it needs"},
}

// errorCodes lists the envelope codes ot produces or passes through.
var errorCodes = []map[string]any{
	{"code": "usage", "exit": ExitUsage, "meaning": "bad arguments or an ambiguous reference"},
	{"code": "confirmation_required", "exit": ExitUsage, "meaning": "a destructive command needs --yes off a terminal or with --json"},
	{"code": "auth", "exit": ExitAuth, "meaning": "no profile, no token or an unreadable config file"},
	{"code": "unauthorized", "exit": ExitAuth, "meaning": "the server rejected the token"},
	{"code": "unreachable", "exit": ExitUnreachable, "meaning": "the server could not be reached"},
	{"code": "read_only", "exit": ExitNotPermitted, "meaning": "--read-only or OPENTODO_READ_ONLY refused a write"},
	{"code": "insufficient_scope", "exit": ExitNotPermitted, "meaning": "the token's scope does not allow this"},
	{"code": "forbidden", "exit": ExitNotPermitted, "meaning": "the account's role does not allow this"},
	{"code": "not_permitted", "exit": ExitNotPermitted, "meaning": "an agent token may move to the Trash only tasks it created"},
	{"code": "writes_disabled_by_owner", "exit": ExitNotPermitted, "meaning": "the server owner has not allowed AI assistants to make changes"},
	{"code": "writes_disabled_by_user", "exit": ExitNotPermitted, "meaning": "the user has not allowed AI assistants to make changes"},
	{"code": "encryption_enabled", "exit": ExitNotPermitted, "meaning": "the account is end-to-end encrypted; readable text cannot be written"},
	{"code": "event_edits_off", "exit": ExitNotPermitted, "meaning": "Edit events in OpenTodo is off for the event's calendar connection"},
	{"code": "calendar_read_only", "exit": ExitNotPermitted, "meaning": "the calendar does not let this account change or delete the event"},
	{"code": "token_restricted", "exit": ExitNotPermitted, "meaning": "a token limited to chosen workspaces cannot use this route"},
	{"code": "vault_owned", "exit": ExitUsage, "meaning": "another device syncs this vault folder; nothing was sent: --take-over syncs it here instead"},
	{"code": "vault_trash", "exit": ExitUsage, "meaning": "a whole vault would trash the tasks of more than 20 removed lines, or take out more than 20 lines of tasks trashed in the app; nothing was changed: --allow-trash goes ahead"},
	{"code": "issues_disabled", "exit": ExitNotPermitted, "meaning": "the server owner has not enabled issue connections"},
	{"code": "connection_stopped", "exit": ExitServer, "meaning": "the issue connection is stopped; replace its token, edit its host or enable it again"},
	{"code": "provider_rate_limited", "exit": ExitServer, "meaning": "the provider's rate limit was reached; polling resumes at the time named", "retry": true},
	{"code": "poll_failed", "exit": ExitServer, "meaning": "an issue poll ran and failed; the reason is in the message"},
	{"code": "audit_chain_broken", "exit": ExitServer, "meaning": "`ot audit verify`: the audit log was changed outside OpenTodo; the message names the first broken event"},
	{"code": "invalid_input", "exit": ExitServer, "meaning": "the server refused a value"},
	{"code": "body_changed", "exit": ExitServer, "meaning": "the note changed since the command read it (on a device or by another write); nothing was replaced: read it again"},
	{"code": "note_ahead", "exit": ExitServer, "meaning": "the note's document has newer text than its plain-text copy; nothing was replaced: edit it in the app, or append"},
	{"code": "too_many_objectives", "exit": ExitServer, "meaning": "the period already has 5 open objectives; finish or delete one first"},
	{"code": "too_many_appends", "exit": ExitServer, "meaning": "the note already holds 100 appends no device has merged yet; open it in the app, then append again"},
	{"code": "import_failed", "exit": ExitServer, "meaning": "an import job ended failed; its counts say how far it got and undo in the app removes what it wrote"},
	{"code": "not_found", "exit": ExitServer, "meaning": "no such entity"},
	{"code": "idempotency_conflict", "exit": ExitServer, "meaning": "the idempotency key was already used for different content"},
	{"code": "rate_limited", "exit": ExitServer, "meaning": "too many requests; retry after a while", "retry": true},
	{"code": "internal", "exit": ExitServer, "meaning": "server error; retry later", "retry": true},
	{"code": "http_<status>", "exit": ExitServer, "meaning": "a non-OpenTodo error response (proxy, wrong URL)"},
}

// projectParentFlag is --parent of project add and project edit (cli-project-parent):
// the project to nest under; edit takes none for the top level.
func projectParentFlag(edit bool) flagSpec {
	d := "the parent project, an open one: name, id or unique id prefix"
	if edit {
		d += " (none moves it to the top level)"
	}
	return flagSpec{Name: "parent", Type: "string", Description: d}
}
