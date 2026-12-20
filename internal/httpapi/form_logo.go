package httpapi

import (
	"bytes"
	"errors"
	"image"
	"image/jpeg"
	"image/png"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/imgfit"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// A request form's logo (OpenSpec change desk-form-look, design D2). The desk's
// owner and admins upload a PNG or JPEG as the request body; the server checks
// its size and dimensions before decoding, decodes it with the standard library
// and stores a PNG of at most formLogoSide pixels on its longer side, so no
// metadata (a place, a camera) and nothing that is not a picture survives. The
// file is <data>/form-logos/<form id>.png, served by the form's public link;
// the form's `logo` field is its version, written by the server.

const (
	formLogoMaxBytes = 1 << 20
	formLogoMaxInput = 4096 // pixels on a side, read from the header before decoding
	formLogoSide     = 512
	formLogoWrong    = "use a PNG or JPEG picture of up to 1 MB"
)

// formLogoPath is where a form's logo lives; "" without a data directory.
func (s *Server) formLogoPath(formID string) string {
	if s.cfg.DataDir == "" || !avatarID.MatchString(formID) {
		return ""
	}
	return filepath.Join(s.cfg.DataDir, "form-logos", formID+".png")
}

// decodeFormLogo checks and re-encodes an uploaded logo.
func decodeFormLogo(body []byte) ([]byte, error) {
	cfg, format, err := image.DecodeConfig(bytes.NewReader(body))
	if err != nil || (format != "png" && format != "jpeg") {
		return nil, errors.New(formLogoWrong)
	}
	if cfg.Width < 1 || cfg.Height < 1 || cfg.Width > formLogoMaxInput || cfg.Height > formLogoMaxInput {
		return nil, errors.New("the picture must be at most 4096 pixels on a side")
	}
	var img image.Image
	if format == "png" {
		img, err = png.Decode(bytes.NewReader(body))
	} else {
		img, err = jpeg.Decode(bytes.NewReader(body))
	}
	if err != nil {
		return nil, errors.New("the picture could not be read")
	}
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	if w > formLogoSide || h > formLogoSide {
		if w >= h {
			w, h = formLogoSide, max(1, h*formLogoSide/w)
		} else {
			w, h = max(1, w*formLogoSide/h), formLogoSide
		}
	}
	var out bytes.Buffer
	if err := png.Encode(&out, imgfit.Scale(img, b, w, h)); err != nil {
		return nil, err
	}
	return out.Bytes(), nil
}

// setFormLogo writes the form's logo version as the caller, through the op log.
func (s *Server) setFormLogo(w http.ResponseWriter, r *http.Request, formID string, version int64) bool {
	uid := userFrom(r.Context()).ID
	op := opsync.Op{ID: ids.New(), Entity: "form", EntityID: formID, Field: "logo",
		Value: []byte(strconv.FormatInt(version, 10)), TS: s.opTS(), Device: serverDevice}
	_, ok := s.applyREST(w, r.Context(), uid, []opsync.Op{op}, "only the desk's owner and admins can change a form's look", nil)
	return ok
}

func (s *Server) handlePutFormLogo(w http.ResponseWriter, r *http.Request) {
	f, ok := s.formManager(w, r)
	if !ok {
		return
	}
	id := idOf(f["id"])
	path := s.formLogoPath(id)
	if path == "" {
		writeError(w, http.StatusNotFound, "not_found", "form logos need a data directory")
		return
	}
	if !s.forms.logo.allow(userFrom(r.Context()).ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many pictures, try again later")
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, formLogoMaxBytes))
	if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
		writeError(w, http.StatusRequestEntityTooLarge, "too_large", formLogoWrong)
		return
	}
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_input", "the picture could not be read")
		return
	}
	out, err := decodeFormLogo(body)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
		return
	}
	if err := writeAvatarFile(path, out); err != nil {
		s.internal(w, err)
		return
	}
	version := s.now().UnixMilli()
	if !s.setFormLogo(w, r, id, version) {
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"logo": version})
}

func (s *Server) handleDeleteFormLogo(w http.ResponseWriter, r *http.Request) {
	f, ok := s.formManager(w, r)
	if !ok {
		return
	}
	id := idOf(f["id"])
	if !s.setFormLogo(w, r, id, 0) {
		return
	}
	if path := s.formLogoPath(id); path != "" {
		if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
			s.internal(w, err)
			return
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

// formLogoVersion is the form's logo version, 0 when it has none.
func formLogoVersion(f opsync.Entity) int64 {
	n, _ := strconv.ParseInt(string(f["logo"]), 10, 64)
	return max(n, 0)
}

// handleMemberFormLogo serves a form's logo to the members of its desk, for the
// builder, with or without a link.
func (s *Server) handleMemberFormLogo(w http.ResponseWriter, r *http.Request) {
	uid := userFrom(r.Context()).ID
	f, err := s.sync.Get(r.Context(), uid, "form", r.PathValue("id"))
	if err != nil {
		s.internal(w, err)
		return
	}
	if f == nil || f.Deleted() || formLogoVersion(f) == 0 {
		writeError(w, http.StatusNotFound, "not_found", "no logo")
		return
	}
	s.writeFormLogo(w, s.formLogoPath(idOf(f["id"])), "private, max-age=3600")
}

// writeFormLogo answers the stored picture at path, or 404 when there is none.
func (s *Server) writeFormLogo(w http.ResponseWriter, path, cache string) {
	data, err := os.ReadFile(path)
	if path == "" || errors.Is(err, os.ErrNotExist) {
		writeError(w, http.StatusNotFound, "not_found", "no logo")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	w.Header().Set("Cache-Control", cache)
	w.Header().Set("Content-Type", "image/png")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox")
	w.Header().Set("Content-Length", strconv.Itoa(len(data)))
	_, _ = w.Write(data)
}

// handleFormLogo serves a live form's logo to anyone with its link, under the
// same limits and checks as the form itself.
func (s *Server) handleFormLogo(w http.ResponseWriter, r *http.Request) {
	lf, ok := s.resolveForm(w, r)
	if !ok {
		return
	}
	if formLogoVersion(lf.form) == 0 {
		writeError(w, http.StatusNotFound, "not_found", "no logo")
		return
	}
	// Short-lived: the link can be revoked, and a revoked link serves nothing.
	s.writeFormLogo(w, s.formLogoPath(idOf(lf.form["id"])), "public, max-age=3600")
}
