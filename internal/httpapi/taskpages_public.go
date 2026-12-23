package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"os"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/blobs"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/notify"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The public task page routes (OpenSpec `task-pages`). They never authenticate:
// a session cookie is ignored, nothing sets a cookie, every unusable page
// answers one uniform 404 page_invalid, and a guest's writes are ops by the
// publisher from the device page:<page-id> (design D5).

// noStoreWriter keeps Cache-Control: no-store on a response whose handler sets
// its own caching (the static file server).
type noStoreWriter struct{ http.ResponseWriter }

func (w noStoreWriter) WriteHeader(code int) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Del("CDN-Cache-Control")
	w.ResponseWriter.WriteHeader(code)
}

func (w noStoreWriter) Write(b []byte) (int, error) {
	if w.Header().Get("Cache-Control") != "no-store" {
		w.WriteHeader(http.StatusOK)
	}
	return w.ResponseWriter.Write(b)
}

// resolvedPage is a usable page with the task as its publisher sees it.
type resolvedPage struct {
	page      *auth.ResolvedTaskPage
	tp        opsync.TaskPage
	encrypted bool
}

// request reports whether the page is served as a desk request's page
// (desk-forms D6): a page published as one always is, whatever its task's
// state now, and so is any page of a task with a requester (fail closed).
func (rp resolvedPage) request() bool {
	return rp.page.IsRequestPage || opsync.IsRequest(rp.tp.Task)
}

// lookupPage runs the limits and checks every public page route shares, task
// and note pages alike (lifecycle requirement): the client address limits, the
// secret (unknown ones charged to the sign-in limiter), the page's own limit
// and the publisher's account. On failure it has answered and returns ok=false.
func (s *Server) lookupPage(w http.ResponseWriter, r *http.Request, perPage *rateLimiter) (*auth.ResolvedTaskPage, bool) {
	publicHeaders(w)
	ip := clientIP(r)
	if !s.pages.addr.allow(ip) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many requests, try again in a minute")
		return nil, false
	}
	// An address that used up its guesses learns nothing, not even from a right one.
	if s.limiter.blocked(ip) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, try again later")
		return nil, false
	}
	p, err := s.auth.LookupTaskPage(r.Context(), r.PathValue("secret"))
	if errors.Is(err, auth.ErrTaskPageInvalid) {
		// Guessing pages costs as much as guessing passwords: the sign-in limiter.
		if !s.limiter.allow(ip) {
			writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, try again later")
			return nil, false
		}
		writeError(w, http.StatusNotFound, "page_invalid", auth.ErrTaskPageInvalid.Error())
		return nil, false
	}
	if err != nil {
		s.internal(w, err)
		return nil, false
	}
	if !perPage.allow(p.ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this page is used too often, try again later")
		return nil, false
	}
	if p.PublisherDeactivated {
		writeError(w, http.StatusNotFound, "page_invalid", auth.ErrTaskPageInvalid.Error())
		return nil, false
	}
	return p, true
}

// resolveTaskPage is lookupPage and the task half of the use-time checks. A note
// page reaching a route only task pages have (replies, ticks) is read-only.
func (s *Server) resolveTaskPage(w http.ResponseWriter, r *http.Request, perPage *rateLimiter) (resolvedPage, bool) {
	p, ok := s.lookupPage(w, r, perPage)
	if !ok {
		return resolvedPage{}, false
	}
	if p.Kind == "note" {
		writeError(w, http.StatusForbidden, "forbidden", "this page can only be read")
		return resolvedPage{}, false
	}
	return s.resolveTask(w, r, p)
}

// resolveTask runs the task half of the use-time checks on a page lookupPage found.
func (s *Server) resolveTask(w http.ResponseWriter, r *http.Request, p *auth.ResolvedTaskPage) (resolvedPage, bool) {
	ctx := r.Context()
	invalid := func() (resolvedPage, bool) {
		writeError(w, http.StatusNotFound, "page_invalid", auth.ErrTaskPageInvalid.Error())
		return resolvedPage{}, false
	}
	tp, ok, err := s.sync.TaskPageData(ctx, p.UserID, p.TaskID)
	if err != nil {
		s.internal(w, err)
		return resolvedPage{}, false
	}
	if !ok || tp.ProjectArchived || (tp.Role != opsync.RoleOwner && tp.Role != opsync.RoleAdmin) {
		return invalid()
	}
	encrypted, err := s.pageEncrypted(ctx, p.UserID, tp)
	if err != nil {
		s.internal(w, err)
		return resolvedPage{}, false
	}
	switch {
	case encrypted && len(p.Snapshot) == 0:
		// Unavailable until the publisher's device uploads a snapshot.
		return invalid()
	case !encrypted && p.Encrypted:
		// The task left the encrypted scope: the snapshot and key are dropped.
		if err := s.auth.DropTaskPageSnapshot(ctx, p.ID); err != nil {
			s.internal(w, err)
			return resolvedPage{}, false
		}
		p.Snapshot, p.WrappedKey = nil, nil
	}
	// A request is served live only (desk-forms D6): the server must filter its
	// comments, which it can't do in a snapshot.
	if encrypted && (p.IsRequestPage || opsync.IsRequest(tp.Task)) {
		return invalid()
	}
	if err := s.auth.TouchTaskPage(ctx, p.ID); err != nil {
		s.log.Warn("task page last open", "err", err)
	}
	return resolvedPage{page: p, tp: tp, encrypted: encrypted}, true
}

// pageTaskFields are the fields of the task a page shows (design: "What a task
// page shows"); nothing else is copied, so a field added later stays private.
var pageTaskFields = []string{"title", "description", "due", "deadline", "completed_at"}

func (s *Server) handleTaskPage(w http.ResponseWriter, r *http.Request) {
	found, ok := s.lookupPage(w, r, s.pages.read)
	if !ok {
		return
	}
	if found.Kind == "note" {
		s.serveNotePage(w, r, found)
		return
	}
	rp, ok := s.resolveTask(w, r, found)
	if !ok {
		return
	}
	p := rp.page
	out := map[string]any{"kind": "task", "rights": p.Rights, "serverTime": s.now().UnixMilli(), "label": p.Label}
	if rp.encrypted {
		out["mode"] = "encrypted"
		out["snapshot"] = string(p.Snapshot)
		out["snapshotAt"] = p.SnapshotAt
		writeJSON(w, http.StatusOK, out)
		return
	}
	out["mode"] = "live"
	out["id"] = p.TaskID
	t := rp.tp.Task
	for _, f := range pageTaskFields {
		out[f] = rawOrNull(t[f])
	}
	// A request page (desk-forms D6) shows its status and the requester's name
	// for their replies, never their address; the team's subtasks, files,
	// links and place stay internal.
	request := rp.request()
	subtasks := make([]map[string]any, 0, len(rp.tp.Subtasks))
	links, files := []map[string]any{}, []map[string]any{}
	if !request {
		for _, st := range rp.tp.Subtasks {
			subtasks = append(subtasks, map[string]any{"id": idOf(st["id"]), "title": rawOrNull(st["title"]),
				"completed_at": rawOrNull(st["completed_at"]), "depth": rawOrNull(st["depth"])})
		}
		for _, a := range rp.tp.Attachments {
			if u := idOf(a["url"]); u != "" {
				links = append(links, map[string]any{"id": idOf(a["id"]), "name": idOf(a["name"]), "url": u})
			} else if string(a["encrypted"]) != "true" && !isNullish(a["uploaded_at"]) {
				files = append(files, map[string]any{"id": idOf(a["id"]), "name": idOf(a["name"]), "size": rawOrNull(a["size"])})
			}
		}
	}
	out["subtasks"] = subtasks
	out["links"], out["files"] = links, files
	out["location"] = nil
	if p.IncludeMap && !request && !isNullish(t["location"]) && s.mapRoutes.Available(r.Context()) {
		out["location"] = t["location"]
	}
	out["comments"] = s.pageComments(r, rp)
	if request {
		q, _ := opsync.DecodeRequester(t["requester"])
		out["request"] = map[string]any{"status": requestStatus(t), "requesterName": q.Name}
	}
	writeJSON(w, http.StatusOK, out)
}

// requestStatus is a request's status as the requester reads it: an empty or
// unknown value reads as open (desk-forms D2).
func requestStatus(t opsync.Entity) string {
	v := idOf(t["request_status"])
	if slices.Contains(opsync.RequestStatuses, v) {
		return v
	}
	return opsync.RequestOpen
}

// pageComments are the task's comments written since the page was published,
// with the member's display name or the guest's typed name.
func (s *Server) pageComments(r *http.Request, rp resolvedPage) []map[string]any {
	var authors []string
	for _, c := range rp.tp.Comments {
		authors = append(authors, idOf(c["author_id"]))
	}
	names := s.sync.UserNames(r.Context(), authors)
	out := []map[string]any{}
	// A request page shows its public replies, whenever they were written, and
	// never an internal note (desk-forms D6).
	request := rp.request()
	for _, c := range rp.tp.Comments {
		var created int64
		_ = json.Unmarshal(c["created_at"], &created)
		if request {
			if idOf(c["visibility"]) != opsync.CommentPublic {
				continue
			}
		} else if created < rp.page.PublishedAt {
			continue
		}
		item := map[string]any{"id": idOf(c["id"]), "body": rawOrNull(c["body"]), "createdAt": created}
		if g := idOf(c["guest_name"]); g != "" {
			item["name"], item["guest"] = g, true
		} else {
			item["name"], item["guest"] = names[idOf(c["author_id"])], false
		}
		out = append(out, item)
	}
	return out
}

func rawOrNull(v json.RawMessage) json.RawMessage {
	if len(v) == 0 {
		return json.RawMessage("null")
	}
	return v
}

// handleTaskPageReply turns a guest's reply into a comment (live page) or keeps
// it as ciphertext for the publisher's devices (encrypted page, design D4).
func (s *Server) handleTaskPageReply(w http.ResponseWriter, r *http.Request) {
	rp, ok := s.resolveTaskPage(w, r, s.pages.read)
	if !ok {
		return
	}
	p := rp.page
	if p.Rights == "view" {
		writeError(w, http.StatusForbidden, "forbidden", "this page can only be read")
		return
	}
	var in struct {
		Name       string `json:"name"`
		Body       string `json:"body"`
		Ciphertext string `json:"ciphertext"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	ctx := r.Context()
	if rp.encrypted {
		if in.Ciphertext == "" || len(in.Ciphertext) > auth.MaxTaskPageReply || in.Body != "" || in.Name != "" {
			writeError(w, http.StatusBadRequest, "invalid_input", "ciphertext: an encrypted page takes only the encrypted reply, at most 16 KB")
			return
		}
		if !s.pages.reply.allow(p.ID) {
			writeError(w, http.StatusTooManyRequests, "rate_limited", "this page received too many replies, try again later")
			return
		}
		id, err := s.auth.AddTaskPageReply(ctx, p.ID, in.Ciphertext)
		if err != nil {
			s.internal(w, err)
			return
		}
		s.sync.EmitPageActivity(ctx, notify.PageEvent{Kind: notify.KindPageReplied, PublisherID: p.UserID, PageID: p.ID, TaskID: p.TaskID,
			Encrypted: true, At: s.now().UnixMilli()})
		writeJSON(w, http.StatusCreated, map[string]any{"id": id, "pending": true})
		return
	}
	name, okName := guestName(in.Name)
	request := rp.request()
	if q, ok := opsync.DecodeRequester(rp.tp.Task["requester"]); request && ok {
		// The requester answers under their own name, never a typed one (D6).
		name, okName = guestName(q.Name)
	}
	body := strings.TrimSpace(in.Body)
	switch {
	case !okName:
		writeError(w, http.StatusBadRequest, "invalid_input", "name: 1 to 40 characters on one line")
		return
	case body == "" || utf8.RuneCountInString(body) > 4000:
		writeError(w, http.StatusBadRequest, "invalid_input", "body: 1 to 4000 characters")
		return
	}
	if !s.pages.reply.allow(p.ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this page received too many replies, try again later")
		return
	}
	id := ids.New()
	now := s.now().UnixMilli()
	ts := s.opTS()
	fields := map[string]json.RawMessage{
		"task_id": mustJSON(p.TaskID), "author_id": mustJSON(p.UserID), "body": mustJSON(body), "parent_id": json.RawMessage("null"),
		"mentions": json.RawMessage("[]"), "created_at": mustJSON(now), "edited_at": json.RawMessage("null"), "deleted_at": json.RawMessage("null"),
		"guest_name": mustJSON(name), "page_id": mustJSON(p.ID),
	}
	device := opsync.PageDevice(p.ID)
	if request {
		// The requester's reply is public (desk-forms D6).
		fields["visibility"] = mustJSON(opsync.CommentPublic)
	}
	ops := deviceOps("comment", id, fields, ts, device)
	if request {
		// It moves a request waiting on them, or resolved in the last 14 days,
		// back to open (desk-forms D2).
		ops = append(ops, requestReopenOps(rp.tp.Task, s.now(), ts, device)...)
	}
	if _, err := s.applyAs(ctx, p.UserID, device, ops); err != nil {
		var rej *opsync.RejectedError
		if errors.As(err, &rej) && rej.Reason == opsync.ReasonRateLimited {
			writeError(w, http.StatusTooManyRequests, "rate_limited", "too many comments on this task, try again in a minute")
			return
		}
		s.log.Error("task page reply refused", "page", p.ID, "err", err)
		s.internal(w, err)
		return
	}
	if err := s.auth.RecordTaskPageAction(ctx, p.ID, ts, name, true); err != nil {
		s.log.Warn("task page action", "err", err)
	}
	var title string
	_ = json.Unmarshal(rp.tp.Task["title"], &title)
	s.sync.EmitPageActivity(ctx, notify.PageEvent{Kind: notify.KindPageReplied, PublisherID: p.UserID, PageID: p.ID, TaskID: p.TaskID,
		TaskTitle: title, GuestName: name, At: now})
	writeJSON(w, http.StatusCreated, map[string]any{"id": id, "name": name, "guest": true, "body": body, "createdAt": now})
}

// PageReopenWindow is how long after completion a guest may reopen a task.
const PageReopenWindow = 24 * time.Hour

// handleTaskPageTick completes or reopens the published task or one of its
// subtasks, as ops by the publisher from the device page:<page-id>.
func (s *Server) handleTaskPageTick(w http.ResponseWriter, r *http.Request) {
	rp, ok := s.resolveTaskPage(w, r, s.pages.tick)
	if !ok {
		return
	}
	p := rp.page
	if p.Rights != "tick" || rp.request() {
		writeError(w, http.StatusForbidden, "forbidden", "this page does not allow ticking")
		return
	}
	var in struct {
		TaskID    string `json:"taskId"`
		Completed *bool  `json:"completed"`
		Name      string `json:"name"`
	}
	if err := readJSON(r, &in); err != nil || in.TaskID == "" || in.Completed == nil {
		badBodyWith(w, err, "invalid_input", "taskId and completed are required")
		return
	}
	name, okName := guestName(in.Name)
	if !okName && !rp.encrypted {
		writeError(w, http.StatusBadRequest, "invalid_input", "name: 1 to 40 characters on one line")
		return
	}
	if rp.encrypted {
		name = "" // the name is content; an encrypted page keeps none on the server
	}
	task := rp.tp.Task
	if in.TaskID != p.TaskID {
		task = nil
		for _, st := range rp.tp.Subtasks {
			if idOf(st["id"]) == in.TaskID {
				task = st
			}
		}
	}
	if task == nil {
		writeError(w, http.StatusNotFound, "not_found", "no such task on this page")
		return
	}
	now := s.now()
	if !*in.Completed {
		var done int64
		_ = json.Unmarshal(task["completed_at"], &done)
		if done > 0 && now.Sub(time.UnixMilli(done)) > PageReopenWindow {
			writeError(w, http.StatusForbidden, "forbidden", "a task completed more than 24 hours ago cannot be reopened from the page")
			return
		}
	}
	s.applyPageTick(w, r, rp, task, *in.Completed, name, now)
}

func (s *Server) applyPageTick(w http.ResponseWriter, r *http.Request, rp resolvedPage, task opsync.Entity, completed bool, name string, now time.Time) {
	ctx := r.Context()
	p := rp.page
	taskID := idOf(task["id"])
	// A guest completed it: completed_by stays null, as for a public link.
	body := map[string]json.RawMessage{"completed_at": json.RawMessage("null"), "completed_by": json.RawMessage("null")}
	if completed {
		body["completed_at"] = mustJSON(now.UnixMilli())
	}
	ts := s.opTS()
	device := opsync.PageDevice(p.ID)
	var ops []opsync.Op
	if completed {
		recordID, record, ok, err := s.recurringCompletion(ctx, p.UserID, taskID, body, task, s.seriesToday(ctx, p.UserID))
		if err != nil {
			s.internal(w, err)
			return
		}
		if ok {
			ops = append(ops, deviceOps("task", recordID, record, ts, device)...)
			// A recurring checklist starts again (recurring-checklists D1).
			reopen, err := s.sync.SubtasksToReopen(ctx, p.UserID, taskID, task)
			if err != nil {
				s.internal(w, err)
				return
			}
			for _, kid := range reopen {
				ops = append(ops, deviceOps("task", kid, map[string]json.RawMessage{"completed_at": json.RawMessage("null")}, ts, device)...)
			}
		} else {
			// Its open subtasks complete with it unless the owner keeps them (keep-open-subtasks D4).
			kids, err := s.sync.CompletionCascade(ctx, p.UserID, taskID, body, task)
			if err != nil {
				s.internal(w, err)
				return
			}
			for _, kid := range kids {
				ops = append(ops, deviceOps("task", kid, map[string]json.RawMessage{"completed_at": body["completed_at"], "completed_by": body["completed_by"]}, ts, device)...)
			}
		}
	}
	ops = append(ops, deviceOps("task", taskID, body, ts, device)...)
	if _, err := s.applyAs(ctx, p.UserID, device, ops); err != nil {
		s.log.Error("task page tick refused", "page", p.ID, "err", err)
		s.internal(w, err)
		return
	}
	if err := s.auth.RecordTaskPageAction(ctx, p.ID, ts, name, false); err != nil {
		s.log.Warn("task page action", "err", err)
	}
	if taskID == p.TaskID {
		var title string
		if !rp.encrypted {
			_ = json.Unmarshal(rp.tp.Task["title"], &title)
		}
		s.sync.EmitPageActivity(ctx, notify.PageEvent{Kind: notify.KindPageCompleted, PublisherID: p.UserID, PageID: p.ID, TaskID: p.TaskID,
			TaskTitle: title, GuestName: name, Completed: completed, Encrypted: rp.encrypted, At: now.UnixMilli()})
	}
	got, err := s.sync.Get(ctx, p.UserID, "task", taskID)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"taskId": taskID, "completed_at": rawOrNull(got["completed_at"])})
}

// handleTaskPageFile downloads a file attached to a live page's task, always as
// a download, never rendered.
func (s *Server) handleTaskPageFile(w http.ResponseWriter, r *http.Request) {
	found, ok := s.lookupPage(w, r, s.pages.read)
	if !ok {
		return
	}
	if found.Kind == "note" {
		s.serveNotePageFile(w, r, found)
		return
	}
	rp, ok := s.resolveTask(w, r, found)
	if !ok {
		return
	}
	attachments := rp.tp.Attachments
	if rp.request() {
		attachments = nil // a request's files stay internal (desk-forms D6)
	}
	a, f, info, ok := s.openPageFile(w, r, attachments, rp.encrypted)
	if !ok {
		return
	}
	defer f.Close()
	h := w.Header()
	h.Set("Content-Type", "application/octet-stream")
	h.Set("Content-Disposition", "attachment; filename*=UTF-8''"+url.PathEscape(idOf(a["name"])))
	h.Set("Content-Security-Policy", "default-src 'none'; sandbox")
	h.Set("X-Content-Type-Options", "nosniff")
	http.ServeContent(w, r, "", info.ModTime(), f)
}

// pageMap answers a page's map request after the checks of every page route
// (lookupPage, resolveTask): a usable live task page that shows its map, of a
// task with a place, on a server with maps on.
func (s *Server) pageMap(w http.ResponseWriter, r *http.Request) bool {
	p, ok := s.lookupPage(w, r, s.pages.maps)
	if !ok {
		return false
	}
	if p.Kind == "note" || !p.IncludeMap || p.IsRequestPage || !s.mapRoutes.Available(r.Context()) {
		writeError(w, http.StatusNotFound, "page_invalid", auth.ErrTaskPageInvalid.Error())
		return false
	}
	rp, ok := s.resolveTask(w, r, p)
	if !ok {
		return false
	}
	// A request's place stays internal (desk-forms D6); an encrypted task's
	// location is ciphertext here, set or not like any other.
	if rp.request() || isNullish(rp.tp.Task["location"]) {
		writeError(w, http.StatusNotFound, "page_invalid", auth.ErrTaskPageInvalid.Error())
		return false
	}
	return true
}

func pageMapBody(w http.ResponseWriter, body []byte, contentType string) {
	w.Header().Set("Content-Type", contentType)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(body)
}

func (s *Server) handleTaskPageMapStyle(w http.ResponseWriter, r *http.Request) {
	if !s.pageMap(w, r) {
		return
	}
	body, err := s.maps.Style(r.Context())
	if err != nil {
		s.mapRoutes.Error(w, err)
		return
	}
	// The style points at the signed-in proxy; a guest uses the page's own.
	prefix := "/api/v1/pages/" + r.PathValue("secret") + "/maps/"
	pageMapBody(w, bytes.ReplaceAll(body, []byte("/api/v1/maps/"), []byte(prefix)), "application/json")
}

func (s *Server) handleTaskPageMapTile(w http.ResponseWriter, r *http.Request) {
	if !s.pageMap(w, r) {
		return
	}
	z, errZ := strconv.Atoi(r.PathValue("z"))
	x, errX := strconv.Atoi(r.PathValue("x"))
	y, errY := strconv.Atoi(strings.TrimSuffix(r.PathValue("y"), ".pbf"))
	if errZ != nil || errX != nil || errY != nil {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	body, _, err := s.maps.Tile(r.Context(), z, x, y)
	if err != nil {
		s.mapRoutes.Error(w, err)
		return
	}
	pageMapBody(w, body, "application/x-protobuf")
}

func (s *Server) handleTaskPageMapGlyphs(w http.ResponseWriter, r *http.Request) {
	if !s.pageMap(w, r) {
		return
	}
	body, _, err := s.maps.Glyphs(r.Context(), r.PathValue("fontstack"), strings.TrimSuffix(r.PathValue("range"), ".pbf"))
	if err != nil {
		s.mapRoutes.Error(w, err)
		return
	}
	pageMapBody(w, body, "application/x-protobuf")
}

func (s *Server) handleTaskPageMapSprite(w http.ResponseWriter, r *http.Request) {
	if !s.pageMap(w, r) {
		return
	}
	file := r.PathValue("file")
	body, _, err := s.maps.Sprite(r.Context(), file)
	if err != nil {
		s.mapRoutes.Error(w, err)
		return
	}
	ct := "application/json"
	if strings.HasSuffix(file, ".png") {
		ct = "image/png"
	}
	pageMapBody(w, body, ct)
}

// openPageFile opens the file a public page names in its fileId path value: an uploaded,
// unencrypted attachment stored on this server, of a page whose item is not encrypted.
// It answers 404 otherwise; the caller closes the file.
func (s *Server) openPageFile(w http.ResponseWriter, r *http.Request, attachments []opsync.Entity, encrypted bool) (opsync.Entity, *os.File, os.FileInfo, bool) {
	var a opsync.Entity
	if !encrypted {
		for _, x := range attachments {
			if idOf(x["id"]) == r.PathValue("fileId") && string(x["encrypted"]) != "true" && isNullish(x["url"]) {
				a = x
			}
		}
	}
	if a == nil || isNullish(a["uploaded_at"]) || s.blobs == nil {
		writeError(w, http.StatusNotFound, "not_found", "no such file on this page")
		return nil, nil, nil, false
	}
	f, info, err := s.blobs.Open(storedFile(a))
	if errors.Is(err, blobs.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "the file is not on this server")
		return nil, nil, nil, false
	}
	if err != nil {
		s.internal(w, err)
		return nil, nil, nil, false
	}
	return a, f, info, true
}
