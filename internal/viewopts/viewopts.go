// Package viewopts holds the option values a saved view (OpenSpec
// custom-views) accepts over REST and from the assistant tools
// (mcp-views D2), so the two never disagree. Sync accepts any string for these
// enumerations so a future value stays additive; writers that check against
// current state use these lists.
package viewopts

import (
	"regexp"
	"slices"
)

var (
	Kinds   = []string{"list", "dashboard"}
	GroupBy = []string{"project", "due", "deadline", "priority", "label", "assignee", "workspace", "none"}
	SortBy  = []string{"due", "priority", "position", "created", "title", "deadline", "urgency"}
	SortDir = []string{"asc", "desc"}
	Layouts = []string{"list", "board"}
	// RowLayouts: one line or detailed rows; "" follows the account's choice (row-layouts D1).
	RowLayouts = []string{"", "line", "detailed"}
	// Subtasks: Nest subtasks in the List layout, or the flat list (GitHub issue 1108).
	Subtasks = []string{"", "nested"}
	// Undated: tasks without a value first or last under a date order (GitHub issue 3264).
	Undated = []string{"", "first", "last"}
	// RowProps are the row properties a view can hide (views-and-display D3), and
	// "+workspace", which shows the opt-in Workspace property (row-workspace-chip D1).
	RowProps = []string{"date", "project", "labels", "estimate", "assignee", "deadline", "start", "origin", "energy", "notes", "priority_details", "+workspace"}
)

// fieldSortID is a field sort's definition id: a canonical UUID (versions 1 to 8, the RFC 9562 variant), so
// sort_by never carries a field's name, which is encrypted content on an encrypted account.
var fieldSortID = regexp.MustCompile(`^field:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

// ValidSortBy accepts a built-in sort or a field sort by definition id.
func ValidSortBy(value string) bool {
	return slices.Contains(SortBy, value) || fieldSortID.MatchString(value)
}
