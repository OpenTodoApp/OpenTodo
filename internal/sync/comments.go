package sync

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"sort"
	"strings"
	gosync "sync"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/notesearch"
	"github.com/OpenTodoApp/opentodo/internal/notify"
)

// Comments (OpenSpec change `comments-and-activity`, design D1/D2). A comment is
// an ordinary entity in the op log that lives in the scope of its task. What is
// special is authorization, checked per op at receipt time:
//
//   - creating needs a task the author can read (viewers included) and an
//     author_id equal to the submitting account;
//   - task_id and author_id never change after creation;
//   - body, mentions, edited_at, parent_id and created_at are the author's alone;
//   - deleted_at may be set by the author, a project admin or the owner;
//   - mentions are filtered to current members of the task's shared project
//     (empty for a personal task) and the filtered value is what is stored;
//   - `reactions.<account>` (editor-everywhere D8) is written only by that
//     account, by anyone who can see the comment, within the comment limit.
//
// A task's note_mentions (editor-everywhere D7) follow the same member filter.

// ReasonRateLimited: the author created too many comments in the current window
// (design risk "viewer comment spam"); the op is refused, not stored.
const ReasonRateLimited = "rate_limited"

// reasonDiscard marks an op for a comment whose task was purged: it is dropped
// and counted as a duplicate, like ops for purged entities (trash-and-history D5).
const reasonDiscard = "\x00discard"

// Comment creation limit per account (fixed window), applied to the sync and REST
// paths alike. Generous enough for an offline backlog, low enough to stop a flood.
const (
	CommentRateLimit  = 60
	CommentRateWindow = time.Minute
)

// commentLimitKey marks the context of a server-side import job's apply call.
type commentLimitKey struct{}

// WithoutCommentLimit marks ctx so the comments Apply creates do not count
// against CommentRateLimit. Only the import job sets it (OpenSpec change
// todoist-notes-comments, D3): an import writes at most importer.MaxComments
// comments, so its own cap bounds them instead. No route sets it, so every
// device write stays limited; the authorship rules apply unchanged.
func WithoutCommentLimit(ctx context.Context) context.Context {
	return context.WithValue(ctx, commentLimitKey{}, true)
}

// batchComment is what a batch says about a comment it creates.
type batchComment struct {
	task, author string
	note         string // the standalone note it is on instead of a task (note-passage-comments D1)
	page         string // the page_id it names, for a reply imported from a task page
	limited      int    // rate limit decision: 0 not yet taken, 1 allowed, 2 refused
}

// noteComment collects the winning task_id and author_id of comments in a batch,
// so a new comment's ops can be placed and checked whatever their order.
func (r *resolver) noteComment(op Op) {
	if op.Entity != "comment" || (op.Field != "task_id" && op.Field != "author_id" && op.Field != "page_id" && op.Field != "note_id") {
		return
	}
	b := r.batchComment[op.EntityID]
	if b == nil {
		b = &batchComment{}
		r.batchComment[op.EntityID] = b
	}
	switch op.Field {
	case "task_id":
		b.task = StringOf(op.Value)
	case "page_id":
		b.page = StringOf(op.Value)
	case "note_id":
		b.note = StringOf(op.Value)
	default:
		b.author = StringOf(op.Value)
	}
}

// guestFieldsOK says whether a device may write a comment's guest_name or page_id,
// which mark a reply a guest sent through a task page (task-pages D4). The server's
// own writers always may. A device may set them only on a new comment, naming a page
// of that comment's task the writer published (the publisher's device imports the
// replies to an encrypted page); on a stored comment it may only repeat their value.
func (r *resolver) guestFieldsOK(op Op) (bool, error) {
	if ReservedDevice(op.Device) {
		return true, nil
	}
	st, err := r.childHome(r.comments, "comment", "author_id", op.EntityID)
	if err != nil || st.found {
		if err != nil {
			return false, err
		}
		stored, err := r.storedField(st.scope, "comment", op.EntityID, op.Field)
		same := string(stored) == string(op.Value) || (IsNull(op.Value) && (stored == nil || IsNull(stored)))
		return err == nil && same, err
	}
	page := StringOf(op.Value)
	if op.Field == "guest_name" {
		if IsNull(op.Value) {
			return true, nil
		}
		page = ""
		if b := r.batchComment[op.EntityID]; b != nil {
			page = b.page
		}
	}
	if page == "" {
		return op.Field == "page_id", nil
	}
	b := r.batchComment[op.EntityID]
	if b == nil {
		return false, nil
	}
	var one int
	err = r.tx.QueryRowContext(r.ctx, `SELECT 1 FROM task_pages WHERE id = ? AND task_id = ? AND user_id = ?`, page, b.task, r.acc.userID).Scan(&one)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	return err == nil, err
}

// resolveComment places a comment op in its task's scope and applies the
// authorship rules of design D2.
func (r *resolver) resolveComment(op Op) (scope, reason string, err error) {
	if op.Field == "guest_name" || op.Field == "page_id" {
		if ok, err := r.guestFieldsOK(op); err != nil || !ok {
			return "", ReasonForbidden, err
		}
	}
	st, err := r.childHome(r.comments, "comment", "author_id", op.EntityID)
	if err != nil {
		return "", "", err
	}
	if st.found && op.Field == "visibility" {
		// Written once with the comment (desk-forms D6): an internal note never
		// becomes a reply after the fact, and a reply never turns internal.
		if st.scope == "" || (st.author != r.acc.userID && !ReservedDevice(op.Device)) {
			return "", ReasonForbidden, nil
		}
		stored, err := r.storedField(st.scope, "comment", op.EntityID, "visibility")
		if err != nil {
			return "", "", err
		}
		if StringOf(stored) != StringOf(op.Value) {
			return "", ReasonForbidden, nil
		}
		return st.scope, "", nil
	}
	if st.found && op.Field == "note_id" {
		// Written once (note-passage-comments D1): only a repeat of the stored note.
		if st.scope == "" {
			return "", ReasonForbidden, nil
		}
		stored, err := r.storedField(st.scope, "comment", op.EntityID, "note_id")
		if err != nil {
			return "", "", err
		}
		if StringOf(stored) != StringOf(op.Value) || StringOf(op.Value) == "" {
			return "", ReasonForbidden, nil
		}
		return st.scope, "", nil
	}
	if st.found && op.Field == "resolved_at" {
		// Anyone who sees the thread resolves or reopens it (note-passage-comments D3).
		if st.scope == "" || !r.acc.canSee(st.scope) {
			return "", ReasonForbidden, nil
		}
		return st.scope, "", nil
	}
	if st.found {
		if reason, done := r.existingAuthored(op, st.scope, st.author, map[string]string{"author_id": st.author, "task_id": st.task}); done {
			if reason != "" {
				return "", reason, nil
			}
			return st.scope, "", nil
		}
		// Reactions (editor-everywhere D8): anyone who sees the comment, viewers
		// included, writes only their own key; each counts against the comment limit.
		if account, ok := ReactionAccount(op.Field); ok {
			if account != r.acc.userID || !r.acc.canSee(st.scope) {
				return "", ReasonForbidden, nil
			}
			if r.allowComment != nil && !r.allowComment() {
				return "", ReasonRateLimited, nil
			}
			return st.scope, "", nil
		}
		if st.author != r.acc.userID {
			return "", ReasonForbidden, nil
		}
		return st.scope, "", nil
	}
	// A new comment: the batch must name its task and its author, the author must
	// be the submitter, and every op must agree with those values.
	b := r.batchComment[op.EntityID]
	// One parent: a task, or a standalone note (note-passage-comments D1).
	if b == nil || (b.task == "") == (b.note == "") || b.author != r.acc.userID || (b.note != "" && b.page != "") {
		return "", ReasonForbidden, nil
	}
	if (op.Field == "author_id" && StringOf(op.Value) != b.author) || (op.Field == "task_id" && StringOf(op.Value) != b.task) || (op.Field == "note_id" && StringOf(op.Value) != b.note) {
		return "", ReasonForbidden, nil
	}
	if account, ok := ReactionAccount(op.Field); ok && account != r.acc.userID {
		return "", ReasonForbidden, nil
	}
	if b.note != "" {
		scope, reason, err = r.newNoteChildScope(b.note)
	} else {
		scope, reason, err = r.newChildScope(b.task)
	}
	if err != nil || reason != "" {
		return "", reason, err
	}
	// One creation per comment counts against the limit, decided at its first op;
	// a refused creation refuses every op of the comment.
	if b.limited == 0 {
		b.limited = 1
		if r.allowComment != nil && !r.allowComment() {
			b.limited = 2
		}
	}
	if b.limited == 2 {
		return "", ReasonRateLimited, nil
	}
	return scope, "", nil
}

// filterMentions keeps the mentioned ids that are current members of a shared
// project scope, and the groups of its workspace (group-mentions D2), without
// duplicates; a personal scope keeps none. changed reports whether the value
// differs from what was sent.
func (r *resolver) filterMentions(scope string, raw json.RawMessage) (json.RawMessage, bool, error) {
	var ids []string
	if err := json.Unmarshal(raw, &ids); err != nil {
		return raw, false, nil // Validate already refused anything that is not a list
	}
	kept := []string{}
	if scope != r.acc.personal {
		seen := map[string]bool{}
		for _, id := range ids {
			if id == "" || seen[id] {
				continue
			}
			seen[id] = true
			ok, err := r.keepMention(scope, id)
			if err != nil {
				return nil, false, err
			}
			if ok {
				kept = append(kept, id)
			}
		}
	}
	out, _ := json.Marshal(kept)
	return out, !SameJSON(out, raw), nil
}

// fixedWindow is a per-key fixed-window counter (the same shape as the HTTP
// layer's limiter), used for comment creation.
type fixedWindow struct {
	mu     gosync.Mutex
	limit  int
	window time.Duration
	now    func() time.Time
	hits   map[string]*windowCount
}

type windowCount struct {
	start time.Time
	count int
}

func newFixedWindow(limit int, window time.Duration, now func() time.Time) *fixedWindow {
	return &fixedWindow{limit: limit, window: window, now: now, hits: map[string]*windowCount{}}
}

func (l *fixedWindow) allow(key string) bool {
	if l == nil || l.limit <= 0 {
		return true
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	if len(l.hits) > 10000 {
		for k, v := range l.hits {
			if now.Sub(v.start) > l.window {
				delete(l.hits, k)
			}
		}
	}
	w, ok := l.hits[key]
	if !ok || now.Sub(w.start) > l.window {
		l.hits[key] = &windowCount{start: now, count: 1}
		return true
	}
	w.count++
	return w.count <= l.limit
}

// SetCommentRateLimit replaces the per-account comment creation limit (limit <= 0
// disables it). Call it during wiring or in tests.
func (s *Service) SetCommentRateLimit(limit int, window time.Duration) {
	s.commentLimiter = newFixedWindow(limit, window, func() time.Time { return s.now() })
}

// emitMentions hands one notify.Mentioned event per account newly mentioned by
// a comment in a committed batch (design D2, task-assignment D4). Mentions in a
// personal scope were filtered to nothing at receipt; the author is never told.
func (s *Service) emitMentions(ctx context.Context, author string, at int64, changes []Change) {
	if len(s.sinks) == 0 {
		return
	}
	var actorName string
	actorLoaded := false
	for _, c := range changes {
		if c.Entity == "task" && strings.HasPrefix(c.ScopeID, "project:") && !IsAgentDevice(c.Origin) {
			s.emitNoteMentions(ctx, author, at, c)
			continue
		}
		if c.Entity != "comment" || !strings.HasPrefix(c.ScopeID, "project:") {
			continue
		}
		// Comments written by an AI assistant never notify anyone (mcp-write-tools
		// D9): an injected instruction cannot be used to spam other members.
		if IsAgentDevice(c.Origin) {
			continue
		}
		fc, ok := c.Fields["mentions"]
		if !ok {
			continue
		}
		if raw := s.rawField(ctx, c.ScopeID, "comment", c.EntityID, "deleted_at"); raw != "" && raw != "null" {
			continue
		}
		taskID := StringOf(json.RawMessage(s.rawField(ctx, c.ScopeID, "comment", c.EntityID, "task_id")))
		if taskID == "" {
			// A comment on a note's passage mentions nobody yet (note-passage-comments D4).
			continue
		}
		recipients, groupNames := s.newlyMentioned(ctx, c.ScopeID, author, fc)
		for _, id := range recipients {
			if !actorLoaded {
				actorName = s.userName(ctx, author)
				actorLoaded = true
			}
			e := notify.Mentioned{RecipientID: id, ActorID: author, ActorName: actorName, CommentID: c.EntityID, TaskID: taskID, At: at}
			e.GroupID, e.GroupName = groupNames(id)
			e.TaskTitle = s.stringField(ctx, c.ScopeID, "task", taskID, "title")
			e.ProjectID = strings.TrimPrefix(c.ScopeID, "project:")
			e.ProjectName = s.stringField(ctx, c.ScopeID, "project", e.ProjectID, "name")
			e.Excerpt = excerpt(s.stringField(ctx, c.ScopeID, "comment", c.EntityID, "body"), 140)
			s.sinks.Mentioned(ctx, e)
		}
	}
}

// newlyMentioned lists the accounts a mention change reaches that its previous
// value did not, never the author, each once (group-mentions D3); groupOf names
// the group through which an account was reached when it was not mentioned
// directly.
func (s *Service) newlyMentioned(ctx context.Context, scope, author string, fc FieldChange) (recipients []string, groupOf func(string) (string, string)) {
	var before, after []string
	_ = json.Unmarshal(fc.From, &before)
	_ = json.Unmarshal(fc.To, &after)
	had := map[string]bool{author: true}
	if len(before) > 0 {
		for _, id := range s.reach(ctx, scope, before).people {
			had[id] = true
		}
	}
	now := s.reach(ctx, scope, after)
	for _, id := range now.people {
		if !had[id] {
			had[id] = true
			recipients = append(recipients, id)
		}
	}
	names := map[string]string{}
	return recipients, func(id string) (string, string) {
		g := now.via[id]
		if g == "" {
			return "", ""
		}
		if _, ok := names[g]; !ok {
			names[g] = s.groupName(ctx, g)
		}
		return g, names[g]
	}
}

// emitNoteMentions notifies the accounts newly listed in a task's note_mentions
// (editor-everywhere D7): never an id the stored list already had, never the
// author, never for a deleted task. The value was filtered to members at receipt.
func (s *Service) emitNoteMentions(ctx context.Context, author string, at int64, c Change) {
	fc, ok := c.Fields["note_mentions"]
	if !ok {
		return
	}
	if raw := s.rawField(ctx, c.ScopeID, "task", c.EntityID, "deleted_at"); raw != "" && raw != "null" {
		return
	}
	recipients, groupNames := s.newlyMentioned(ctx, c.ScopeID, author, fc)
	actorName := ""
	for _, id := range recipients {
		if actorName == "" {
			actorName = s.userName(ctx, author)
		}
		e := notify.Mentioned{RecipientID: id, ActorID: author, ActorName: actorName, TaskID: c.EntityID, At: at, Source: "note"}
		e.GroupID, e.GroupName = groupNames(id)
		e.TaskTitle = s.stringField(ctx, c.ScopeID, "task", c.EntityID, "title")
		e.ProjectID = strings.TrimPrefix(c.ScopeID, "project:")
		e.ProjectName = s.stringField(ctx, c.ScopeID, "project", e.ProjectID, "name")
		e.Excerpt = excerpt(s.stringField(ctx, c.ScopeID, "task", c.EntityID, "description"), 140)
		s.sinks.Mentioned(ctx, e)
	}
}

// excerptScan bounds what excerpt reads of a text: only its start can show, and
// stripping a whole value of unclosed links takes a large part of a second.
const excerptScan = 4 * 1024

// excerpt is s as plain text on one line, at most n runes: Markdown signs are
// removed before the cut, so no half link is left. Ciphertext is not Markdown.
func excerpt(s string, n int) string {
	if !e2ee.IsCiphertext(s) {
		if len(s) > excerptScan {
			s = strings.ToValidUTF8(s[:excerptScan], "")
		}
		s = notesearch.StripMarkdown(s)
	}
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	r := []rune(s)
	return string(r[:n-1]) + "…"
}

// TaskComments returns the non-deleted comments of a task the user can see, in
// thread order: top-level comments by creation time, each followed by its replies
// in creation time (a reply to a reply belongs to the same thread). Replies whose
// thread starter was deleted keep their place. ErrNotFound when the user cannot
// see the task.
func (s *Service) TaskComments(ctx context.Context, userID, taskID string) ([]Entity, error) {
	acc, err := loadAccess(ctx, s.db, userID)
	if err != nil {
		return nil, err
	}
	scope, _, ok, err := locate(ctx, s.db, acc, "task", taskID)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, ErrNotFound
	}
	rows, err := s.db.QueryContext(ctx, `SELECT c.entity_id, c.field, c.value FROM scope_fields c
		WHERE c.scope_id = ? AND c.entity = 'comment' AND c.entity_id IN
		  (SELECT entity_id FROM scope_fields WHERE scope_id = ? AND entity = 'comment' AND field = 'task_id' AND value = ?)`,
		scope, scope, QuoteJSON(taskID))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	byID := map[string]Entity{}
	for rows.Next() {
		var id, field, value string
		if err := rows.Scan(&id, &field, &value); err != nil {
			return nil, err
		}
		e := byID[id]
		if e == nil {
			e = Entity{"id": json.RawMessage(QuoteJSON(id))}
			byID[id] = e
		}
		e[field] = json.RawMessage(value)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	all := make([]Entity, 0, len(byID))
	for _, e := range byID {
		all = append(all, e)
	}
	ordered := ThreadOrder(all)
	out := make([]Entity, 0, len(ordered))
	for _, e := range ordered {
		if !e.Deleted() {
			out = append(out, e)
		}
	}
	return out, nil
}

// ThreadOrder sorts comments into thread order (see TaskComments); it keeps
// deleted comments so callers decide how to show them. Mirrors threadOrder in
// web/src/lib/comments.ts.
func ThreadOrder(list []Entity) []Entity {
	byID := map[string]Entity{}
	for _, e := range list {
		byID[e.String("id")] = e
	}
	// root walks parent links to the thread starter; a missing parent, a parent
	// on another task or a cycle makes the comment its own root.
	root := func(e Entity) string {
		id := e.String("id")
		seen := map[string]bool{id: true}
		cur := e
		for {
			p := cur.String("parent_id")
			pe, ok := byID[p]
			if ok && seen[p] {
				return id // a cycle: the comment starts its own thread
			}
			if p == "" || !ok || pe.String("task_id") != e.String("task_id") {
				return cur.String("id")
			}
			seen[p] = true
			cur = pe
		}
	}
	less := func(a, b Entity) bool {
		if a.Number("created_at") != b.Number("created_at") {
			return a.Number("created_at") < b.Number("created_at")
		}
		return a.String("id") < b.String("id")
	}
	threads := map[string][]Entity{}
	var roots []Entity
	for _, e := range list {
		r := root(e)
		if r == e.String("id") {
			roots = append(roots, e)
		} else {
			threads[r] = append(threads[r], e)
		}
	}
	sort.Slice(roots, func(i, j int) bool { return less(roots[i], roots[j]) })
	out := make([]Entity, 0, len(list))
	for _, r := range roots {
		out = append(out, r)
		replies := threads[r.String("id")]
		sort.Slice(replies, func(i, j int) bool { return less(replies[i], replies[j]) })
		out = append(out, replies...)
	}
	return out
}
