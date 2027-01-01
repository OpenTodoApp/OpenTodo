package httpapi

import (
	"errors"
	"net/http"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/config"
)

// Health, sign-in, sign-out, the current user and API tokens.

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	if _, err := s.auth.UserCount(r.Context()); err != nil {
		writeError(w, http.StatusServiceUnavailable, "unhealthy", "database unavailable")
		return
	}
	// app_sign_in tells the OpenTodo app this server has its sign-in routes
	// (app-sign-in), whatever the version string of a dev build; app_sso tells
	// the Android and iPhone apps that single sign-on can run in the system
	// browser and be redeemed in their web view (app-sso-system-browser D4).
	// The version is empty without a session or token (hide-version-before-sign-in);
	// the field stays, because the Android and iPhone apps require it.
	// device_sign_in tells a device without a keyboard it can offer device
	// sign-in (device-sign-in), false on a demo instance, which refuses it.
	writeJSON(w, http.StatusOK, map[string]any{"status": "ok", "version": s.versionFor(r), "app_sign_in": true, "app_sso": true, "device_sign_in": !s.cfg.Demo})
}

// versionFor is the server's version for a request with a valid session or API
// token, and "" for anyone else (hide-version-before-sign-in): a visitor does not
// learn which release, and so which known flaws, the server runs.
func (s *Server) versionFor(r *http.Request) string {
	if u, _, _, err := s.authenticateSession(r); err != nil || u == nil {
		return ""
	}
	return s.version
}

func (s *Server) handleAuthStatus(w http.ResponseWriter, r *http.Request) {
	allowed, err := s.auth.SignupAllowed(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	count, _ := s.auth.UserCount(r.Context())
	u, sess, viaCookie, err := s.authenticateSession(r)
	if err != nil {
		s.internal(w, err)
		return
	}
	out := map[string]any{
		"setupRequired": count == 0,
		// A configured OPENTODO_SETUP_TOKEN guards the first account (OpenSpec
		// change owner-bootstrap); false once an owner exists.
		"setupTokenRequired": count == 0 && s.auth.SetupTokenRequired(),
		"signupAllowed":      allowed,
		"authenticated":      u != nil,
		"user":               u,
		// Empty until signed in (hide-version-before-sign-in).
		"version":           "",
		"passkeysAvailable": s.cfg.PasskeysAvailable(),
		// The host passkeys are bound to (OPENTODO_BASE_URL's), so a page opened at
		// another host can say so; public information, empty without a base URL.
		"passkeyDomain": s.cfg.RPID(),
		"oidc":          s.oidcStatus(r.Context()),
		"outgoingEmail": map[string]bool{"enabled": s.mailEnabled(r.Context())},
		// The instance's name and logo (instance-branding): public, like the page.
		"branding": brandingJSON(s.branding(r)),
	}
	// Without a token, a client outside the local network needs the setup code
	// from the server log (trusted-client-identity), and so does a page under a
	// domain name while no OPENTODO_BASE_URL is set (host-check-without-base-url);
	// setupCodeForHost says it is the second reason, so the screen can say so.
	from := setupFrom(r)
	out["setupCodeRequired"] = count == 0 && s.auth.SetupCodeNeeded(from)
	out["setupCodeForHost"] = count == 0 && from.UnverifiedHost && s.auth.SetupCodeOnlyForHosts()
	if s.hosted {
		// A hosted tenant (multi-tenant-host D4): the app hides the operator's panels.
		out["hosted"] = true
	}
	if s.demo != nil {
		// Demo instance (OpenSpec `demo-sandboxes`): a sandbox-creation token, the
		// sandbox lifetimes and the next reset; no credentials.
		out["demo"] = s.demo.Info()
	}
	if u != nil {
		st, err := s.auth.MFAStatusFor(r.Context(), u, sess != nil)
		if err != nil {
			s.internal(w, err)
			return
		}
		out["mfa"] = st
		// The web app reads its profile here (OpenSpec `e2ee`, design D5/D9).
		out["encryption"] = s.encryptionStatus(r.Context(), u.ID)
		out["version"] = s.version
		out["minClientVersion"] = MinClientVersion
		// The instance themes' version (theme-instance-default D3): devices read them again when it grows.
		out["themes"] = map[string]int64{"version": s.themesVersion(r)}
		// What a click on a task does for accounts that have not chosen (click-default D2).
		out["rowClick"] = map[string]string{"default": s.rowClickDefault(r)}
	}
	if err := s.deviceRevocation(r, out, sess, u == nil && viaCookie); err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// deviceRevocation adds what lets a device remove its local copy once its
// session is revoked (OpenSpec change revoked-device-wipe, design D3): a
// signed-in browser session's wipe key, and for the cookie of a revoked session
// the proof made with that key. Only the device that holds the key can check
// it, so an answer from anything else wipes nothing.
func (s *Server) deviceRevocation(r *http.Request, out map[string]any, sess *auth.Session, refusedCookie bool) error {
	if sess != nil {
		key, err := s.auth.WipeKey(r.Context(), sess.TokenHash)
		if errors.Is(err, auth.ErrNotFound) {
			return nil
		}
		if err != nil {
			return err
		}
		out["wipeKey"] = key
		return nil
	}
	if !refusedCookie || s.demo != nil {
		return nil
	}
	c, err := r.Cookie(sessionCookie)
	if err != nil {
		return nil
	}
	proof, err := s.auth.RevokedProof(r.Context(), c.Value)
	if errors.Is(err, auth.ErrNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	out["revoked"] = map[string]string{"proof": proof}
	return nil
}

type credentials struct {
	Email    string `json:"email"`
	Name     string `json:"name"`
	Password string `json:"password"`
	// Invitation is an optional invitation secret that admits one member while
	// sign-up is closed (OpenSpec `invitations`).
	Invitation string `json:"invitation"`
	// ProjectInvite is an optional project invite link secret: the new account
	// joins that project (OpenSpec `project-invite-links`).
	ProjectInvite string `json:"projectInvite"`
	// WorkspaceInvite is an optional workspace invite link secret: the new
	// account joins that workspace (OpenSpec change workspaces).
	WorkspaceInvite string `json:"workspaceInvite"`
	// SetupToken must accompany the first registration when OPENTODO_SETUP_TOKEN
	// is set (OpenSpec `owner-bootstrap`); ignored afterwards.
	SetupToken string `json:"setupToken"`
}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	if !allowAttempt(w, r, s.registerLimiter) {
		return
	}
	if !s.originAllowed(r) {
		writeError(w, http.StatusForbidden, "bad_origin", "cross-site request rejected")
		return
	}
	var c credentials
	if err := readJSON(r, &c); err != nil {
		badBody(w, err)
		return
	}
	// In SSO-only mode new accounts come from the provider, never a password
	// form (the first account is the owner and can always be created).
	if n, err := s.auth.UserCount(r.Context()); err == nil && n > 0 && s.auth.SSOOnly(r.Context()) {
		writeError(w, http.StatusForbidden, "sso_required", auth.ErrSSORequired.Error())
		return
	}
	if c.WorkspaceInvite != "" {
		if c.Invitation != "" || c.ProjectInvite != "" {
			writeError(w, http.StatusBadRequest, "invalid_input", "send one of invitation, projectInvite or workspaceInvite")
			return
		}
		s.registerWithWorkspaceInvite(w, r, c)
		return
	}
	if c.ProjectInvite != "" {
		if c.Invitation != "" {
			writeError(w, http.StatusBadRequest, "invalid_input", "send either invitation or projectInvite, not both")
			return
		}
		s.registerWithProjectInvite(w, r, c)
		return
	}
	// Open sign-up on a server that can send mail verifies the address first
	// (OpenSpec `outgoing-email` D4); invitations and the first account never do.
	if c.Invitation == "" && s.auth.OpenSignup() && s.mailEnabled(r.Context()) {
		if n, err := s.auth.UserCount(r.Context()); err == nil && n > 0 {
			s.registerWithVerification(w, r, c)
			return
		}
	}
	// Without a setup token, a first registration from a public address needs
	// the setup code from the server log (trusted-client-identity).
	u, err := s.auth.RegisterFrom(r.Context(), c.Email, c.Name, c.Password, c.Invitation, c.SetupToken, setupFrom(r))
	switch {
	case errors.Is(err, auth.ErrSetupTokenInvalid):
		writeError(w, http.StatusForbidden, "setup_token_invalid", err.Error())
		return
	case errors.Is(err, auth.ErrSetupCodeInvalid), errors.Is(err, auth.ErrSetupHostUnverified):
		writeError(w, http.StatusForbidden, "setup_code_invalid", err.Error())
		return
	case errors.Is(err, auth.ErrMemberLimit):
		writeError(w, http.StatusForbidden, "limit_members", err.Error())
		return
	case errors.Is(err, auth.ErrSignupClosed):
		writeError(w, http.StatusForbidden, "signup_closed", err.Error())
		return
	case errors.Is(err, auth.ErrInvitationInvalid):
		writeError(w, http.StatusNotFound, "invitation_invalid", err.Error())
		return
	case errors.Is(err, auth.ErrInvitationEmailMismatch):
		writeError(w, http.StatusForbidden, "invitation_email_mismatch", err.Error())
		return
	case errors.Is(err, auth.ErrEmailTaken):
		writeError(w, http.StatusConflict, "email_taken", err.Error())
		return
	case errors.Is(err, auth.ErrInvalidEmail), errors.Is(err, auth.ErrWeakPassword):
		writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
		return
	case err != nil:
		s.internal(w, err)
		return
	}
	if s.startSession(w, r, u, http.StatusCreated, false) {
		s.audit.Record(r.Context(), audit.LoginSucceeded(u.ID, u.Email, "register"))
	}
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	// Only failures count against the address (trusted-client-identity).
	ip := clientIP(r)
	if blocked, first := s.limiter.check(ip); blocked {
		// One event per window and address once limiting kicks in, instead of one
		// per refused attempt, so credential stuffing cannot flood the log.
		if first {
			s.audit.Record(r.Context(), audit.LoginFailed("", "", audit.ReasonRateLimited))
		}
		refuseLimited(w, s.limiter, ip, "too many attempts, try again later")
		return
	}
	if !s.originAllowed(r) {
		writeError(w, http.StatusForbidden, "bad_origin", "cross-site request rejected")
		return
	}
	var c credentials
	if err := readJSON(r, &c); err != nil {
		badBody(w, err)
		return
	}
	key, err := s.loginAccountKey(r.Context(), c.Email)
	if err != nil {
		s.internal(w, err)
		return
	}
	if s.accountLocked(w, r, key) {
		return
	}
	u, err := s.auth.Authenticate(r.Context(), c.Email, c.Password)
	if errors.Is(err, auth.ErrInvalidCredentials) {
		s.limiter.hit(ip)
		s.accountLimiter.hit(key)
		if f, ok := errors.AsType[*auth.LoginFailure](err); ok {
			s.audit.Record(r.Context(), audit.LoginFailed(f.UserID, f.Email, f.Reason))
		}
		writeError(w, http.StatusUnauthorized, "invalid_credentials", err.Error())
		return
	}
	if errors.Is(err, auth.ErrAccountDeactivated) {
		if d, ok := errors.AsType[*auth.DeactivatedLogin](err); ok {
			s.audit.Record(r.Context(), audit.LoginFailed(d.UserID, d.Email, audit.ReasonDeactivated))
		}
		writeError(w, http.StatusForbidden, "account_deactivated", "this account has been deactivated; ask the server owner or an admin")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	// SSO-only mode: members must use the provider (oidc-login D6).
	if s.ssoRequired(w, r, u) {
		return
	}
	// An enrolled account needs its second factor, unless this browser was
	// remembered (mfa-totp D3, D6).
	if done := s.secondStep(w, r, u, "password"); done {
		return
	}
	if s.startSession(w, r, u, http.StatusOK, false) {
		s.audit.Record(r.Context(), audit.LoginSucceeded(u.ID, u.Email, "password"))
	}
}

// startSession issues the session cookie and answers with the user. mfa marks
// the second factor as satisfied for the session. It reports whether the
// session was created.
func (s *Server) startSession(w http.ResponseWriter, r *http.Request, u *auth.User, status int, mfa bool) bool {
	if _, ok := s.issueSession(w, r, u, mfa); !ok {
		return false
	}
	writeJSON(w, status, map[string]any{"user": u})
	return true
}

// issueSession creates the session and sets its cookie without writing a body
// (the provider callback redirects instead). It returns the cookie value.
func (s *Server) issueSession(w http.ResponseWriter, r *http.Request, u *auth.User, mfa bool) (string, bool) {
	secret, exp, err := s.auth.CreateSessionMFA(r.Context(), u.ID, r.UserAgent(), mfa)
	if errors.Is(err, auth.ErrAccountDeactivated) {
		writeError(w, http.StatusForbidden, "account_deactivated", "this account has been deactivated; ask the server owner or an admin")
		return "", false
	}
	if err != nil {
		s.internal(w, err)
		return "", false
	}
	http.SetCookie(w, &http.Cookie{
		Name: sessionCookie, Value: secret, Path: "/", Expires: exp,
		HttpOnly: true, Secure: s.secureCookie(r), SameSite: http.SameSiteLaxMode,
	})
	// A successful sign-in clears the account's failed attempts.
	s.accountLimiter.reset(accountKey(u.ID))
	return secret, true
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	// Signing out acts on the session cookie without requiring a valid one, so
	// the policy layer's cross-site check does not run: a request a browser
	// marks as coming from another site (a sibling subdomain is same-site, so
	// SameSite=Lax still sends the cookie) must not end the session or clear
	// the cookie. A request naming neither header comes from a non-browser
	// client such as `ot logout` and keeps working (public route matrix).
	// A page signing out at its own address is not cross-site, even when
	// OPENTODO_BASE_URL now names another host (#3924): after a domain move,
	// apps still open at the old address must be able to sign out.
	if s.crossSiteDeclared(r) && !originIsRequestHost(r) {
		writeError(w, http.StatusForbidden, "bad_origin", "cross-site request rejected")
		return
	}
	redirect := ""
	if c, err := r.Cookie(sessionCookie); err == nil {
		u, lookupErr := s.auth.UserBySession(r.Context(), c.Value)
		// The identity-token hint is read before the session (and the hint with
		// it) is deleted; only sessions that started through the provider have one.
		idToken, viaProvider, _ := s.auth.SessionIDToken(r.Context(), c.Value)
		// Devices this session opted in stop answering AI connectors (mcp-device-relay).
		if sess, err := s.auth.LookupSession(r.Context(), c.Value); err == nil && sess.User != nil {
			s.relayEndSession(r.Context(), sess.User.ID, sess.TokenHash)
		}
		if err := s.auth.DeleteSession(r.Context(), c.Value); err == nil && lookupErr == nil {
			s.audit.Record(r.Context(), audit.Logout(u.ID))
			if viaProvider {
				redirect = s.providerLogoutURL(r, idToken)
			}
		}
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookie, Value: "", Path: "/", MaxAge: -1, HttpOnly: true, Secure: s.secureCookie(r), SameSite: http.SameSiteLaxMode})
	// The browser drops its HTTP cache (attachments, profile pictures) for
	// this site; browsers honour it on https and localhost
	// (attachment-client-hardening D2).
	w.Header().Set("Clear-Site-Data", `"cache"`)
	// Provider sign-out (oidc-login D7): the local session is already gone; the
	// client follows the redirect to the provider's end-session endpoint.
	if redirect != "" {
		writeJSON(w, http.StatusOK, map[string]any{"redirect": redirect})
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// baseURLMailWarning tells the owner why emailed links are refused: they are
// built from OPENTODO_BASE_URL only (harden-links-and-sharing).
var baseURLMailWarning = config.Warning{Variable: "OPENTODO_BASE_URL",
	Message: "outgoing email is configured but no base URL is set, so password resets, sign-up verification and invitations are not sent by email. Set OPENTODO_BASE_URL to the address people open OpenTodo at, such as https://todo.example.com, and restart."}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	st, err := s.auth.MFAStatusFor(r.Context(), u, sessionFrom(r.Context()) != nil)
	if err != nil {
		s.internal(w, err)
		return
	}
	authInfo, err := s.credentialInfo(r)
	if err != nil {
		s.internal(w, err)
		return
	}
	// encryption and minClientVersion: OpenSpec `e2ee` (design D8, D9); auth:
	// `agent-ready-cli` (design D7).
	out := map[string]any{"user": u, "mfa": st,
		"encryption": s.encryptionStatus(r.Context(), u.ID), "minClientVersion": MinClientVersion, "auth": authInfo}
	// Attachment limits and this account's usage (attachments D5), for the device's checks.
	if info, err := s.attachmentInfo(r.Context(), u.ID); err == nil {
		out["attachments"] = info
	}
	// Whether maps are on for the server (task-locations D6); each user's own
	// switch is the synced user_prefs.maps.
	out["maps"] = s.mapRoutes.Available(r.Context())
	// Whether the owner connected a speech-to-text service, and its host
	// (settings-refresh D7), for the Voice capture card's recogniser choice.
	out["speech"] = s.speech.Status(r)
	// Projects kept away from AI assistants (agent-planning-fields D9), cached by
	// the app like memberships.
	out["agent_excluded_projects"] = s.agentExcludedProjects(r)
	// Whether automation rules run on this server and whether this user paused
	// theirs (automation-rules D9).
	out["automations"] = s.automationsStatus(r.Context(), u.ID)
	// The Day parts preference (day-parts D5), so a client without the synced
	// preferences (the CLI) reads quick-add lines as the app does.
	// The Time format preference (me-time-format), so a client without the
	// synced preferences shows times as the app does: "12h", "24h", or
	// "system" (follow the device's language), also when it was never set.
	out["time_format"] = "system"
	// The Favourites (me-favourites), the stored kind:id entries in order, so a
	// client without the synced preferences lists what the user pinned.
	out["favourites"] = []string{}
	if prefs, err := s.sync.Get(r.Context(), u.ID, "user_prefs", "me"); err == nil {
		if f := idOf(prefs["time_format"]); f == "12h" || f == "24h" {
			out["time_format"] = f
		}
		if f := agenttools.FavouriteEntries(idOf(prefs["favourites"])); len(f) > 0 {
			out["favourites"] = f
		}
		out["day_parts"] = idOf(prefs["day_parts"]) == "on"
		// And Energy levels (task-energy D3), for the CLI's `~deep` tokens.
		out["energy_levels"] = idOf(prefs["energy"]) == "on"
		// And Time sectors (time-sectors D8), for the CLI's sector phrases.
		out["time_sectors"] = idOf(prefs["time_sectors"]) == "on"
		// And Complete subtasks with parent (keep-open-subtasks D4): `ot done`
		// completes a task's open subtasks unless the user keeps them.
		out["keep_open_subtasks"] = idOf(prefs["complete_subtasks"]) == "keep"
	}
	// Today's closed list (today-closed-list D7): the limit and today's chosen
	// tasks, so the CLI fills Today's slots as the app does.
	out["closed_list"] = s.closedListInfo(r.Context(), u.ID)
	// Configuration problems the server started despite (trusted-proxies-lenient):
	// for the owner's own session only, never for members, admins or API tokens.
	if u.Role == auth.RoleOwner && tokenFrom(r.Context()).ID == "" {
		warnings := append([]config.Warning{}, s.cfg.Warnings...)
		if s.cfg.Origin() == "" && s.mailEnabled(r.Context()) {
			warnings = append(warnings, baseURLMailWarning)
		}
		out["config_warnings"] = warnings
	}
	// A token limited to chosen workspaces gets only what a client needs to
	// start (token-workspaces-me D1): nothing that may describe the rest of the
	// account, and any field added later stays out until listed here.
	if sessionFrom(r.Context()) == nil && tokenFrom(r.Context()).Workspaces != nil {
		for k := range out {
			if !limitedTokenMeFields[k] {
				delete(out, k)
			}
		}
	}
	writeJSON(w, http.StatusOK, out)
}

// limitedTokenMeFields are the members of GET /api/v1/me a token limited to
// chosen workspaces receives (token-workspaces-me D1): the user, the
// credential, the encryption state and the person's own preferences.
var limitedTokenMeFields = map[string]bool{
	"user": true, "auth": true, "encryption": true, "minClientVersion": true,
	"time_format": true, "day_parts": true, "energy_levels": true, "time_sectors": true, "keep_open_subtasks": true,
}

// credentialInfo describes how the request authenticated (agent-ready-cli D7):
// method session or token, the scope and, for tokens, the token's id and name,
// never its secret. For an agent token it adds whether writes are allowed right
// now (both switches), since the switch route itself refuses agent tokens.
func (s *Server) credentialInfo(r *http.Request) (map[string]any, error) {
	tok := tokenFrom(r.Context())
	if tok.ID == "" {
		return map[string]any{"method": "session", "scope": auth.ScopeFull}, nil
	}
	out := map[string]any{"method": "token", "scope": tok.Scope, "token_id": tok.ID, "token_name": tok.Name}
	if tok.Scope == auth.ScopeAgent && s.agentAccess != nil {
		c, err := s.agentCaller(r.Context(), userFrom(r.Context()), tok)
		if err != nil {
			return nil, err
		}
		out["writes_allowed"] = c.CanWrite()
		if d := c.WriteDenial(); d != "" {
			out["writes_denied"] = d
		}
	}
	return out, nil
}

func (s *Server) handleListTokens(w http.ResponseWriter, r *http.Request) {
	list, err := s.auth.ListTokens(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"tokens": list})
}

func (s *Server) handleCreateToken(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name  string `json:"name"`
		Scope string `json:"scope"`
		// Workspaces limits the token to these workspaces (token-workspaces);
		// absent or null covers every workspace.
		Workspaces *[]string `json:"workspaces"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	// An admin token is minted only by a person in a recently confirmed session
	// (the route policy checked the freshness), never by another token.
	if in.Scope == auth.ScopeAdmin && sessionFrom(r.Context()) == nil {
		writeError(w, http.StatusForbidden, "session_required", "an admin token can only be created from a signed-in session")
		return
	}
	var t *auth.Token
	var plain string
	var err error
	if in.Workspaces != nil {
		if !s.ownWorkspaces(w, r, *in.Workspaces) {
			return
		}
		t, plain, err = s.auth.CreateTokenIn(r.Context(), userFrom(r.Context()).ID, in.Name, in.Scope, *in.Workspaces)
	} else {
		t, plain, err = s.auth.CreateTokenScoped(r.Context(), userFrom(r.Context()).ID, in.Name, in.Scope)
	}
	if errors.Is(err, auth.ErrInvalidWorkspaces) {
		writeError(w, http.StatusBadRequest, "invalid_input", "workspaces: "+err.Error())
		return
	}
	if errors.Is(err, auth.ErrInvalidScope) {
		writeError(w, http.StatusBadRequest, "invalid_input", "scope: must be full, read, agent or admin")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"token": t, "secret": plain})
}

func (s *Server) handleDeleteToken(w http.ResponseWriter, r *http.Request) {
	if s.deviceRefused(w, r) {
		return
	}
	userID, id := userFrom(r.Context()).ID, r.PathValue("id")
	// A connected app's access token: its grant ends with it (connected-apps-list).
	grant, lookup := s.mcpOAuth.GrantByToken(r.Context(), id)
	err := s.auth.DeleteToken(r.Context(), userID, id)
	if errors.Is(err, auth.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "token not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	s.endGrantOfToken(r.Context(), userID, grant, lookup)
	s.dropAppOf(r.Context(), userID, id)
	w.WriteHeader(http.StatusNoContent)
}

// ownWorkspaces checks that every id names a workspace the person belongs to,
// answering 400 invalid_input when one does not (token-workspaces).
func (s *Server) ownWorkspaces(w http.ResponseWriter, r *http.Request, ids []string) bool {
	list, err := s.sync.Workspaces(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return false
	}
	mine := map[string]bool{}
	for _, ws := range list {
		mine[ws.ID] = true
	}
	for _, id := range ids {
		if !mine[id] {
			writeError(w, http.StatusBadRequest, "invalid_input", "workspaces: "+id+" is not one of your workspaces")
			return false
		}
	}
	return true
}
