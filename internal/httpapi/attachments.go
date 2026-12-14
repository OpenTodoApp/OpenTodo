package httpapi

// Attachments (OpenSpec change attachments, design D3–D6): metadata is an op-log
// entity like a comment; the bytes are immutable files in internal/blobs, moved
// with these routes and never through /api/v1/sync. A device creates the row
// first (offline included) and uploads the bytes afterwards; the server writes
// uploaded_at itself (device "server") once the file is stored and verified.

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/blobs"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/origin"
	"github.com/OpenTodoApp/opentodo/internal/settings"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// inlineTypes are the media types served inline (design D6); everything else is
// served as application/octet-stream with disposition attachment. SVG is left
// out on purpose (scripts and external references); it still works in <img>.
var inlineTypes = map[string]bool{
	"image/png": true, "image/jpeg": true, "image/gif": true, "image/webp": true, "image/avif": true,
	"application/pdf": true, "text/plain": true,
}

// mediaSubtype is an audio or video subtype served inline: one plain token, so
// a stored type such as "video/x,text/html" never reaches a browser that reads
// the last entry of a list.
var mediaSubtype = regexp.MustCompile(`^(audio|video)/[a-z0-9][a-z0-9.+-]*$`)

// inlineType is the Content-Type to serve mt inline with, and whether it is
// served inline at all: mt must parse as one media type, and only the parsed
// type is sent (with its charset for text/plain).
func inlineType(mt string) (string, bool) {
	base, params, err := mime.ParseMediaType(mt)
	if err != nil || !(inlineTypes[base] || mediaSubtype.MatchString(base)) {
		return "", false
	}
	if cs := params["charset"]; base == "text/plain" && cs != "" {
		if typ := mime.FormatMediaType(base, map[string]string{"charset": cs}); typ != "" {
			return typ, true
		}
	}
	return base, true
}

// registerAttachmentRoutes mounts the routes (services.Build wires the blob
// store into sync and imports).
func (s *Server) registerAttachmentRoutes(mux *routes) {
	mux.handle("GET /api/v1/settings/attachments", signedIn.DemoDenied(), s.handleGetAttachmentSettings)
	mux.handle("PUT /api/v1/settings/attachments", ownerOnly("manage the attachment settings").DemoDenied(), s.handlePutAttachmentSettings)
	mux.handle("GET /api/v1/tasks/{id}/attachments", signedIn.DemoDenied(), s.handleListAttachments)
	mux.handle("POST /api/v1/tasks/{id}/attachments", signedIn.DemoDenied(), s.handleCreateAttachment)
	// A standalone note's attachments (note-attachments D1): the task routes' rules.
	mux.handle("GET /api/v1/notes/{id}/attachments", signedIn.DemoDenied(), s.handleListNoteAttachments)
	mux.handle("POST /api/v1/notes/{id}/attachments", signedIn.DemoDenied(), s.handleCreateNoteAttachment)
	mux.handle("PUT /api/v1/attachments/{id}/content", signedIn.DemoDenied(), s.handleUploadAttachment)
	mux.handle("GET /api/v1/attachments/{id}/content", signedIn.DemoDenied(), s.handleAttachmentContent)
	mux.handle("PATCH /api/v1/attachments/{id}", signedIn.DemoDenied(), s.handleRenameAttachment)
	mux.handle("DELETE /api/v1/attachments/{id}", signedIn.DemoDenied(), s.handleRemoveAttachment)
}

// WithAttachmentRateLimit replaces the per-account upload limit (tests).
func WithAttachmentRateLimit(n int, window time.Duration) Option {
	return func(s *Server) { s.attachmentLimiter = newRateLimiter(n, window) }
}

func (s *Server) attachmentSettings(ctx context.Context) (settings.Attachments, error) {
	return s.set.AttachmentSettings(ctx)
}

// attachmentUsage is the bytes an account's attachments take (services.Set.AttachmentUsage).
func (s *Server) attachmentUsage(ctx context.Context, uid string) (int64, error) {
	return s.set.AttachmentUsage(ctx, uid)
}

// attachmentInfo is the /me block and the GET settings body for a member.
func (s *Server) attachmentInfo(ctx context.Context, uid string) (map[string]any, error) {
	a, err := s.attachmentSettings(ctx)
	if err != nil {
		return nil, err
	}
	used, err := s.attachmentUsage(ctx, uid)
	if err != nil {
		return nil, err
	}
	return map[string]any{"enabled": a.Enabled, "max_file_bytes": a.MaxFileBytes(), "quota_bytes": a.QuotaBytes(), "used_bytes": used}, nil
}

func (s *Server) handleGetAttachmentSettings(w http.ResponseWriter, r *http.Request) {
	a, err := s.attachmentSettings(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, a)
}

func (s *Server) handlePutAttachmentSettings(w http.ResponseWriter, r *http.Request) {
	store := s.settings
	before, err := store.Attachments(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	in := before
	if err := readJSON(r, &in); err != nil {
		badBodyWith(w, err, "invalid_input", "body must be {enabled, max_file_mb, quota_mb}")
		return
	}
	if err := store.SetAttachments(r.Context(), in); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
		return
	}
	actor := userFrom(r.Context()).ID
	if before.Enabled != in.Enabled {
		s.audit.Record(r.Context(), audit.SettingsChanged(actor, settings.AttachmentsEnabledKey, boolText(before.Enabled), boolText(in.Enabled)))
	}
	if before.MaxFileMB != in.MaxFileMB {
		s.audit.Record(r.Context(), audit.SettingsChanged(actor, settings.AttachmentsMaxFileKey, strconv.Itoa(before.MaxFileMB), strconv.Itoa(in.MaxFileMB)))
	}
	if before.QuotaMB != in.QuotaMB {
		s.audit.Record(r.Context(), audit.SettingsChanged(actor, settings.AttachmentsQuotaKey, strconv.Itoa(before.QuotaMB), strconv.Itoa(in.QuotaMB)))
	}
	writeJSON(w, http.StatusOK, in)
}

// attachmentView is an attachment as the API serves it: the row plus "uploaded".
func attachmentView(a opsync.Entity) map[string]any {
	out := map[string]any{}
	for k, v := range a {
		out[k] = v
	}
	out["uploaded"] = !isNullish(a["uploaded_at"])
	return out
}

func (s *Server) handleListAttachments(w http.ResponseWriter, r *http.Request) {
	s.listAttachments(w, r, "task")
}

func (s *Server) handleListNoteAttachments(w http.ResponseWriter, r *http.Request) {
	s.listAttachments(w, r, "note")
}

func (s *Server) handleCreateNoteAttachment(w http.ResponseWriter, r *http.Request) {
	s.createAttachment(w, r, "note")
}

// listAttachments lists the live attachments of a task or a standalone note.
func (s *Server) listAttachments(w http.ResponseWriter, r *http.Request, parent string) {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	taskID := r.PathValue("id")
	task, err := s.sync.Get(ctx, uid, parent, taskID)
	if err != nil {
		s.internal(w, err)
		return
	}
	if task == nil || task.Deleted() {
		writeError(w, http.StatusNotFound, "not_found", parent+" not found")
		return
	}
	rows, err := s.sync.List(ctx, uid, "attachment", false)
	if err != nil {
		s.internal(w, err)
		return
	}
	out := []map[string]any{}
	for _, a := range rows {
		if idOf(a[parent+"_id"]) == taskID {
			out = append(out, attachmentView(a))
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		return numberOf(out[i]["created_at"].(json.RawMessage)) < numberOf(out[j]["created_at"].(json.RawMessage))
	})
	writeJSON(w, http.StatusOK, map[string]any{"attachments": out})
}

// attachmentGate checks the switch and the per-account rate limit of uploads.
func (s *Server) attachmentGate(w http.ResponseWriter, r *http.Request) (settings.Attachments, bool) {
	a, err := s.attachmentSettings(r.Context())
	if err != nil {
		s.internal(w, err)
		return a, false
	}
	if !a.Enabled {
		writeError(w, http.StatusForbidden, "attachments_disabled", "attachments are turned off on this server")
		return a, false
	}
	if s.blobs == nil {
		writeError(w, http.StatusServiceUnavailable, "attachments_unavailable", "the server has no file store")
		return a, false
	}
	if !s.attachmentLimiter.allow(userFrom(r.Context()).ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many uploads, try again later")
		return a, false
	}
	return a, true
}

// checkRoom refuses a file over the per-file limit or the account's quota.
// With a quota, the file's size is held in the sync service's ledger
// (opsync.QuotaHolds) until the returned release runs (attachment-client-hardening
// D1). The handler defers release, so the room is free again before the client
// reads the answer: a release tied to the request's context would run only
// after the response was sent, and the next upload, sent the moment the
// previous one succeeded, would find the stored file counted twice.
//
// The size is held before the stored rows are read, and a restore through sync
// holds its size until its batch committed, so an upload and a restore that
// overlap cannot each fit into the same free space (issue #676). Lock order:
// uploadsMu, then the ledger's own leaf lock; the sync transaction takes only
// the leaf lock, never uploadsMu, so reading the rows under uploadsMu (which
// may wait for the writer) cannot deadlock.
func (s *Server) checkRoom(w http.ResponseWriter, r *http.Request, a settings.Attachments, size int64) (release func(), ok bool) {
	release = func() {}
	if size > a.MaxFileBytes() {
		writeError(w, http.StatusRequestEntityTooLarge, "attachment_too_large", fmt.Sprintf("files may be at most %d MB on this server", a.MaxFileMB))
		return release, false
	}
	q := a.QuotaBytes()
	if q <= 0 {
		return release, true
	}
	uid := userFrom(r.Context()).ID
	s.uploadsMu.Lock()
	defer s.uploadsMu.Unlock()
	held, release := s.sync.QuotaHolds().Hold(uid, size)
	used, err := s.attachmentUsage(r.Context(), uid)
	if err != nil {
		release()
		s.internal(w, err)
		return func() {}, false
	}
	// held counts this upload's own size.
	if used+held > q {
		release()
		writeError(w, http.StatusForbidden, "quota_exceeded", fmt.Sprintf("this upload would go over your %d MB of attachments", a.QuotaMB))
		return func() {}, false
	}
	return release, true
}

// writeBlobError answers a failed file write.
func (s *Server) writeBlobError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, blobs.ErrMismatch):
		writeError(w, http.StatusBadRequest, "attachment_mismatch", "the uploaded bytes do not match the attachment's size or digest")
	case errors.Is(err, blobs.ErrExists):
		writeError(w, http.StatusConflict, "already_uploaded", "this attachment's file is already stored")
	case errors.Is(err, syscall.ENOSPC):
		writeError(w, http.StatusInsufficientStorage, "insufficient_storage", "the server is out of disk space")
	default:
		if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
			writeError(w, http.StatusBadRequest, "attachment_mismatch", "the upload is larger than the attachment's size")
			return
		}
		s.internal(w, err)
	}
}

// markUploaded writes uploaded_at as the author with device "server" and wakes devices.
// markUploaded records the server's word that the file is stored. The op's
// timestamp beats the device's own write of the field (its creation set
// uploaded_at to null): a phone whose clock runs ahead of the server would
// otherwise win last-writer-wins, the op would be dropped, and the file would
// stay "uploading" on every device for good (issue #246).
func (s *Server) markUploaded(ctx context.Context, uid, id string) error {
	now := s.now().UnixMilli()
	fieldTS, err := s.sync.FieldTS(ctx, uid, "attachment", id, "uploaded_at")
	if err != nil {
		return err
	}
	res, err := s.applyAs(ctx, uid, serverDevice, []opsync.Op{{ID: ids.New(), Entity: "attachment", EntityID: id, Field: "uploaded_at",
		Value: json.RawMessage(strconv.FormatInt(now, 10)), TS: s.sync.ServerTSAt(max(now, fieldTS+1)), Device: serverDevice}})
	if err != nil {
		return err
	}
	if res.Applied == 0 {
		return fmt.Errorf("attachment %s: uploaded_at was not applied", id)
	}
	return nil
}

func (s *Server) handleUploadAttachment(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	a, ok := s.liveEntity(w, r, "attachment", "attachment not found")
	if !ok {
		return
	}
	// Only the creator uploads the bytes of their row; others learn nothing.
	if idOf(a["author_id"]) != uid {
		writeError(w, http.StatusNotFound, "not_found", "attachment not found")
		return
	}
	if !isNullish(a["url"]) {
		writeError(w, http.StatusBadRequest, "attachment_mismatch", "a link attachment has no file")
		return
	}
	id := r.PathValue("id")
	if file := idOf(a["file_id"]); file != "" {
		// A copy shares the original's file (note-attachments D3): nothing to
		// receive; it is stored once the original is.
		if !isNullish(a["uploaded_at"]) {
			writeError(w, http.StatusConflict, "already_uploaded", "this attachment's file is already stored")
			return
		}
		if !s.blobs.Exists(file) {
			writeError(w, http.StatusNotFound, "not_found", "the shared file has not been uploaded yet")
			return
		}
		if err := s.markUploaded(ctx, uid, id); err != nil {
			s.internal(w, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	cfg, ok := s.attachmentGate(w, r)
	if !ok {
		return
	}
	if !isNullish(a["uploaded_at"]) {
		writeError(w, http.StatusConflict, "already_uploaded", "this attachment's file is already stored")
		return
	}
	if s.blobs.Exists(id) {
		// The file is stored (its size and digest were checked when it was written)
		// but the row reads not uploaded: mark it again, so such a row can always be
		// repaired by its author (attachments D3). The body is not needed.
		if err := s.markUploaded(ctx, uid, id); err != nil {
			s.internal(w, err)
			return
		}
		s.markCopiesUploaded(ctx, id)
		w.WriteHeader(http.StatusNoContent)
		return
	}
	size := int64(numberOf(a["size"]))
	if r.ContentLength > size {
		writeError(w, http.StatusBadRequest, "attachment_mismatch", "the upload is larger than the attachment's size")
		return
	}
	release, ok := s.checkRoom(w, r, cfg, size)
	defer release()
	if !ok {
		return
	}
	body := http.MaxBytesReader(w, r.Body, size+1)
	if err := s.blobs.Write(id, body, blobs.Spec{Size: size, SHA256: idOf(a["sha256"])}); err != nil {
		s.writeBlobError(w, err)
		return
	}
	if err := s.markUploaded(ctx, uid, id); err != nil {
		_ = s.blobs.Remove(id)
		s.internal(w, err)
		return
	}
	s.markCopiesUploaded(ctx, id)
	w.WriteHeader(http.StatusNoContent)
}

// markCopiesUploaded marks the rows that share a newly stored file as
// uploaded, each as its own author (note-attachments D3). A copy that fails
// stays waiting; its device asks again.
func (s *Server) markCopiesUploaded(ctx context.Context, id string) {
	copies, err := s.sync.SharedFileCopies(ctx, id)
	if err != nil {
		return
	}
	for cid, author := range copies {
		if a, err := s.sync.Get(ctx, author, "attachment", cid); err == nil && a != nil && isNullish(a["uploaded_at"]) {
			_ = s.markUploaded(ctx, author, cid)
		}
	}
}

func (s *Server) handleAttachmentContent(w http.ResponseWriter, r *http.Request) {
	a, ok := s.liveEntity(w, r, "attachment", "attachment not found")
	if !ok {
		return
	}
	if isNullish(a["uploaded_at"]) || s.blobs == nil {
		writeError(w, http.StatusNotFound, "not_found", "the file has not been uploaded yet")
		return
	}
	f, info, err := s.blobs.Open(storedFile(a))
	if errors.Is(err, blobs.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "the file is not on this server")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	defer f.Close()
	name := idOf(a["name"])
	mt := idOf(a["mime"])
	encrypted := string(a["encrypted"]) == "true"
	disposition := "attachment"
	ctype := "application/octet-stream"
	if typ, ok := inlineType(mt); ok && !encrypted && r.URL.Query().Get("download") != "1" {
		disposition, ctype = "inline", typ
	}
	h := w.Header()
	h.Set("Content-Type", ctype)
	h.Set("Content-Disposition", disposition+"; filename*=UTF-8''"+url.PathEscape(name))
	h.Set("Content-Security-Policy", "default-src 'none'; sandbox")
	h.Set("X-Content-Type-Options", "nosniff")
	// Revalidated on every use (a 304 while the ETag matches), so a file is
	// never shown from the cache without a session (attachment-client-hardening D2).
	h.Set("Cache-Control", "private, no-cache")
	h.Set("ETag", `"`+idOf(a["sha256"])+`"`)
	http.ServeContent(w, r, "", info.ModTime(), f)
}

func (s *Server) handleRenameAttachment(w http.ResponseWriter, r *http.Request) {
	a, ok := s.liveEntity(w, r, "attachment", "attachment not found")
	if !ok {
		return
	}
	var in struct {
		Name *string `json:"name"`
	}
	if err := readJSON(r, &in); err != nil || in.Name == nil {
		badBodyWith(w, err, "invalid_input", `body must be {"name": "…"}`)
		return
	}
	if idOf(a["author_id"]) != userFrom(r.Context()).ID {
		writeError(w, http.StatusForbidden, "forbidden", "only the author can rename an attachment")
		return
	}
	s.writeAttachment(w, r, r.PathValue("id"), map[string]json.RawMessage{"name": mustJSON(*in.Name)}, http.StatusOK)
}

func (s *Server) handleRemoveAttachment(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.liveEntity(w, r, "attachment", "attachment not found"); !ok {
		return
	}
	s.writeAttachment(w, r, r.PathValue("id"), map[string]json.RawMessage{"deleted_at": json.RawMessage(strconv.FormatInt(s.now().UnixMilli(), 10))}, http.StatusNoContent)
}

// writeAttachment applies attachment fields as one strict REST write.
func (s *Server) writeAttachment(w http.ResponseWriter, r *http.Request, id string, body map[string]json.RawMessage, status int) {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	if _, ok := s.applyREST(w, ctx, uid, fieldOps("attachment", id, body, s.opTS()),
		"only the author can change an attachment; the author, project admins and the owner can remove it",
		refusals{opsync.ReasonTooLarge: refuse(http.StatusRequestEntityTooLarge, "attachment_too_large", "the file is larger than this server allows")}); !ok {
		return
	}
	if status == http.StatusNoContent {
		w.WriteHeader(status)
		return
	}
	a, err := s.sync.Get(ctx, uid, "attachment", id)
	if err != nil || a == nil {
		s.internal(w, fmt.Errorf("attachment %s after write: %v", id, err))
		return
	}
	writeJSON(w, status, attachmentView(a))
}

// handleCreateAttachment creates an attachment over the API: a multipart `file`
// (and optional `comment_id`) stored and verified in one request, or a JSON link
// {name?, url}. With an Idempotency-Key the id derives from the key, so a retry
// answers with the existing attachment.
func (s *Server) handleCreateAttachment(w http.ResponseWriter, r *http.Request) {
	s.createAttachment(w, r, "task")
}

// createAttachment attaches a file or a link to a task or a standalone note.
func (s *Server) createAttachment(w http.ResponseWriter, r *http.Request, parent string) {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	taskID := r.PathValue("id")
	task, err := s.sync.Get(ctx, uid, parent, taskID)
	if err != nil {
		s.internal(w, err)
		return
	}
	if task == nil || task.Deleted() {
		writeError(w, http.StatusNotFound, "not_found", parent+" not found")
		return
	}
	cfg, ok := s.attachmentGate(w, r)
	if !ok {
		return
	}
	key, keyed, handled := idempotencyKey(w, r)
	if handled {
		return
	}
	id := ids.New()
	if keyed {
		id = s.idemEntityID(uid, "attachments", key)
		if existing, err := s.sync.Get(ctx, uid, "attachment", id); err == nil && existing != nil && idOf(existing["author_id"]) == uid {
			w.Header().Set(ReplayedHeader, "true")
			writeJSON(w, http.StatusOK, attachmentView(existing))
			return
		}
	}
	now := s.now().UnixMilli()
	body := map[string]json.RawMessage{
		"task_id": mustJSON(taskID), "author_id": mustJSON(uid), "comment_id": json.RawMessage("null"),
		"encrypted": json.RawMessage("false"), "created_at": json.RawMessage(strconv.FormatInt(now, 10)),
		"uploaded_at": json.RawMessage("null"), "deleted_at": json.RawMessage("null"),
	}
	if parent == "note" {
		delete(body, "task_id")
		body["note_id"] = mustJSON(taskID)
	}
	mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	stored := false
	// The file's room stays held until its row is committed below.
	release := func() {}
	defer func() { release() }()
	if mt == "multipart/form-data" {
		name, ctype, comment, size, digest, err := s.receiveMultipart(w, r, id, cfg, &release)
		if err != nil {
			s.writeBlobError(w, err)
			return
		}
		if name == "" {
			return // receiveMultipart answered
		}
		stored = true
		body["name"], body["mime"], body["size"], body["sha256"], body["url"] = mustJSON(name), mustJSON(ctype), json.RawMessage(strconv.FormatInt(size, 10)), mustJSON(digest), json.RawMessage("null")
		body["uploaded_at"] = json.RawMessage(strconv.FormatInt(now, 10))
		if comment != "" && parent == "task" {
			body["comment_id"] = mustJSON(comment)
		}
	} else {
		var in struct {
			Name string `json:"name"`
			URL  string `json:"url"`
		}
		if err := readJSON(r, &in); err != nil || in.URL == "" {
			badBodyWith(w, err, "invalid_input", `body must be a multipart "file", or {"url": "https://…", "name"?: "…"}`)
			return
		}
		name := strings.TrimSpace(in.Name)
		if name == "" {
			if scheme, ok := origin.AppLinkScheme(in.URL); ok {
				// A link to another app is named after its scheme ("Obsidian"), as the app names it.
				name = strings.ToUpper(scheme[:1]) + scheme[1:]
			} else if u, err := url.Parse(in.URL); err == nil {
				name = u.Host + u.Path
			}
		}
		if n := []rune(name); len(n) > opsync.MaxAttachmentName {
			name = string(n[:opsync.MaxAttachmentName])
		}
		name = strings.NewReplacer("/", "-", "\\", "-").Replace(name)
		body["name"], body["mime"], body["size"], body["sha256"], body["url"] = mustJSON(name), mustJSON("text/uri-list"), json.RawMessage("0"), mustJSON(""), mustJSON(in.URL)
	}
	ops := fieldOps("attachment", id, body, s.opTS())
	if keyed {
		for i := range ops {
			ops[i].ID = idemOpID(id, ops[i].Field)
		}
	}
	if _, ok := s.applyREST(w, ctx, uid, ops, "you cannot attach files to this task or comment",
		refusals{opsync.ReasonTooLarge: refuse(http.StatusRequestEntityTooLarge, "attachment_too_large",
			fmt.Sprintf("files may be at most %d MB on this server", cfg.MaxFileMB))}); !ok {
		if stored {
			_ = s.blobs.Remove(id)
		}
		return
	}
	a, err := s.sync.Get(ctx, uid, "attachment", id)
	if err != nil || a == nil {
		s.internal(w, fmt.Errorf("attachment %s after create: %v", id, err))
		return
	}
	writeJSON(w, http.StatusCreated, attachmentView(a))
}

// receiveMultipart streams the `file` part to a temporary file (hashing and
// counting, bounded by the per-file limit and the quota), then stores it under
// id. It returns the file's name, type, optional comment id, size and digest; an
// empty name with a nil error means it has answered the request itself.
func (s *Server) receiveMultipart(w http.ResponseWriter, r *http.Request, id string, cfg settings.Attachments, release *func()) (name, ctype, comment string, size int64, digest string, err error) {
	limit := cfg.MaxFileBytes()
	r.Body = http.MaxBytesReader(w, r.Body, limit+1<<20)
	mr, err := r.MultipartReader()
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_input", "body must be multipart/form-data with a file part")
		return "", "", "", 0, "", nil
	}
	var tmp *os.File
	defer func() {
		if tmp != nil {
			tmp.Close()
			os.Remove(tmp.Name())
		}
	}()
	for {
		part, perr := mr.NextPart()
		if perr == io.EOF {
			break
		}
		if perr != nil {
			if _, ok := errors.AsType[*http.MaxBytesError](perr); ok {
				writeError(w, http.StatusRequestEntityTooLarge, "attachment_too_large", fmt.Sprintf("files may be at most %d MB on this server", cfg.MaxFileMB))
				return "", "", "", 0, "", nil
			}
			writeError(w, http.StatusBadRequest, "invalid_input", "malformed multipart body")
			return "", "", "", 0, "", nil
		}
		switch part.FormName() {
		case "comment_id":
			v, _ := io.ReadAll(io.LimitReader(part, 256))
			comment = strings.TrimSpace(string(v))
		case "file":
			if tmp != nil {
				continue
			}
			name = path.Base(strings.ReplaceAll(part.FileName(), "\\", "/"))
			ctype = part.Header.Get("Content-Type")
			if ctype == "" {
				ctype = "application/octet-stream"
			}
			if tmp, err = os.CreateTemp(s.cfg.DataDir+"/tmp", "attach-*"); err != nil {
				return "", "", "", 0, "", err
			}
			h := sha256.New()
			n, cerr := io.Copy(io.MultiWriter(tmp, h), io.LimitReader(part, limit+1))
			if cerr != nil {
				if _, ok := errors.AsType[*http.MaxBytesError](cerr); ok {
					writeError(w, http.StatusRequestEntityTooLarge, "attachment_too_large", fmt.Sprintf("files may be at most %d MB on this server", cfg.MaxFileMB))
					return "", "", "", 0, "", nil
				}
				return "", "", "", 0, "", cerr
			}
			size, digest = n, hex.EncodeToString(h.Sum(nil))
		}
		part.Close()
	}
	if tmp == nil || name == "" || name == "." || name == "/" {
		writeError(w, http.StatusBadRequest, "invalid_input", "a file part with a file name is required")
		return "", "", "", 0, "", nil
	}
	held, ok := s.checkRoom(w, r, cfg, size)
	*release = held
	if !ok {
		return "", "", "", 0, "", nil
	}
	if _, err := tmp.Seek(0, io.SeekStart); err != nil {
		return "", "", "", 0, "", err
	}
	if err := s.blobs.Write(id, tmp, blobs.Spec{Size: size, SHA256: digest}); err != nil {
		return "", "", "", 0, "", err
	}
	if n := []rune(name); len(n) > opsync.MaxAttachmentName {
		name = string(n[:opsync.MaxAttachmentName])
	}
	return name, ctype, comment, size, digest, nil
}

// writeExportZip streams the export document and every readable, uploaded
// attachment file as a ZIP (design D12): export.json first, then
// attachments/<id>/<name>. Nothing is buffered: entries use data descriptors.
func (s *Server) writeExportZip(w http.ResponseWriter, r *http.Request, uid string) {
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", `attachment; filename="opentodo-export.zip"`)
	zw := zip.NewWriter(w)
	// The archive is finished with its central directory only on full success (the
	// Close at the end). Any error once bytes are on the wire aborts the connection
	// — panic(http.ErrAbortHandler), which net/http turns into a reset — instead of
	// a deferred Close that would hand the client a valid-looking zip whose
	// export.json is truncated or empty (client-data-safety).
	jw, err := zw.Create("export.json")
	if err != nil {
		s.log.Error("export zip: create", "err", err)
		panic(http.ErrAbortHandler)
	}
	// Streamed one collection at a time (see streamExport), so a large account's
	// ZIP export never holds the whole document in memory either. The attachment
	// metadata it lists is reused for the file entries below.
	attachments, _, err := s.streamExport(r.Context(), r, jw, uid, true)
	if err != nil {
		s.log.Error("export zip: document", "err", err)
		panic(http.ErrAbortHandler)
	}
	// The account's profile picture (settings-refresh D10).
	if err := s.exportAvatar(zw, uid); err != nil {
		s.log.Error("export zip: profile picture", "err", err)
		panic(http.ErrAbortHandler)
	}
	if s.blobs != nil {
		for _, a := range attachments {
			id := idOf(a["id"])
			if a.Deleted() || isNullish(a["uploaded_at"]) || !blobs.ValidID(id) {
				continue
			}
			f, _, err := s.blobs.Open(storedFile(a))
			if err != nil {
				continue
			}
			name := path.Base(strings.ReplaceAll(idOf(a["name"]), "\\", "/"))
			if name == "" || name == "." || name == "/" || strings.HasPrefix(name, "enc:") {
				name = "file"
			}
			fw, err := zw.CreateHeader(&zip.FileHeader{Name: "attachments/" + id + "/" + name, Method: zip.Store})
			if err == nil {
				_, err = io.Copy(fw, f)
			}
			f.Close()
			if err != nil {
				s.log.Error("export zip: file", "id", id, "err", err)
				panic(http.ErrAbortHandler)
			}
		}
	}
	if err := zw.Close(); err != nil {
		s.log.Error("export zip: close", "err", err)
		panic(http.ErrAbortHandler)
	}
}

// storedFile is the id of the file an attachment's bytes are stored under:
// its own, or the original's for a copy (note-attachments D3).
func storedFile(a opsync.Entity) string {
	if f := idOf(a["file_id"]); f != "" {
		return f
	}
	return idOf(a["id"])
}
