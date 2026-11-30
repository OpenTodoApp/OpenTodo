package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/mail"
)

// Owner-managed invitations and their public preview, the helpers every kind of
// invite shares, and the origin helpers that build the links sent by email.

func (s *Server) handleListInvitations(w http.ResponseWriter, r *http.Request) {
	list, err := s.auth.ListInvitations(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"invitations": list})
}

func (s *Server) handleCreateInvitation(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	if !s.inviteLimiter.allow(u.ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many invitations created, try again later")
		return
	}
	var in struct {
		Email          string   `json:"email"`
		ExpiresInHours *float64 `json:"expiresInHours"`
		Send           bool     `json:"send"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	msg, ok := s.inviteMessage(w, r, in.Send, in.Email, mail.KindInvitation, u, "")
	if !ok {
		return
	}
	ttl, ok := inviteTTL(w, in.ExpiresInHours, "")
	if !ok {
		return
	}
	inv, secret, err := s.auth.CreateInvitation(r.Context(), u, in.Email, ttl)
	if s.inviteNotCreated(w, err, nil) {
		return
	}
	link := s.inviteLinkOrigin(r, msg) + "/invite/" + secret
	out := map[string]any{"invitation": inv, "link": link}
	if in.Send {
		discard := func(ctx context.Context) error { return s.auth.DiscardUnsentInvitation(ctx, u.ID, inv.ID) }
		if !s.mailInvite(r.Context(), w, msg, link, ttl, discard, "discard unsent invitation") {
			return
		}
		out["sent"] = true
	}
	writeJSON(w, http.StatusCreated, out)
}

func (s *Server) handleRevokeInvitation(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	err := s.auth.RevokeInvitation(r.Context(), u.ID, r.PathValue("id"))
	switch {
	case errors.Is(err, auth.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "invitation not found")
		return
	case errors.Is(err, auth.ErrInvitationSpent):
		writeError(w, http.StatusConflict, "invitation_spent", err.Error())
		return
	case err != nil:
		s.internal(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// inviteRequest is the body that creates a project or workspace invite link
// (owner invitations take no role and keep their own).
type inviteRequest struct {
	Role           string   `json:"role"`
	Email          string   `json:"email"`
	ExpiresInHours *float64 `json:"expiresInHours"`
	Send           bool     `json:"send"`
}

func readInviteRequest(w http.ResponseWriter, r *http.Request) (inviteRequest, bool) {
	var in inviteRequest
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return in, false
	}
	return in, true
}

// inviteTTL reads expiresInHours (whole hours, 1 to 720; the default when
// absent). An invalid value answers 400, its message after prefix.
func inviteTTL(w http.ResponseWriter, hours *float64, prefix string) (time.Duration, bool) {
	if hours == nil {
		return auth.DefaultInvitationTTL, true
	}
	h := *hours
	if h != float64(int64(h)) || h < 1 || h > 720 {
		writeError(w, http.StatusBadRequest, "invalid_input", prefix+auth.ErrInvalidExpiry.Error())
		return 0, false
	}
	return time.Duration(h) * time.Hour, true
}

// inviteNotCreated answers a failed invitation or invite link creation and
// reports whether it did; roleErr is the kind's invalid-role error, if any.
func (s *Server) inviteNotCreated(w http.ResponseWriter, err, roleErr error) bool {
	switch {
	case err == nil:
		return false
	case errors.Is(err, auth.ErrInvalidEmail):
		writeError(w, http.StatusBadRequest, "invalid_input", "email: "+err.Error())
	case errors.Is(err, auth.ErrInvalidExpiry), roleErr != nil && errors.Is(err, roleErr):
		writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
	default:
		s.internal(w, err)
	}
	return true
}

// mailInvite mails a new invite's link. A failed send discards the invite
// (logging logMsg if that fails too), answers the mail error and returns false.
func (s *Server) mailInvite(ctx context.Context, w http.ResponseWriter, msg mail.Message, link string, ttl time.Duration, discard func(context.Context) error, logMsg string) bool {
	msg.Vars.Link, msg.Vars.Expiry = link, ttl
	err := s.mail.Send(ctx, msg)
	if err == nil {
		return true
	}
	if rerr := discard(context.WithoutCancel(ctx)); rerr != nil {
		s.log.Error(logMsg, "err", rerr)
	}
	s.mailSendError(w, err)
	return false
}

// revokedInviteLink answers revoking a project or workspace invite link.
func (s *Server) revokedInviteLink(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, auth.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "invite link not found")
	case errors.Is(err, auth.ErrInvitationSpent):
		writeError(w, http.StatusConflict, "invitation_spent", "this invite link has already been used")
	case err != nil:
		s.internal(w, err)
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}

// handlePreviewInvitation is public: the invitee has no account yet. The
// invite-link limiter makes token guessing as expensive as password guessing,
// and every failure is the same 404.
func (s *Server) handlePreviewInvitation(w http.ResponseWriter, r *http.Request) {
	if !allowAttempt(w, r, s.invitePreviewLimiter) {
		return
	}
	p, err := s.auth.PreviewInvitation(r.Context(), r.PathValue("token"))
	if errors.Is(err, auth.ErrInvitationInvalid) {
		writeError(w, http.StatusNotFound, "invitation_invalid", err.Error())
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, p)
}

// publicOrigin is the base for links handed to the signed-in user who asked for
// them (CalDAV address, feeds, public links, copied invite links): the
// configured base URL when set, otherwise the origin of the request, so LAN
// installs still get a working link. Links that are mailed use mailLinkOrigin.
func (s *Server) publicOrigin(r *http.Request) string {
	if o := s.cfg.Origin(); o != "" {
		return o
	}
	scheme := "http"
	if requestIsHTTPS(r) {
		scheme = "https"
	}
	return scheme + "://" + requestHost(r)
}

// requestHost is the host the client asked for: the request's Host, or
// X-Forwarded-Host when the connection comes from a trusted proxy
// (OPENTODO_TRUSTED_PROXIES). Anyone else could name any host in that header
// (OpenSpec change harden-links-and-sharing).
func requestHost(r *http.Request) string {
	if fromTrustedProxy(r) {
		if fwd := firstHeaderValue(r, "X-Forwarded-Host"); fwd != "" {
			return fwd
		}
	}
	return r.Host
}

func firstHeaderValue(r *http.Request, name string) string {
	return strings.TrimSpace(strings.Split(r.Header.Get(name), ",")[0])
}

// mailLinkOrigin is the base for links that grant access and leave the server
// by email (password reset, sign-up verification, invitations): the configured
// base URL only, never anything taken from the request, which an anonymous
// caller controls. Without one it writes 409 base_url_required and returns "".
func (s *Server) mailLinkOrigin(w http.ResponseWriter) string {
	o := s.cfg.Origin()
	if o == "" {
		writeError(w, http.StatusConflict, "base_url_required", "emailed links need the server's public address: the owner must set OPENTODO_BASE_URL")
	}
	return o
}
