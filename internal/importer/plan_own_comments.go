package importer

import (
	"encoding/json"
	"fmt"
	"slices"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Comments of an own export (OpenSpec change import-own-comments). The import
// writes as the importing account, and the sync engine accepts a comment only
// when its author_id is that account, so exactly those comments are imported,
// with their ids; everyone else's are skipped and counted (D1).

// ReasonForeignComment skips a comment another person wrote, or a guest's
// reply through a task page that is not the importing account's (D5).
const ReasonForeignComment = "comment of another person"

// ReasonCommentCap skips a comment past MaxComments (D4).
const ReasonCommentCap = "over the 5,000 comments an import creates"

// planOwnComments decides, before the rows are planned, which comments the plan
// creates (pl.ownComments, by id, with their task), so a reply and an
// attachment can tell whether the comment they name comes back whatever the
// order of the file. It returns the comments skipped past MaxComments.
func (pl *planner) planOwnComments(rows []Row, fileTasks map[string]bool) map[string]bool {
	pl.ownComments = map[string]string{}
	capped := map[string]bool{}
	pl.cappedComments = capped
	for _, row := range rows {
		if row.Kind != KindComment || row.Err != "" || pl.ownCommentSkip(row, fileTasks) != "" || pl.byKind[KindComment][row.SourceID] != nil {
			continue
		}
		if len(pl.ownComments) >= MaxComments {
			capped[row.SourceID] = true
			pl.ownCapped++
			continue
		}
		pl.ownComments[row.SourceID] = opsync.StringOf(row.Entity["task_id"])
	}
	return capped
}

// ownCommentSkip is why an exported comment is not imported ("" when it is).
func (pl *planner) ownCommentSkip(row Row, fileTasks map[string]bool) string {
	e := opsync.Entity(row.Entity)
	task := e.String("task_id")
	if e.String("author_id") != pl.st.UserID {
		return ReasonForeignComment
	}
	// A guest reply the account already has is reported as existing, even when
	// its page was unpublished since.
	exists := pl.byKind[KindComment][row.SourceID] != nil
	if !exists && (!opsync.IsNull(e["guest_name"]) || !opsync.IsNull(e["page_id"])) {
		// A guest's words: only with the account's page, which says whose they are.
		if page := e.String("page_id"); page == "" || pl.st.TaskPages[page] != task {
			return ReasonForeignComment
		}
	}
	if task == "" || (!fileTasks[task] && pl.byKind[KindTask][task] == nil) {
		return fmt.Sprintf("task %s is neither in the file nor in your account", task)
	}
	return ""
}

// ownComment adapts an own comment's fields: a reply whose parent does not come
// back is top-level (D3), and only the importing account's reactions are kept,
// from the export's folded `reactions` (D2). A reply whose parent is past
// MaxComments keeps it: importing the file again brings the parent, and the
// thread with it (D4).
func (pl *planner) ownComment(row Row, fields []field) []field {
	out := fields[:0]
	own := false
	for _, f := range fields {
		if account, ok := opsync.ReactionAccount(f.name); ok {
			if account != pl.st.UserID {
				continue
			}
			own = true
		}
		if f.name == "parent_id" {
			var parent string
			if json.Unmarshal(f.value, &parent) == nil && parent != "" && !pl.commentBack(parent) && !pl.cappedComments[parent] {
				f.value = json.RawMessage("null")
			}
		}
		out = append(out, f)
	}
	var folded map[string][]string
	if !own && json.Unmarshal(row.Entity["reactions"], &folded) == nil {
		var mine []string
		for _, name := range opsync.ReactionNames {
			if slices.Contains(folded[name], pl.st.UserID) {
				mine = append(mine, name)
			}
		}
		if len(mine) > 0 {
			out = append(out, field{opsync.ReactionPrefix + pl.st.UserID, raw(mine)})
		}
	}
	// The same reactions in another order are no change (an overwrite import
	// reports no update for them).
	key := opsync.ReactionPrefix + pl.st.UserID
	if stored := pl.byKind[KindComment][row.SourceID][key]; stored != nil {
		for i := range out {
			if out[i].name == key && sameNames(out[i].value, stored) {
				out[i].value = stored
			}
		}
	}
	return out
}

// sameNames says whether two JSON lists of names hold the same names.
func sameNames(a, b json.RawMessage) bool {
	var x, y []string
	if json.Unmarshal(a, &x) != nil || json.Unmarshal(b, &y) != nil {
		return false
	}
	slices.Sort(x)
	slices.Sort(y)
	return slices.Equal(slices.Compact(x), slices.Compact(y))
}

// commentBack says whether comment id exists after the import: the plan
// creates it or the account already sees it.
func (pl *planner) commentBack(id string) bool {
	_, created := pl.ownComments[id]
	return created || pl.byKind[KindComment][id] != nil
}

// keepsComment says whether an imported attachment of task may keep its
// comment_id (D6): the comment comes back on the same task, by the importing
// account, as the attachment rule requires.
func (pl *planner) keepsComment(id, task string) bool {
	if id == "" || task == "" {
		return false
	}
	if t, ok := pl.ownComments[id]; ok {
		return t == task
	}
	e := pl.byKind[KindComment][id]
	return e != nil && e.String("task_id") == task && e.String("author_id") == pl.st.UserID
}

// ownCommentsNote is the file-level note on an own export's comments: how many
// come back and how many by other people do not (both, whenever either is), and how many wait for a second
// import past MaxComments.
func (pl *planner) ownCommentsNote(imported int) []string {
	var notes []string
	if n := pl.foreignComments; n > 0 || imported > 0 {
		notes = append(notes, fmt.Sprintf("%d %s imported, %d by %s not imported", imported, plural(imported, "comment", "comments"), n, plural(n, "another person", "other people")))
	}
	if capped := pl.ownCapped; capped > 0 {
		notes = append(notes, fmt.Sprintf("%d %s not imported, as an import creates at most %s comments: import the file again for the rest", capped, plural(capped, "comment", "comments"), thousands(MaxComments)))
	}
	return notes
}
