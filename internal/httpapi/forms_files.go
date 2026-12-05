package httpapi

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"unicode"

	"github.com/OpenTodoApp/opentodo/internal/blobs"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Reading a submission and its attachments (OpenSpec change desk-forms,
// design D5): a form that takes files accepts at most formMaxFiles of at most
// formMaxFileBytes each (or the server's smaller per-file limit), PDF, images
// other than SVG and office documents, recognised by their name and checked
// by their first bytes. The type stored is the allow-list's, never the one the
// visitor's browser sent. Files stream to <data>/tmp and are stored through
// internal/blobs as the request's attachments, counted to the link creator's
// attachment quota.

const (
	formMaxFiles     = 3
	formMaxFileBytes = 10 << 20
)

// formFileType is an allowed file: the type it is stored with and how its
// first bytes are recognised (a media type http.DetectContentType names, or
// pdf, zip or ole).
type formFileType struct{ mime, magic string }

var formFileTypes = map[string]formFileType{
	".pdf":  {"application/pdf", "pdf"},
	".png":  {"image/png", "image/png"},
	".jpg":  {"image/jpeg", "image/jpeg"},
	".jpeg": {"image/jpeg", "image/jpeg"},
	".gif":  {"image/gif", "image/gif"},
	".webp": {"image/webp", "image/webp"},
	".docx": {"application/vnd.openxmlformats-officedocument.wordprocessingml.document", "zip"},
	".xlsx": {"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "zip"},
	".pptx": {"application/vnd.openxmlformats-officedocument.presentationml.presentation", "zip"},
	".odt":  {"application/vnd.oasis.opendocument.text", "zip"},
	".ods":  {"application/vnd.oasis.opendocument.spreadsheet", "zip"},
	".odp":  {"application/vnd.oasis.opendocument.presentation", "zip"},
	".doc":  {"application/msword", "ole"},
	".xls":  {"application/vnd.ms-excel", "ole"},
	".ppt":  {"application/vnd.ms-powerpoint", "ole"},
}

// formFileExtensions lists the allowed extensions, for the form page's picker.
func formFileExtensions() []string {
	out := make([]string, 0, len(formFileTypes))
	for ext := range formFileTypes {
		out = append(out, ext)
	}
	slices.Sort(out)
	return out
}

var oleMagic = []byte{0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1}

// matches reports whether a file's first bytes are of type t.
func (t formFileType) matches(head []byte) bool {
	switch t.magic {
	case "pdf":
		return bytes.HasPrefix(head, []byte("%PDF-"))
	case "zip":
		return bytes.HasPrefix(head, []byte("PK\x03\x04"))
	case "ole":
		return bytes.HasPrefix(head, oleMagic)
	}
	return http.DetectContentType(head) == t.magic
}

// formFile is one attachment of a submission: received into tmp, then stored
// under ID (the attachment's id and its file's).
type formFile struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Mime   string `json:"mime"`
	Size   int64  `json:"size"`
	SHA256 string `json:"sha256"`
	tmp    string
}

// formFileName is a file's name as stored: its base name without control or
// format characters (the bidirectional overrides and isolates, U+202A–202E
// and U+2066–2069, and the marks U+200E and U+200F among them, which could
// make "invoice\u202Efdp.exe" read as another name) or slashes, at most
// opsync.MaxAttachmentName characters.
func formFileName(raw, ext string) string {
	name := path.Base(strings.ReplaceAll(raw, "\\", "/"))
	name = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || unicode.Is(unicode.Cf, r) || isBidiControl(r) || r == '/' {
			return -1
		}
		return r
	}, name)
	name = strings.TrimSpace(name)
	if name == "" || name == "." || name == ".." {
		name = "file" + ext
	}
	if n := []rune(name); len(n) > opsync.MaxAttachmentName {
		name = string(n[:opsync.MaxAttachmentName])
	}
	return name
}

// isBidiControl reports the bidirectional formatting characters by name, so
// they are stripped whatever Unicode version classifies them.
func isBidiControl(r rune) bool {
	return (r >= 0x202A && r <= 0x202E) || (r >= 0x2066 && r <= 0x2069) || r == 0x200E || r == 0x200F || r == 0x061C
}

// formFileLimit is the largest file a form takes: formMaxFileBytes, or the
// server's per-file limit when smaller. ok is false while the form takes no
// files: its choice, the server's attachments switch or file store.
func (s *Server) formFileLimit(ctx context.Context, lf liveForm) (int64, bool) {
	if string(lf.form["attachments"]) != "true" || s.blobs == nil {
		return 0, false
	}
	a, err := s.attachmentSettings(ctx)
	if err != nil || !a.Enabled {
		return 0, false
	}
	return min(formMaxFileBytes, a.MaxFileBytes()), true
}

// removeTmp deletes the files' temporary copies.
func removeTmp(files []*formFile) {
	for _, f := range files {
		if f.tmp != "" {
			os.Remove(f.tmp)
			f.tmp = ""
		}
	}
}

// readSubmission reads a submission's values and files: a urlencoded body of
// at most formMaxBody, or a multipart one whose text parts take at most
// formMaxBody together. On failure it has answered and returns ok=false; the
// caller removes the files' temporary copies (removeTmp) either way.
func (s *Server) readSubmission(w http.ResponseWriter, r *http.Request, lf liveForm) (url.Values, []*formFile, bool) {
	mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if mt != "multipart/form-data" {
		r.Body = http.MaxBytesReader(w, r.Body, formMaxBody)
		if err := r.ParseForm(); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_input", "the body must be a form of at most 64 KB")
			return nil, nil, false
		}
		return r.PostForm, nil, true
	}
	perFile, takesFiles := s.formFileLimit(r.Context(), lf)
	limit := int64(formMaxBody)
	if takesFiles {
		limit += formMaxFiles * (perFile + 16<<10)
	}
	r.Body = http.MaxBytesReader(w, r.Body, limit)
	mr, err := r.MultipartReader()
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_input", "the body must be a form of at most 64 KB")
		return nil, nil, false
	}
	values := url.Values{}
	var files []*formFile
	text := int64(formMaxBody)
	// The form's fields, the fixed ones and the files, with room to spare:
	// empty parts can't make the reading loop run for long.
	parts, maxParts := 0, len(lf.fields)+formMaxFiles+10
	gated := false
	tooLarge := func() (url.Values, []*formFile, bool) {
		writeError(w, http.StatusRequestEntityTooLarge, "attachment_too_large",
			fmt.Sprintf("attachments: at most %d files of at most %d MB each", formMaxFiles, perFile>>20))
		return nil, files, false
	}
	for {
		part, err := mr.NextPart()
		if err == io.EOF {
			break
		}
		if err != nil {
			if _, ok := errors.AsType[*http.MaxBytesError](err); ok && takesFiles {
				return tooLarge()
			}
			writeError(w, http.StatusBadRequest, "invalid_input", "the body must be a form of at most 64 KB")
			return nil, files, false
		}
		if parts++; parts > maxParts {
			writeError(w, http.StatusBadRequest, "invalid_input", "the form has too many parts")
			return nil, files, false
		}
		if part.FileName() == "" {
			v, err := io.ReadAll(io.LimitReader(part, text+1))
			text -= int64(len(v))
			if err != nil || text < 0 {
				writeError(w, http.StatusBadRequest, "invalid_input", "the body must be a form of at most 64 KB")
				return nil, files, false
			}
			values.Add(part.FormName(), string(v))
			continue
		}
		switch {
		case !takesFiles:
			writeError(w, http.StatusBadRequest, "invalid_input", "attachments: this form takes no files")
			return nil, files, false
		case len(files) == formMaxFiles:
			writeError(w, http.StatusBadRequest, "invalid_input", fmt.Sprintf("attachments: at most %d files", formMaxFiles))
			return nil, files, false
		}
		if !gated {
			gated = true
			bot, ok := s.filesGate(w, lf, values)
			if !ok {
				return nil, files, false
			}
			if bot {
				// Its files are never read; the handler answers a bot.
				values.Set(formHoneypot, "files")
				return values, files, true
			}
			select {
			case s.forms.uploads <- struct{}{}:
				defer func() { <-s.forms.uploads }()
			default:
				writeError(w, http.StatusTooManyRequests, "rate_limited", "too many files are being sent right now, try again in a minute")
				return nil, files, false
			}
		}
		f, msg, err := s.receiveFormFile(part, perFile)
		if f != nil {
			files = append(files, f)
		}
		if _, ok := errors.AsType[*http.MaxBytesError](err); ok || msg == "too large" {
			return tooLarge()
		}
		if err != nil {
			s.internal(w, err)
			return nil, files, false
		}
		if msg != "" {
			writeError(w, http.StatusBadRequest, "invalid_input", "attachments: "+msg)
			return nil, files, false
		}
	}
	return values, files, true
}

// filesGate checks, before a submission's first file is read, what its text
// parts sent before the files already tell (desk-forms D5): the stamp is
// fresh and the form's daily cap has room, or it answers and returns
// ok=false; a filled hidden field or a form sent too fast is a bot, whose files
// are not read. A client therefore sends the text fields first.
func (s *Server) filesGate(w http.ResponseWriter, lf liveForm, values url.Values) (bot, ok bool) {
	age, fresh := s.stampAge(lf.link.ID, values.Get(formStamp))
	switch {
	case !fresh:
		writeError(w, http.StatusBadRequest, "form_expired", "the form is out of date: reload it and send it again")
		return false, false
	case values.Get(formHoneypot) != "" || age < formMinFill:
		return true, true
	case s.forms.daily.blocked(lf.link.FormID):
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this form received too many requests, try again later")
		return false, false
	}
	return false, true
}

// receiveFormFile streams one file part to a temporary file, hashing it, and
// checks its type. msg says why the file is refused ("too large" over
// perFile).
func (s *Server) receiveFormFile(p *multipart.Part, perFile int64) (*formFile, string, error) {
	ext := strings.ToLower(filepath.Ext(p.FileName()))
	typ, ok := formFileTypes[ext]
	if !ok {
		return nil, "only PDF, images (not SVG) and office documents", nil
	}
	tmp, err := os.CreateTemp(filepath.Join(s.cfg.DataDir, "tmp"), "form-*")
	if err != nil {
		return nil, "", err
	}
	f := &formFile{Name: formFileName(p.FileName(), ext), Mime: typ.mime, tmp: tmp.Name()}
	defer tmp.Close()
	h := sha256.New()
	head := &headWriter{max: 512}
	n, err := io.Copy(io.MultiWriter(tmp, h, head), io.LimitReader(p, perFile+1))
	if err != nil {
		return f, "", err
	}
	switch {
	case n > perFile:
		return f, "too large", nil
	case n == 0:
		return f, f.Name + " is empty", nil
	case !typ.matches(head.b):
		return f, f.Name + " is not the kind of file its name says", nil
	}
	f.Size, f.SHA256 = n, hex.EncodeToString(h.Sum(nil))
	return f, "", tmp.Sync()
}

// headWriter keeps the first max bytes written to it.
type headWriter struct {
	b   []byte
	max int
}

func (h *headWriter) Write(p []byte) (int, error) {
	if room := h.max - len(h.b); room > 0 {
		h.b = append(h.b, p[:min(room, len(p))]...)
	}
	return len(p), nil
}

// The budgets of unconfirmed submissions' files (desk-forms D5): strangers
// fill them, not the link creator's attachment quota, and only for a day.
// Variables so tests can lower them.
var (
	formPendingBytes      int64 = 60 << 20  // per form
	formPendingOwnerBytes int64 = 200 << 20 // per link creator, all their forms
)

// formFilesRefused answers files a form can't take now: over a budget or quota.
func (s *Server) formFilesRefused(w http.ResponseWriter, lf liveForm, why string) {
	s.log.Warn("request form refused files", "form", idOf(lf.form["id"]), "why", why)
	writeError(w, http.StatusConflict, "form_unavailable", "this form can't take files right now")
}

// holdFormQuota holds total bytes of the link creator's attachment quota for
// a request's files. The returned release frees the hold once the files are
// committed as attachments. On failure it has answered.
func (s *Server) holdFormQuota(ctx context.Context, w http.ResponseWriter, lf liveForm, total int64) (func(), bool) {
	release := func() {}
	if total == 0 {
		return release, true
	}
	a, err := s.attachmentSettings(ctx)
	if err != nil {
		s.internal(w, err)
		return release, false
	}
	q := a.QuotaBytes()
	if q <= 0 {
		return release, true
	}
	creator := lf.link.CreatedBy
	s.uploadsMu.Lock()
	held, rel := s.sync.QuotaHolds().Hold(creator, total)
	used, err := s.attachmentUsage(ctx, creator)
	s.uploadsMu.Unlock()
	if err != nil {
		rel()
		s.internal(w, err)
		return release, false
	}
	if used+held > q {
		rel()
		s.formFilesRefused(w, lf, "attachment quota")
		return release, false
	}
	return rel, true
}

// holdFormPending holds total bytes of the form's and its link creator's
// budgets for unconfirmed files, until the submission's row counts them.
func (s *Server) holdFormPending(ctx context.Context, w http.ResponseWriter, lf liveForm, total int64) (func(), bool) {
	creator := lf.link.CreatedBy
	s.uploadsMu.Lock()
	formHeld, relForm := s.forms.pending.Hold("form:"+lf.link.FormID, total)
	ownerHeld, relOwner := s.forms.pending.Hold("user:"+creator, total)
	form, owner, err := s.auth.PendingFormBytes(ctx, lf.link.FormID, creator)
	s.uploadsMu.Unlock()
	release := func() { relForm(); relOwner() }
	if err != nil {
		release()
		s.internal(w, err)
		return func() {}, false
	}
	if form+formHeld > formPendingBytes || owner+ownerHeld > formPendingOwnerBytes {
		release()
		s.formFilesRefused(w, lf, "unconfirmed files")
		return func() {}, false
	}
	return release, true
}

// storeFormFiles stores a submission's files under new ids: a request's
// within the link creator's attachment quota, an unconfirmed submission's
// (pending) within the budgets of unconfirmed files instead. The returned
// release frees the hold once the files are committed as attachments or kept
// for a confirmation. On failure it has answered, and nothing is left stored.
func (s *Server) storeFormFiles(ctx context.Context, w http.ResponseWriter, lf liveForm, files []*formFile, pending bool) (func(), bool) {
	var total int64
	for _, f := range files {
		total += f.Size
	}
	if total == 0 {
		return func() {}, true
	}
	hold := s.holdFormQuota
	if pending {
		hold = s.holdFormPending
	}
	release, ok := hold(ctx, w, lf, total)
	if !ok {
		return release, false
	}
	for i, f := range files {
		id := ids.New()
		err := func() error {
			src, err := os.Open(f.tmp)
			if err != nil {
				return err
			}
			defer src.Close()
			return s.blobs.Write(id, src, blobs.Spec{Size: f.Size, SHA256: f.SHA256})
		}()
		if err != nil {
			s.removeFormFiles(files[:i])
			release()
			s.writeBlobError(w, err)
			return func() {}, false
		}
		f.ID = id
	}
	return release, true
}

// removeFormFiles removes stored files of a submission that made no request.
func (s *Server) removeFormFiles(files []*formFile) {
	for _, f := range files {
		if f.ID != "" {
			if err := s.blobs.Remove(f.ID); err != nil && !errors.Is(err, blobs.ErrNotFound) {
				s.log.Warn("request form file left behind", "err", err)
			}
		}
	}
}

// attachmentOps are the ops that attach stored files to the request id,
// written by its creator like an upload through the API, with uploaded_at the
// server's word that the file is stored (attachments D3).
func (s *Server) attachmentOps(taskID, creator string, files []*formFile, ts int64, device string) []opsync.Op {
	now := s.now().UnixMilli()
	var ops []opsync.Op
	for _, f := range files {
		fops := deviceOps("attachment", f.ID, map[string]json.RawMessage{
			"task_id": mustJSON(taskID), "author_id": mustJSON(creator), "comment_id": json.RawMessage("null"),
			"note_id": json.RawMessage("null"), "file_id": json.RawMessage("null"),
			"name": mustJSON(f.Name), "mime": mustJSON(f.Mime), "size": mustJSON(f.Size), "sha256": mustJSON(f.SHA256),
			"url": json.RawMessage("null"), "encrypted": json.RawMessage("false"), "created_at": mustJSON(now),
			"uploaded_at": mustJSON(now), "deleted_at": json.RawMessage("null"),
		}, ts, device)
		for i := range fops {
			if fops[i].Field == "uploaded_at" {
				fops[i].Device = serverDevice
			}
		}
		ops = append(ops, fops...)
	}
	return ops
}
