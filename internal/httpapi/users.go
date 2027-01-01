package httpapi

import (
	"context"
	"errors"
	"net/http"
	netmail "net/mail"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/mail"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// User administration routes (OpenSpec change `user-management`, design D8).
// Every /users and /me/password route requires a session or token and, for
// cookie sessions, a fresh re-authentication (carried over from mfa-totp); a
// token needs the admin scope on the changes (route-authorization-policy). The
// route policies are declared below (policy.go); the two reset-link routes are public, rate limited per address
// and check the origin on POST like registration. All of this is server-side
// account data: never written to the op log, never synced.
func (s *Server) registerUserRoutes(mux *routes) {
	mux.handle("GET /api/v1/users", adminsOnly("list accounts"), s.handleListUsers)
	mux.handle("PUT /api/v1/users/{id}/role", adminsOnly("manage accounts").Sensitive().DemoDenied(), s.handleSetRole)
	mux.handle("POST /api/v1/users/{id}/deactivate", adminsOnly("manage accounts").Sensitive().DemoDenied(), s.handleDeactivate)
	mux.handle("POST /api/v1/users/{id}/reactivate", adminsOnly("manage accounts").Sensitive().DemoDenied(), s.handleReactivate)
	mux.handle("DELETE /api/v1/users/{id}", adminsOnly("manage accounts").Sensitive().DemoDenied(), s.handleDeleteUser)
	mux.handle("POST /api/v1/users/{id}/password-reset", adminsOnly("manage accounts").Sensitive().DemoDenied(), s.handleIssueReset)
	mux.handle("POST /api/v1/users/{id}/transfer-ownership", adminsOnly("manage accounts").Sensitive().DemoDenied(), s.handleTransferOwnership)
	mux.handle("POST /api/v1/me/password", signedIn.Sensitive().DemoDenied(), s.handleChangePassword)
	// Sign out everywhere (route-authorization-policy): a person's own decision,
	// from a recently confirmed session; it revokes API tokens too.
	mux.handle("POST /api/v1/me/sign-out-everywhere", signedIn.SessionOnly().Recent().DemoDenied(), s.handleSignOutEverywhere)
	mux.handle("POST /api/v1/auth/password-reset", public("the forgotten-password request comes from someone signed out").DemoDenied(), s.handleRequestPasswordReset)
	mux.handle("GET /api/v1/password-resets/{token}", public("the holder of a reset link is signed out").DemoDenied(), s.handlePreviewReset)
	mux.handle("POST /api/v1/password-resets/{token}", public("the holder of a reset link is signed out").DemoDenied(), s.handleUseReset)
}

// userError maps the auth package's administration errors onto the envelope.
func (s *Server) userError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, auth.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "account not found")
	case errors.Is(err, auth.ErrSelfAction):
		writeError(w, http.StatusConflict, "self_action", err.Error())
	case errors.Is(err, auth.ErrForbidden):
		writeError(w, http.StatusForbidden, "forbidden", err.Error())
	case errors.Is(err, auth.ErrAccountDeactivated):
		writeError(w, http.StatusConflict, "account_deactivated", err.Error())
	case errors.Is(err, auth.ErrAccountActive):
		writeError(w, http.StatusConflict, "account_active", err.Error())
	case errors.Is(err, auth.ErrConfirmationMismatch):
		writeError(w, http.StatusBadRequest, "confirmation_mismatch", err.Error())
	case errors.Is(err, auth.ErrInvalidRole):
		writeError(w, http.StatusBadRequest, "invalid_input", "role: "+err.Error())
	case errors.Is(err, auth.ErrInvalidResetExpiry):
		writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
	case errors.Is(err, auth.ErrWeakPassword):
		writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
	case errors.Is(err, auth.ErrInvalidCredentials):
		writeError(w, http.StatusForbidden, "invalid_credentials", "the password is not correct")
	case errors.Is(err, auth.ErrResetInvalid):
		writeError(w, http.StatusNotFound, "reset_invalid", err.Error())
	default:
		s.internal(w, err)
	}
}

// adminActor answers 429 once the acting account used its hourly budget of
// mutating administration requests (design D9); the route policy already
// refused members. It returns nil when it answered.
func (s *Server) adminActor(w http.ResponseWriter, r *http.Request) *auth.User {
	u := userFrom(r.Context())
	if !s.adminLimiter.allow(u.ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many administrative actions, try again later")
		return nil
	}
	return u
}

func (s *Server) handleListUsers(w http.ResponseWriter, r *http.Request) {
	list, err := s.auth.ListUsers(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"users": list})
}

// writeAdminUser answers an admin change of one account: the account, or the
// error userError maps.
func (s *Server) writeAdminUser(w http.ResponseWriter, u *auth.AdminUser, err error) {
	if err != nil {
		s.userError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"user": u})
}

func (s *Server) handleSetRole(w http.ResponseWriter, r *http.Request) {
	actor := s.adminActor(w, r)
	if actor == nil {
		return
	}
	var in struct {
		Role string `json:"role"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	u, err := s.auth.SetRole(r.Context(), actor.ID, r.PathValue("id"), in.Role)
	s.writeAdminUser(w, u, err)
}

func (s *Server) handleDeactivate(w http.ResponseWriter, r *http.Request) {
	actor := s.adminActor(w, r)
	if actor == nil {
		return
	}
	u, err := s.auth.Deactivate(r.Context(), actor.ID, r.PathValue("id"))
	if err != nil {
		s.userError(w, err)
		return
	}
	// Sessions and tokens are gone; end the open streams now so the devices
	// learn it at once (their reconnect gets 401), and the relay opt-ins of
	// those sessions (revoked-device-wipe D7).
	s.sync.Notifier().CloseUser(u.ID)
	s.relayEndRevoked(r.Context(), u.ID)
	writeJSON(w, http.StatusOK, map[string]any{"user": u})
}

func (s *Server) handleReactivate(w http.ResponseWriter, r *http.Request) {
	actor := s.adminActor(w, r)
	if actor == nil {
		return
	}
	u, err := s.auth.Reactivate(r.Context(), actor.ID, r.PathValue("id"))
	if err == nil {
		s.dropEndedApps(r.Context(), u.ID)
	}
	s.writeAdminUser(w, u, err)
}

func (s *Server) handleDeleteUser(w http.ResponseWriter, r *http.Request) {
	actor := s.adminActor(w, r)
	if actor == nil {
		return
	}
	var in struct {
		ConfirmEmail string `json:"confirmEmail"`
	}
	if err := readOptionalJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	id := r.PathValue("id")
	// The deletion unassigns the account's tasks in other owners' projects;
	// observers (webhooks) learn those changes once it committed.
	ctx, deletion := opsync.WithAccountDeletion(r.Context())
	// Workspaces the account owned pass to an admin or the server owner, or go
	// (OpenSpec change workspaces, design D10); each is audited.
	var handovers []opsync.WorkspaceHandover
	ctx = opsync.WithWorkspaceHandovers(ctx, &handovers)
	// Its forms' unconfirmed submissions go with it, and then their files.
	pending := s.pendingFormFiles(ctx, id)
	notify, err := s.auth.DeleteUser(ctx, actor.ID, id, in.ConfirmEmail)
	if err != nil {
		s.userError(w, err)
		return
	}
	s.removeFormFiles(pending)
	for _, h := range handovers {
		if h.NewOwner == "" {
			s.audit.Record(ctx, audit.WorkspaceDeleted(actor.ID, h.WorkspaceID))
		} else {
			s.audit.Record(ctx, audit.WorkspaceTransferred(actor.ID, h.NewOwner, h.WorkspaceID))
		}
	}
	s.sync.ObserveAccountDeletion(ctx, deletion)
	s.sync.Notifier().CloseUser(id)
	// Its relay opt-ins went with the account; their streams close too (revoked-device-wipe D7).
	if s.relayHub != nil {
		s.relayHub.CloseAccount(id)
	}
	// Their own assistant keys go with the account (in-app-assistant D4).
	if s.assistant != nil {
		if err := s.assistant.Store.RemoveUserKeys(id); err != nil {
			s.log.Error("assistant keys of a deleted account not removed", "err", err)
		}
	}
	// The profile picture goes with the account (settings-refresh D10).
	s.removeAvatar(id)
	// Members of projects the account owned or joined re-sync their membership.
	s.sync.NotifyMembership(notify)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleIssueReset(w http.ResponseWriter, r *http.Request) {
	actor := s.adminActor(w, r)
	if actor == nil {
		return
	}
	var in struct {
		ExpiresInHours *float64 `json:"expiresInHours"`
		Send           bool     `json:"send"`
	}
	if err := readOptionalJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	ttl := auth.DefaultResetTTL
	if in.ExpiresInHours != nil {
		h := *in.ExpiresInHours
		if h != float64(int64(h)) || h < 1 || h > 72 {
			writeError(w, http.StatusBadRequest, "invalid_input", "expiresInHours: "+auth.ErrInvalidResetExpiry.Error())
			return
		}
		ttl = time.Duration(h) * time.Hour
	}
	var msg mail.Message
	origin := s.publicOrigin(r)
	if in.Send {
		// Sending by email (OpenSpec `outgoing-email` D6): the administrator never
		// handles the secret; a failure leaves no link pending.
		if !s.mailEnabled(r.Context()) {
			writeError(w, http.StatusConflict, "smtp_disabled", "outgoing email is not configured")
			return
		}
		if origin = s.mailLinkOrigin(w); origin == "" {
			return
		}
		target, err := s.auth.UserByID(r.Context(), r.PathValue("id"))
		if err != nil {
			s.userError(w, err)
			return
		}
		msg = mail.Message{Kind: mail.KindPasswordReset, To: target.Email, Lang: mail.LangFrom(r.Header.Get("Accept-Language")),
			Origin: origin, UserID: target.ID, ActorID: actor.ID, Vars: mail.Vars{Expiry: ttl}}
		if s.mail.Limited(r.Context(), msg) {
			s.mailSendError(w, mail.ErrRateLimited)
			return
		}
	}
	pr, secret, err := s.auth.IssuePasswordReset(r.Context(), actor.ID, r.PathValue("id"), ttl)
	if err != nil {
		s.userError(w, err)
		return
	}
	link := origin + "/reset/" + secret
	if in.Send {
		msg.Vars.Link = link
		if err := s.mail.Send(r.Context(), msg); err != nil {
			if rerr := s.auth.RevokePasswordReset(context.WithoutCancel(r.Context()), pr.ID); rerr != nil {
				s.log.Error("revoke unsent reset link", "err", rerr)
			}
			s.mailSendError(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, map[string]any{"expiresAt": pr.ExpiresAt, "sent": true})
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"expiresAt": pr.ExpiresAt, "link": link})
}

func (s *Server) handleTransferOwnership(w http.ResponseWriter, r *http.Request) {
	actor := s.adminActor(w, r)
	if actor == nil {
		return
	}
	var in struct {
		Password string `json:"password"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	u, err := s.auth.TransferOwnership(r.Context(), actor.ID, r.PathValue("id"), in.Password)
	s.writeAdminUser(w, u, err)
}

func (s *Server) handleChangePassword(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	if !s.passwordLimiter.allow(u.ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many password changes, try again later")
		return
	}
	var in struct {
		CurrentPassword string `json:"currentPassword"`
		NewPassword     string `json:"newPassword"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	keep := ""
	if sess := sessionFrom(r.Context()); sess != nil {
		keep = sess.TokenHash
	}
	if err := s.endingDevices(r.Context(), u.ID, func() error {
		return s.auth.ChangePassword(r.Context(), u.ID, in.CurrentPassword, in.NewPassword, keep)
	}); err != nil {
		s.userError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// handleSignOutEverywhere ends every session of the account (this one too),
// forgets its remembered browsers and revokes its API tokens and app
// passwords, then closes its open event streams so devices learn it at once.
func (s *Server) handleSignOutEverywhere(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	if err := s.endingDevices(r.Context(), u.ID, func() error { return s.auth.SignOutEverywhere(r.Context(), u.ID) }); err != nil {
		s.internal(w, err)
		return
	}
	s.sync.Notifier().CloseUser(u.ID)
	s.relayEndRevoked(r.Context(), u.ID)
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: "", Path: "/", MaxAge: -1, HttpOnly: true, Secure: s.cfg.SecureCookies(), SameSite: http.SameSiteLaxMode})
	http.SetCookie(w, &http.Cookie{Name: trustCookie, Value: "", Path: "/api/v1/auth", MaxAge: -1, HttpOnly: true, Secure: s.cfg.SecureCookies(), SameSite: http.SameSiteLaxMode})
	w.WriteHeader(http.StatusNoContent)
}

// handlePreviewReset is public: the holder of a reset link is not signed in.
// It has the reset limiter and every failure is the same 404.
func (s *Server) handlePreviewReset(w http.ResponseWriter, r *http.Request) {
	if !allowAttempt(w, r, s.resetLimiter) {
		return
	}
	p, err := s.auth.PreviewPasswordReset(r.Context(), r.PathValue("token"))
	if err != nil {
		s.userError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, p)
}

func (s *Server) handleUseReset(w http.ResponseWriter, r *http.Request) {
	if !allowAttempt(w, r, s.resetLimiter) {
		return
	}
	if !s.originAllowed(r) {
		writeError(w, http.StatusForbidden, "bad_origin", "cross-site request rejected")
		return
	}
	var in struct {
		Password string `json:"password"`
	}
	if err := readJSONLimit(r, &in, 1<<16); err != nil {
		badBody(w, err)
		return
	}
	// Whose link it is, for the devices it ends; ResetPassword checks the link.
	uid := ""
	if p, err := s.auth.PreviewPasswordReset(r.Context(), r.PathValue("token")); err == nil {
		uid = p.UserID
	}
	if err := s.endingDevices(r.Context(), uid, func() error {
		return s.auth.ResetPassword(r.Context(), r.PathValue("token"), in.Password)
	}); err != nil {
		s.userError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// resetMinDuration pads every self-service reset answer so the response time
// does not reveal whether the address has an account (design D5).
var resetMinDuration = 200 * time.Millisecond

// handleRequestPasswordReset is the anonymous "Forgot password?" request: always
// 202 with the same body; a link is mailed only for an active account while
// password sign-in is allowed.
func (s *Server) handleRequestPasswordReset(w http.ResponseWriter, r *http.Request) {
	if !s.mailEnabled(r.Context()) {
		writeError(w, http.StatusNotFound, "smtp_disabled", "password reset by email is not available on this server")
		return
	}
	origin := s.mailLinkOrigin(w)
	if origin == "" {
		return
	}
	if !s.originAllowed(r) {
		writeError(w, http.StatusForbidden, "bad_origin", "cross-site request rejected")
		return
	}
	var in struct {
		Email string `json:"email"`
	}
	if err := readJSON(r, &in); err != nil {
		badBodyWith(w, err, "invalid_input", "a JSON body with an email is required")
		return
	}
	addr, err := netmail.ParseAddress(strings.TrimSpace(in.Email))
	if err != nil || addr.Name != "" || len(in.Email) > 320 {
		writeError(w, http.StatusBadRequest, "invalid_input", "email: enter one valid address")
		return
	}
	if !s.resetLimiter.allow(clientIP(r)) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, try again in a minute")
		return
	}
	start := time.Now()
	defer func() {
		if d := resetMinDuration - time.Since(start); d > 0 {
			time.Sleep(d)
		}
		writeJSON(w, http.StatusAccepted, map[string]any{"ok": true})
	}()
	if s.auth.SSOOnly(r.Context()) {
		return
	}
	// The lookup and the mail delivery run after the answer: a send to an
	// existing account takes longer than the padding, so doing it in line
	// told which addresses have accounts (password-reset-timing).
	ctx := context.WithoutCancel(r.Context())
	msg := mail.Message{Kind: mail.KindPasswordReset, To: strings.ToLower(addr.Address), Lang: mail.LangFrom(r.Header.Get("Accept-Language")),
		Origin: origin, Vars: mail.Vars{Expiry: auth.DefaultResetTTL}}
	s.background.Go(func() {
		s.sendPasswordReset(ctx, msg, addr.Address, origin)
	})
}

// sendPasswordReset issues and mails a self-service reset link, revoking it
// when the message cannot be sent. Nothing happens for an unknown, inactive or
// rate-limited address.
func (s *Server) sendPasswordReset(ctx context.Context, msg mail.Message, address, origin string) {
	if s.mail.Limited(ctx, msg) {
		return
	}
	u, pr, secret, err := s.auth.RequestPasswordReset(ctx, address)
	if err != nil {
		s.log.Error("password reset request", "err", err)
		return
	}
	if u == nil {
		return
	}
	msg.To, msg.UserID, msg.Vars.Link = u.Email, u.ID, origin+"/reset/"+secret
	if err := s.mail.Send(ctx, msg); err != nil {
		if rerr := s.auth.RevokePasswordReset(ctx, pr.ID); rerr != nil {
			s.log.Error("revoke unsent reset link", "err", rerr)
		}
	}
}
