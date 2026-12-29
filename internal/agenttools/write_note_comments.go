package agenttools

import (
	"context"
	"encoding/json"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Answering comment threads on notes (OpenSpec change agent-note-comments,
// D2 and D3): reply_to_note_thread replies in a thread, and
// resolve_note_threads resolves threads or opens them again. Both reach only
// the notes list_notes returns.

// MaxResolve bounds the threads one resolve_note_threads call names.
const MaxResolve = 50

func init() {
	register(tool{def: func(Caller) Definition {
		return writeDef("reply_to_note_thread", "Reply in a note comment thread",
			"Reply in a comment thread on a passage of a note (see list_note_comments). Comments written by an assistant never notify anyone.",
			object([]string{"note_id", "parent_id", "body"}, map[string]any{
				"note_id":   map[string]any{"type": "string", "description": "Standalone note id."},
				"parent_id": map[string]any{"type": "string", "description": "Id of the comment to reply to, on the same note: the thread's id or one of its comments."},
				"body":      map[string]any{"type": "string", "minLength": 1, "maxLength": 10000, "description": "Comment text (Markdown)."},
				"id":        chosenIDProp,
			}), false, false, []string{"body"}, true)
	}, plan: (*Registry).planNoteReply})
	register(tool{def: func(Caller) Definition {
		return writeDef("resolve_note_threads", "Resolve note comment threads",
			"Resolve comment threads on notes, or open them again (resolved false). ids are threads' ids from list_note_comments (their first comment). A resolved thread folds under Resolved in the app and its passage is no longer marked; a thread already in the asked state is left as it is.",
			object([]string{"ids"}, map[string]any{
				"ids":      map[string]any{"type": "array", "minItems": 1, "maxItems": MaxResolve, "items": map[string]any{"type": "string"}, "description": "Thread ids (the first comment of each thread)."},
				"resolved": map[string]any{"type": "boolean", "default": true, "description": "true (default) resolves, false opens again."},
			}), false, true, nil, false)
	}, plan: (*Registry).planResolveNoteThreads})
}

// noteComment reads a live comment of one of the given notes, or nil.
func (r *Registry) noteComment(ctx context.Context, c Caller, notes map[string]opsync.Entity, id string) (opsync.Entity, error) {
	e, err := r.get(ctx, c.UserID, "comment", id)
	if err != nil || e == nil || e.Deleted() {
		return nil, err
	}
	if _, ok := notes[e.String("note_id")]; !ok {
		return nil, nil
	}
	return e, nil
}

// planNoteReply is reply_to_note_thread: a reply in one of the note's
// threads, written like the app's commentOnNote, without a passage.
func (r *Registry) planNoteReply(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "note_id", "parent_id", "body", "id"); err != nil {
		return Plan{}, err
	}
	noteID, err := a.str("note_id")
	if err != nil || noteID == "" {
		return Plan{}, argErr("note_id: the note id is required")
	}
	body, _, err := a.contentText(c, "body", true, 10000)
	if err != nil {
		return Plan{}, err
	}
	_, notes, err := r.notesFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	if _, ok := notes[noteID]; !ok {
		return Plan{}, notFound("note", []string{noteID})
	}
	pid, err := a.str("parent_id")
	if err != nil {
		return Plan{}, err
	}
	if pid == "" {
		return Plan{}, argErr("parent_id: the id of the comment to reply to is required (see list_note_comments)")
	}
	parent, err := r.noteComment(ctx, c, notes, pid)
	if err != nil {
		return Plan{}, err
	}
	if parent == nil || parent.String("note_id") != noteID {
		return Plan{}, argErr("parent_id: must be a comment on the same note")
	}
	id, err := a.chosenID("")
	if err != nil {
		return Plan{}, err
	}
	chosen := map[string]bool{id: id != ""}
	if id == "" {
		id = ids.New()
	}
	// mentions stays empty: assistant comments never notify (design D9.3).
	patch := map[string]json.RawMessage{
		"note_id": raw(noteID), "author_id": raw(c.UserID), "body": raw(body), "parent_id": raw(pid),
		"mentions": raw([]string{}), "created_at": raw(stamp()), "edited_at": nullRaw, "deleted_at": nullRaw,
	}
	if err := checkPatch("", "comment", id, patch); err != nil {
		return Plan{}, err
	}
	cs := ChangeSet{{Entity: "comment", EntityID: id, Create: true, Patch: patch}}
	if err := r.claimIDs(ctx, c, cs, chosen); err != nil {
		return Plan{}, err
	}
	return Plan{Result: noteResult("reply_to_note_thread", []map[string]any{{"id": id, "status": "created", "note_id": noteID}}, 1), Changes: cs, Count: 1}, nil
}

func (r *Registry) planResolveNoteThreads(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "ids", "resolved"); err != nil {
		return Plan{}, err
	}
	list, err := a.idList("ids")
	if err != nil {
		return Plan{}, err
	}
	if len(list) > MaxResolve {
		return Plan{}, argErr("ids: at most 50 threads per call")
	}
	resolved := true
	if a.present("resolved") {
		if resolved, err = a.boolean("resolved"); err != nil {
			return Plan{}, err
		}
	}
	_, notes, err := r.notesFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	roots := make(map[string]opsync.Entity, len(list))
	var missing []string
	for _, id := range list {
		e, err := r.noteComment(ctx, c, notes, id)
		if err != nil {
			return Plan{}, err
		}
		// Only a thread's first comment carries resolved_at (note-passage-comments D3).
		if e == nil || e.String("parent_id") != "" {
			missing = append(missing, id)
			continue
		}
		roots[id] = e
	}
	if len(missing) > 0 {
		return Plan{}, notFound("comment thread", missing)
	}
	value := nullRaw
	status := "reopened"
	if resolved {
		value, status = raw(stamp()), "resolved"
	}
	var cs ChangeSet
	out := make([]map[string]any, 0, len(list))
	for _, id := range list {
		e := roots[id]
		if (e.Number("resolved_at") > 0) == resolved {
			out = append(out, map[string]any{"id": id, "status": "unchanged"})
			continue
		}
		patch := map[string]json.RawMessage{"resolved_at": value}
		cs = append(cs, Change{Entity: "comment", EntityID: id, Patch: patch, Base: base(e, patch)})
		out = append(out, map[string]any{"id": id, "status": status})
	}
	return Plan{Result: noteResult("resolve_note_threads", out, len(cs)), Changes: cs, Count: len(cs)}, nil
}
