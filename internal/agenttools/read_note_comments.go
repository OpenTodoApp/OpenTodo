package agenttools

import (
	"context"
	"encoding/json"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Comment threads on passages of standalone notes (OpenSpec change
// agent-note-comments, D1). A thread is its first comment, which keeps the
// passage (anchor) and resolved_at, and the replies under it
// (note-passage-comments D1). Notes are those list_notes returns, so a project
// kept away from assistants, a workspace the token does not reach and a
// trashed note give nothing.

var noteThreadStatusProp = map[string]any{"type": "string", "enum": []string{"open", "resolved", "all"}, "default": "open",
	"description": "Which threads: open (default), resolved or all."}

func init() {
	register(tool{
		def: readDef("list_note_comments", "List note comments",
			"List the comment threads people started on passages of shared standalone notes: of one note (note_id) or of every note you can read, newest activity first. Each thread has the passage it is about (quote, with the words before and after it), whether it is resolved, last_by_you (the last comment is yours, so it is not waiting for you) and its comments in order. Reply with reply_to_note_thread and close it with resolve_note_threads. Paged: pass next_cursor back as cursor.",
			object(nil, map[string]any{
				"note_id": map[string]any{"type": "string", "description": "Only this standalone note's threads (see list_notes); omit for every note."},
				"status":  noteThreadStatusProp,
				"limit":   map[string]any{"type": "integer", "minimum": 1, "maximum": MaxItems, "description": "Maximum number of threads to return (default and maximum 200)."},
				"cursor":  cursorProp,
			})),
		read: (*Registry).listNoteComments,
	})
}

// threadText is a thread's user-written content: its note's title and the
// passage, parsed when the server can read it, else the anchor as stored.
type threadText struct {
	NoteTitle string  `json:"note_title"`
	Quote     *string `json:"quote,omitempty"`
	Before    *string `json:"before,omitempty"`
	After     *string `json:"after,omitempty"`
	Anchor    *string `json:"anchor,omitempty"`
}

type threadOut struct {
	ID         string       `json:"id"`
	NoteID     string       `json:"note_id"`
	Untrusted  threadText   `json:"untrusted_text"`
	Resolved   bool         `json:"resolved"`
	ResolvedAt *string      `json:"resolved_at"`
	LastAt     *string      `json:"last_comment_at"`
	LastByYou  bool         `json:"last_by_you"`
	Comments   []commentOut `json:"comments"`
	// Omitted counts the comments left out between the first one and the
	// newest MaxThreadComments-1 (agent-note-comments D8).
	Omitted int `json:"omitted_comments,omitempty"`
}

// MaxThreadComments bounds the comments one thread lists.
const MaxThreadComments = 50

// noteThread is one thread on a note: its first comment and the live comments
// in thread order, the first one included.
type noteThread struct {
	root     opsync.Entity
	comments []opsync.Entity
}

// noteThreads groups the live comments of the given notes into threads, by
// note. A reply whose parent is missing or on another note starts a thread of
// its own, as ThreadOrder places it; such a "thread" has no passage.
func (r *Registry) noteThreads(ctx context.Context, userID string, notes map[string]opsync.Entity) (map[string][]noteThread, error) {
	all, err := r.list(ctx, userID, "comment", false)
	if err != nil {
		return nil, err
	}
	byNote := map[string][]opsync.Entity{}
	for _, c := range all {
		nid := c.String("note_id")
		if nid == "" || c.Deleted() {
			continue
		}
		if _, ok := notes[nid]; ok {
			byNote[nid] = append(byNote[nid], c)
		}
	}
	out := map[string][]noteThread{}
	for nid, list := range byNote {
		// ThreadOrder follows parents on the same task_id; every comment of
		// one note has none, so parents on the same note are followed.
		byID := make(map[string]opsync.Entity, len(list))
		for _, e := range list {
			byID[e.String("id")] = e
		}
		var threads []noteThread
		index := map[string]int{}
		for _, c := range opsync.ThreadOrder(list) {
			root := rootOf(c, byID)
			i, ok := index[root]
			if !ok {
				i = len(threads)
				index[root] = i
				threads = append(threads, noteThread{})
			}
			if c.String("id") == root {
				threads[i].root = c
			}
			threads[i].comments = append(threads[i].comments, c)
		}
		for _, t := range threads {
			if t.root != nil {
				out[nid] = append(out[nid], t)
			}
		}
	}
	return out, nil
}

// rootOf walks parent links among one note's comments to the thread's first
// comment; a missing parent or a cycle makes the comment its own root.
func rootOf(c opsync.Entity, byID map[string]opsync.Entity) string {
	cur := c
	seen := map[string]bool{c.String("id"): true}
	for {
		p := cur.String("parent_id")
		pe, ok := byID[p]
		if p == "" || !ok || seen[p] {
			return cur.String("id")
		}
		seen[p] = true
		cur = pe
	}
}

// passageOf reads a first comment's anchor into the thread's text.
func passageOf(root opsync.Entity, into *threadText) {
	stored := rawStr(root, "anchor")
	if stored == "" {
		return
	}
	var a struct {
		Quote  *string `json:"quote"`
		Before string  `json:"before"`
		After  string  `json:"after"`
	}
	if json.Unmarshal([]byte(stored), &a) != nil || a.Quote == nil {
		// Ciphertext (shown as the placeholder), a relay marker the device
		// replaces by the decrypted JSON, or a value the app wrote otherwise.
		v := str(root, "anchor")
		into.Anchor = &v
		return
	}
	into.Quote, into.Before, into.After = a.Quote, &a.Before, &a.After
}

func (r *Registry) listNoteComments(ctx context.Context, userID string, a args) (map[string]any, error) {
	if err := a.only("", "note_id", "status", "limit", "cursor"); err != nil {
		return nil, err
	}
	noteID, err := a.str("note_id")
	if err != nil {
		return nil, err
	}
	status, err := a.str("status")
	if err != nil {
		return nil, err
	}
	switch status {
	case "":
		status = "open"
	case "open", "resolved", "all":
	default:
		return nil, argErr("status: must be open, resolved or all")
	}
	limit, err := a.limit()
	if err != nil {
		return nil, err
	}
	cursor, err := a.str("cursor")
	if err != nil {
		return nil, err
	}
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	live, err := r.liveNotes(ctx, userID, snap)
	if err != nil {
		return nil, err
	}
	notes := map[string]opsync.Entity{}
	for _, n := range live {
		if noteID == "" || n.String("id") == noteID {
			notes[n.String("id")] = n
		}
	}
	if noteID != "" && len(notes) == 0 {
		return nil, ErrNoteNotFound
	}
	byNote, err := r.noteThreads(ctx, userID, notes)
	if err != nil {
		return nil, err
	}
	items := []keyed[threadOut]{}
	for nid, threads := range byNote {
		title := str(notes[nid], "title")
		if title == "" {
			title = UntitledNote
		}
		for _, t := range threads {
			resolved := t.root.Number("resolved_at") > 0
			if (status == "open" && resolved) || (status == "resolved" && !resolved) {
				continue
			}
			o := threadOut{ID: t.root.String("id"), NoteID: nid, Untrusted: threadText{NoteTitle: title}, Resolved: resolved,
				ResolvedAt: isoTime(t.root.Number("resolved_at")), Comments: []commentOut{}}
			passageOf(t.root, &o.Untrusted)
			var last opsync.Entity
			shown := t.comments
			if n := len(shown); n > MaxThreadComments {
				o.Omitted = n - MaxThreadComments
				shown = append([]opsync.Entity{shown[0]}, shown[n-MaxThreadComments+1:]...)
			}
			for _, c := range t.comments {
				if last == nil || c.Number("created_at") >= last.Number("created_at") {
					last = c
				}
			}
			for _, c := range shown {
				aid := c.String("author_id")
				o.Comments = append(o.Comments, commentOut{ID: c.String("id"), ParentID: strPtr(c, "parent_id"), AuthorID: aid, AuthorIsYou: aid == userID,
					Untrusted: commentText{Body: str(c, "body"), Author: snap.people[aid]}, CreatedAt: isoTime(c.Number("created_at")), EditedAt: isoTime(c.Number("edited_at"))})
			}
			o.LastAt = isoTime(last.Number("created_at"))
			o.LastByYou = last.String("author_id") == userID
			items = append(items, keyed[threadOut]{key: sortableFloat(-last.Number("created_at")), id: o.ID, v: o})
		}
	}
	list, next, err := page(items, cursor, limit)
	if err != nil {
		return nil, err
	}
	out := map[string]any{"threads": list, "server_time": r.serverTime()}
	if next != "" {
		out["next_cursor"] = next
	}
	return out, nil
}
