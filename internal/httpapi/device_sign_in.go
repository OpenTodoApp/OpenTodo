package httpapi

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"slices"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/httpapi/httpx"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/mcpoauth"
)

// Device sign-in (OpenSpec change device-sign-in), modelled on RFC 8628. A
// device without a keyboard starts a sign-in at POST /api/v1/device/sign-in,
// shows the link as a QR code with the user code beside it, and polls
// POST /api/v1/device/token. A person opens the link on their phone, which
// signs in first when it has no session, and answers a confirmation; only
// that answer, a same-origin POST from a session, approves anything. The
// device then collects an access token of the scope the person gave (one hour)
// and a refresh token that rotates on every use. While nothing shows that the
// answer with these tokens arrived, the same request gets new ones
// (OpenSpec change device-lost-answer). None of it depends on the owner's MCP
// switch. Pending requests are in memory (device_pending.go); grants are in
// internal/mcpoauth (device.go).

const (
	deviceSignInPath  = "/api/v1/device/sign-in"
	deviceTokenPath   = "/api/v1/device/token"
	deviceSignOutPath = "/api/v1/device/sign-out"
	// devicePagePath is the address a person opens.
	devicePagePath   = "/device"
	deviceLookupPath = "/api/v1/me/device-sign-in/lookup"
	deviceAnswerPath = "/api/v1/me/device-sign-in"
	deviceCancelPath = "/api/v1/me/device-sign-in/cancel"
)

func (s *Server) registerDeviceSignInRoutes(mux *routes) {
	s.deviceStartLimiter = s.limit("device.start", deviceStartsPerMinute, time.Minute)
	s.devicePollLimiter = s.limit("device.poll", devicePollsPerMinute, time.Minute)
	s.deviceSignOutLimiter = s.limit("device.sign-out", deviceSignOutsPerMinute, time.Minute)
	s.deviceWrongAccount = s.limit("device.wrong.account", deviceWrongPerAccount, deviceWrongWindow)
	s.deviceWrongAddress = s.limit("device.wrong.address", deviceWrongPerAddress, time.Minute)
	// The device's own steps: it holds no session, its device code or refresh
	// token is the credential.
	mux.handle("POST "+deviceSignInPath, public("a device without a keyboard asks to be signed in; a person must approve it").DemoDenied(), s.handleDeviceStart)
	mux.handle("POST "+deviceTokenPath, public("the device code or refresh token is the credential").DemoDenied(), s.handleDeviceToken)
	mux.handle("POST "+deviceSignOutPath, public("the device's refresh token is the credential").DemoDenied(), s.handleDeviceSignOut)
	// The browser steps: a session in this browser, never a token, so a token
	// holder cannot approve a device; the answer is a same-origin POST, so the
	// link alone grants nothing. Approving needs a session confirmed within the
	// last ten minutes, as creating an API token does (D7); cancelling and
	// looking up do not.
	mux.handle("GET "+devicePagePath, signedIn.SessionOnly().SignInFirst().DemoDenied(), s.handleDevicePage)
	mux.handle("POST "+deviceLookupPath, signedIn.SessionOnly().DemoDenied(), s.handleDeviceLookup)
	mux.handle("POST "+deviceAnswerPath, signedIn.SessionOnly().Recent().DemoDenied(), s.handleDeviceApprove)
	mux.handle("POST "+deviceCancelPath, signedIn.SessionOnly().DemoDenied(), s.handleDeviceCancel)
}

// deviceCodeHash is how a device code is kept: SHA-256 hex.
func deviceCodeHash(code string) string {
	sum := sha256.Sum256([]byte(code))
	return hex.EncodeToString(sum[:])
}

// deviceError is an answer of the device's routes: the usual error envelope
// with the RFC's error codes. Only a device gets them, never the web app, so
// they need no translated message (errorcodes_test.go).
func deviceError(w http.ResponseWriter, code, message string) {
	writeError(w, http.StatusBadRequest, code, message)
}

// handleDeviceStart starts a sign-in: the device code, the user code and the
// address a person opens.
func (s *Server) handleDeviceStart(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	ip := clientIP(r)
	if allowed, _ := s.deviceStartLimiter.hit(ip); !allowed {
		refuseLimited(w, s.deviceStartLimiter, ip, "too many sign-ins started from this address, try again in a minute")
		return
	}
	var in struct {
		Device string `json:"device"`
		Scope  string `json:"scope"`
		// Workspaces are the ones the device asks for; absent or null is every
		// workspace of the person.
		Workspaces *[]string `json:"workspaces"`
	}
	if err := httpx.ReadJSONLimit(r, &in, 16<<10); err != nil {
		deviceError(w, "invalid_request", "the body must be a JSON object with device, scope and workspaces")
		return
	}
	scope, ok := deviceScopeOrDefault(in.Scope)
	if !ok {
		deviceError(w, "invalid_request", "scope must be read or full")
		return
	}
	asked, ok := deviceAsked(in.Workspaces)
	if !ok {
		deviceError(w, "invalid_request", "workspaces must name between 1 and 50 workspace ids")
		return
	}
	deviceCode := ids.Secret(32)
	userCode, err := s.devices.start(s.now(), prefixKey(ip, 64), deviceCodeHash(deviceCode), mcpoauth.CleanDeviceName(in.Device), scope, asked)
	switch {
	case errors.Is(err, errDeviceFull), errors.Is(err, errDeviceFullAddress):
		w.Header().Set("Retry-After", retryAfterSeconds(deviceCodeTTL))
		writeError(w, http.StatusTooManyRequests, "rate_limited", err.Error()+", try again later")
		return
	case err != nil:
		s.internal(w, err)
		return
	}
	uri := s.publicOrigin(r) + devicePagePath
	writeJSON(w, http.StatusOK, map[string]any{
		"device_code":               deviceCode,
		"user_code":                 displayUserCode(userCode),
		"verification_uri":          uri,
		"verification_uri_complete": uri + "?code=" + url.QueryEscape(displayUserCode(userCode)),
		"expires_in":                int(deviceCodeTTL / time.Second),
		"interval":                  int(deviceInterval / time.Second),
	})
}

// deviceTokenRequest is the body of POST /api/v1/device/token.
type deviceTokenRequest struct {
	GrantType    string `json:"grant_type"`
	DeviceCode   string `json:"device_code"`
	RefreshToken string `json:"refresh_token"`
}

// handleDeviceToken answers a device's poll or exchanges its refresh token.
func (s *Server) handleDeviceToken(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	ip := clientIP(r)
	if allowed, _ := s.devicePollLimiter.hit(ip); !allowed {
		refuseLimited(w, s.devicePollLimiter, ip, "too many requests from this address, try again in a minute")
		return
	}
	var in deviceTokenRequest
	if err := httpx.ReadJSONLimit(r, &in, 16<<10); err != nil {
		deviceError(w, "invalid_request", "the body must be a JSON object with grant_type and its fields")
		return
	}
	switch {
	case in.GrantType == deviceGrantType && in.DeviceCode != "":
		s.deviceCollect(w, r, in.DeviceCode)
	case in.GrantType == "refresh_token" && in.RefreshToken != "":
		s.deviceRefresh(w, r, in.RefreshToken)
	case in.GrantType == deviceGrantType:
		deviceError(w, "invalid_request", "device_code is required")
	case in.GrantType == "refresh_token":
		deviceError(w, "invalid_request", "refresh_token is required")
	default:
		deviceError(w, "invalid_request", "grant_type must be "+deviceGrantType+" or refresh_token")
	}
}

// deviceCollect answers a poll of the device code: the state of the sign-in,
// or, once a person approved, tokens of its grant.
func (s *Server) deviceCollect(w http.ResponseWriter, r *http.Request, deviceCode string) {
	res, d, wait := s.devices.poll(s.now(), deviceCodeHash(deviceCode))
	switch res {
	case pollPending:
		deviceError(w, "authorization_pending", "nobody has answered yet; ask again after the interval")
	case pollSlowDown:
		deviceError(w, "slow_down", "you asked too early; wait "+retryAfterSeconds(wait)+" seconds between requests")
	case pollDenied:
		deviceError(w, "access_denied", "the person cancelled the sign-in")
	case pollExpired:
		deviceError(w, "expired_token", "the sign-in was not approved in time; start again")
	case pollUnknown:
		deviceError(w, "invalid_grant", "the device code is unknown or was already used; start again")
	case pollApproved:
		// A device that hangs up does not stop it: it asks again.
		s.deviceHandOut(w, r.WithContext(context.WithoutCancel(r.Context())), d)
	}
}

// deviceHandOut makes the tokens of an approved sign-in: the grant on the first
// poll, and new tokens of the same grant on a later one, as long as the answer
// before it does not count as received (device-lost-answer D1). The pending
// sign-in is busy meanwhile, so one poll at a time makes tokens.
func (s *Server) deviceHandOut(w http.ResponseWriter, r *http.Request, d pendingDevice) {
	ctx := r.Context()
	var g mcpoauth.DeviceGrant
	var refresh string
	var err error
	first := d.grantID == ""
	if first {
		// A new grant removes the person's expired ones, so their apps go too.
		err = s.endingDevices(ctx, d.userID, func() (err error) {
			g, refresh, err = s.mcpOAuth.CreateDeviceGrant(ctx, d.userID, d.device, d.granted, d.workspaces, d.ended)
			return err
		})
		if err == nil {
			d.answer = mcpoauth.FirstDeviceAnswer(g, refresh)
		}
	} else if g, err = s.mcpOAuth.DeviceGrantByID(ctx, d.grantID); err == nil {
		refresh, d.answer, err = s.mcpOAuth.ReplaceFirstAnswer(ctx, d.grantID, d.answer, s.deleteTokenOf(ctx, d.userID))
		g.TokenID = ""
	}
	switch {
	case first && errors.Is(err, mcpoauth.ErrNotFound):
		// The person ended their sessions, changed or reset the password or
		// was deactivated after approving (design D5).
		s.devices.forget(d.hash)
		deviceError(w, "access_denied", "the sign-in was cancelled because the account's sessions ended")
		return
	case errors.Is(err, mcpoauth.ErrNotFound), errors.Is(err, mcpoauth.ErrReused):
		// The grant was ended, or its answer counts as received.
		s.devices.forget(d.hash)
		deviceError(w, "invalid_grant", "the device code is unknown or was already used; start again")
		return
	case err != nil:
		s.devices.settle(d)
		s.internal(w, err)
		return
	}
	d.grantID = g.ID
	access, ok := s.issueDeviceAccess(w, r, g)
	// Only now: a poll that replaced the answer before its access token was
	// attached would end up with this one.
	s.devices.settle(d)
	if !ok {
		return
	}
	writeDeviceTokens(w, access, refresh, g)
}

// deviceRefresh rotates the refresh token and mints a new access token. A
// refresh token that was already exchanged gets new tokens while the answer to
// that exchange does not count as received (device-lost-answer D1). After
// that, and for every older token, it revokes the grant: two holders of one
// token family mean one of them is not the device (RFC 6819 §5.2.2.3).
func (s *Server) deviceRefresh(w http.ResponseWriter, r *http.Request, plain string) {
	if g, access, refresh, ok := s.exchangeDeviceRefresh(w, r, plain); ok {
		writeDeviceTokens(w, access, refresh, g)
	}
}

// exchangeDeviceRefresh is deviceRefresh up to the tokens, one request at a
// time. It answers the device whenever it reports false.
func (s *Server) exchangeDeviceRefresh(w http.ResponseWriter, r *http.Request, plain string) (g mcpoauth.DeviceGrant, access, refresh string, ok bool) {
	s.deviceRefreshing.Lock()
	defer s.deviceRefreshing.Unlock()
	// Until the exchange, a device that hangs up stops the request: it may
	// already hold the answer to the one it sent instead.
	ctx := r.Context()
	g, err := s.mcpOAuth.DeviceGrantByRefresh(ctx, plain)
	exchanged := errors.Is(err, mcpoauth.ErrNotFound)
	if exchanged {
		g, err = s.mcpOAuth.DeviceGrantByUsedRefresh(ctx, plain)
	}
	switch {
	case errors.Is(err, mcpoauth.ErrNotFound):
		deviceFlow.invalidGrant(w, deviceFlow.gone)
		return g, "", "", false
	case err != nil:
		s.internal(w, err)
		return g, "", "", false
	}
	if !exchanged && s.mcpOAuth.LiveDevice(g) != nil {
		deviceError(w, "invalid_grant", "the refresh token has expired; sign in again")
		return g, "", "", false
	}
	revoke := func() error { return s.revokeDeviceGrant(ctx, g, true) }
	refresh, ok = s.rotateRefresh(w, deviceFlow,
		func() (string, error) {
			if !exchanged {
				next, err := s.mcpOAuth.RotateDeviceRefresh(ctx, g.ID, plain)
				if !errors.Is(err, mcpoauth.ErrReused) {
					return next, err
				}
			}
			// An exchanged token, or one that a parallel request exchanged
			// between the lookup and the rotation.
			next, err := s.mcpOAuth.AnswerRefreshAgain(ctx, g.ID, plain, s.deleteTokenOf(ctx, g.UserID))
			reused := errors.Is(err, mcpoauth.ErrReused)
			switch {
			case err == nil:
				g.TokenID = ""
				return next, nil
			case !exchanged && (reused || errors.Is(err, mcpoauth.ErrNotFound)):
				// A reuse that nothing explains: rotateRefresh ends the grant
				// and says so, as it did before.
				return "", mcpoauth.ErrReused
			case exchanged && reused:
				// A token whose answer was received, exchanged before the
				// newest answer or by an older version.
				if err := revoke(); err != nil {
					return "", err
				}
				return "", mcpoauth.ErrNotFound
			}
			return "", err
		},
		func() {
			if err := revoke(); err != nil {
				slog.Error("device sign-in: revoking a grant", "grant", g.ID, "err", err)
			}
		})
	if !ok {
		return g, "", "", false
	}
	// After it, the exchange is finished whether the device waits or not.
	access, ok = s.issueDeviceAccess(w, r.WithContext(context.WithoutCancel(ctx)), g)
	return g, access, refresh, ok
}

// revokeDeviceGrant ends a grant with its access token and takes the device's
// app off the person's list, recording mcp_oauth.refresh_reused when a reused
// refresh token is why and mcp_oauth.revoked otherwise. A client that hangs up
// does not stop it. A grant that is already gone is no error; after any other
// the device is still signed in, and the caller says so.
func (s *Server) revokeDeviceGrant(ctx context.Context, g mcpoauth.DeviceGrant, reused bool) error {
	ctx = context.WithoutCancel(ctx)
	err := s.mcpOAuth.RevokeDeviceGrant(ctx, g.UserID, g.ID, s.deleteTokenOf(ctx, g.UserID))
	if errors.Is(err, mcpoauth.ErrNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	s.dropAppOf(ctx, g.UserID, g.ID)
	if reused {
		s.audit.Record(ctx, audit.MCPOAuthDeviceRefreshReused(g.UserID, mcpoauth.DeviceClientID, g.Device))
		return nil
	}
	s.audit.Record(ctx, audit.MCPOAuthDeviceRevoked(g.UserID, mcpoauth.DeviceClientID, g.Device))
	return nil
}

// deleteTokenOf deletes one of userID's access tokens on the transaction that
// takes it off its grant.
func (s *Server) deleteTokenOf(ctx context.Context, userID string) func(*sql.Tx, string) error {
	return func(tx *sql.Tx, tokenID string) error { return s.auth.DeleteTokenTx(ctx, tx, userID, tokenID) }
}

// deviceFlow words the shared token steps for a device.
var deviceFlow = grantFlow{
	invalidGrant: func(w http.ResponseWriter, d string) { deviceError(w, "invalid_grant", d) },
	reused:       "the refresh token was already used; sign in again",
	gone:         "the refresh token is unknown, revoked or was already used; sign in again",
	lost:         "the sign-in was revoked while this request ran; sign in again",
}

// deviceTokenName is the name of a device's access token, as the audit log
// shows it.
func deviceTokenName(device string) string {
	if device == "" {
		return "Device"
	}
	return "Device · " + device
}

// issueDeviceAccess mints an access token of the grant's scope, limited to its
// workspaces, that expires after AccessTTL and swaps it onto the grant
// (swapAccess), which deletes the token the grant held in the same commit.
func (s *Server) issueDeviceAccess(w http.ResponseWriter, r *http.Request, g mcpoauth.DeviceGrant) (string, bool) {
	ctx := r.Context()
	expires := s.now().Add(mcpoauth.AccessTTL)
	var tok *auth.Token
	var plain string
	var err error
	if g.Workspaces != nil {
		tok, plain, err = s.auth.CreateTokenExpiringIn(ctx, g.UserID, deviceTokenName(g.Device), g.Scope, expires, g.Workspaces)
	} else {
		tok, plain, err = s.auth.CreateTokenExpiring(ctx, g.UserID, deviceTokenName(g.Device), g.Scope, expires)
	}
	if err != nil {
		s.internal(w, err)
		return "", false
	}
	if !s.swapAccess(ctx, w, deviceFlow, g.UserID, g.TokenID, tok.ID,
		func(previous, next string) (bool, error) {
			return s.mcpOAuth.SwapDeviceToken(ctx, g.ID, previous, next, s.deleteTokenOf(ctx, g.UserID))
		},
		func() (string, bool) {
			now, err := s.mcpOAuth.DeviceGrantByID(ctx, g.ID)
			return now.TokenID, err == nil
		}) {
		return "", false
	}
	return plain, true
}

// writeDeviceTokens is the token response, in the shape of RFC 6749 §5.1, with
// the workspaces the person gave (null for every one), so a device sees a
// narrowed approval.
func writeDeviceTokens(w http.ResponseWriter, access, refresh string, g mcpoauth.DeviceGrant) {
	w.Header().Set("Pragma", "no-cache")
	writeJSON(w, http.StatusOK, map[string]any{
		"access_token":  access,
		"token_type":    "Bearer",
		"expires_in":    int(mcpoauth.AccessTTL / time.Second),
		"refresh_token": refresh,
		"scope":         g.Scope,
		"workspaces":    g.Workspaces,
	})
}

// handleDeviceSignOut ends the grant of the refresh token in the body: the
// device signing itself out. A read-only access token cannot, so the refresh
// token is the credential. A token that was already exchanged ends its grant
// too: a device that lost the answer to a refresh holds no other. An unknown
// one gets the same answer (RFC 7009 §2.2), so nobody learns from it whether a
// token exists.
func (s *Server) handleDeviceSignOut(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	ip := clientIP(r)
	if allowed, _ := s.deviceSignOutLimiter.hit(ip); !allowed {
		refuseLimited(w, s.deviceSignOutLimiter, ip, "too many sign-outs from this address, try again in a minute")
		return
	}
	var in struct {
		RefreshToken string `json:"refresh_token"`
	}
	if err := httpx.ReadJSONLimit(r, &in, 16<<10); err != nil || in.RefreshToken == "" {
		deviceError(w, "invalid_request", "the body must be a JSON object with refresh_token")
		return
	}
	g, err := s.mcpOAuth.DeviceGrantByRefresh(r.Context(), in.RefreshToken)
	exchanged := errors.Is(err, mcpoauth.ErrNotFound)
	if exchanged {
		g, err = s.mcpOAuth.DeviceGrantByUsedRefresh(r.Context(), in.RefreshToken)
	}
	if err == nil {
		err = s.revokeDeviceGrant(r.Context(), g, exchanged)
	}
	if err != nil && !errors.Is(err, mcpoauth.ErrNotFound) {
		s.internal(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// handleDevicePage hands the browser to the web app's confirmation, carrying
// the user code when the address has one. Opening the address approves nothing.
// The policy already sent a browser without a session to sign in.
func (s *Server) handleDevicePage(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	q := url.Values{"client_id": {mcpoauth.DeviceClientID}}
	if code := r.URL.Query().Get("code"); code != "" && len(code) <= 64 {
		q.Set("code", code)
	}
	http.Redirect(w, r, "/?oauth_consent="+url.QueryEscape(q.Encode()), http.StatusFound)
}

// deviceCodeRefused answers 429 when the account or the address used up its
// wrong user codes, before a code is even looked at, so a correct guess after
// the limit gets no answer either.
func (s *Server) deviceCodeRefused(w http.ResponseWriter, r *http.Request) bool {
	account, ip := accountKey(userFrom(r.Context()).ID), clientIP(r)
	switch {
	case s.deviceWrongAccount.blocked(account):
		refuseLimited(w, s.deviceWrongAccount, account, "too many wrong codes for this account, try again later")
	case s.deviceWrongAddress.blocked(ip):
		refuseLimited(w, s.deviceWrongAddress, ip, "too many wrong codes from this address, try again in a minute")
	default:
		return false
	}
	return true
}

// deviceCodeWrong counts a code that matched no waiting sign-in and answers 404.
func (s *Server) deviceCodeWrong(w http.ResponseWriter, r *http.Request) {
	s.deviceWrongAccount.hit(accountKey(userFrom(r.Context()).ID))
	s.deviceWrongAddress.hit(clientIP(r))
	writeError(w, http.StatusNotFound, "not_found", "no sign-in is waiting for this code; check the code on the device or start again there")
}

// handleDeviceLookup tells the person which device a user code belongs to and
// what it asks for, for the confirmation. Of the workspaces it names only the
// person's own; the others are left out without a word, so a device cannot find
// out which ids exist. An empty list means none is theirs, no list that the
// device named none. It grants nothing.
func (s *Server) handleDeviceLookup(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	var in struct {
		Code string `json:"code"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if s.deviceCodeRefused(w, r) {
		return
	}
	d := s.devices.find(s.now(), in.Code)
	if d == nil {
		s.deviceCodeWrong(w, r)
		return
	}
	out := map[string]any{
		"code":       displayUserCode(d.userCode),
		"device":     d.device,
		"scope":      d.scope,
		"expires_in": int(d.expires.Sub(s.now()) / time.Second),
	}
	if d.asked != nil {
		named, err := s.askedOwn(r.Context(), d, userFrom(r.Context()).ID)
		if err != nil {
			s.internal(w, err)
			return
		}
		out["workspaces"] = named
	}
	writeJSON(w, http.StatusOK, out)
}

// askedOwn is the requested workspaces of d that are the person's own, never nil.
func (s *Server) askedOwn(ctx context.Context, d *pendingDevice, userID string) ([]deviceWorkspaceView, error) {
	mine, err := s.sync.Workspaces(ctx, userID)
	if err != nil {
		return nil, err
	}
	named := []deviceWorkspaceView{}
	for _, ws := range mine {
		if slices.Contains(d.asked, ws.ID) {
			named = append(named, deviceWorkspaceView{ID: ws.ID, Name: ws.Name})
		}
	}
	return named, nil
}

// deviceWorkspaceView is a requested workspace on the confirmation.
type deviceWorkspaceView struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// deviceLimit is the workspaces an approval of d gives, nil for every one.
// named is the person's choice, which may narrow the request and never widen
// it; without one the device gets the requested workspaces that are the
// person's own. It answers 400 invalid_input itself, and d stays pending.
func (s *Server) deviceLimit(w http.ResponseWriter, r *http.Request, d *pendingDevice, named *[]string) ([]string, bool) {
	if named != nil {
		if n := len(*named); n == 0 || n > mcpoauth.MaxDeviceWorkspaces {
			writeError(w, http.StatusBadRequest, "invalid_input", "workspaces: choose between 1 and 50")
			return nil, false
		}
		if !s.ownWorkspaces(w, r, *named) {
			return nil, false
		}
		for _, id := range *named {
			if d.asked != nil && !slices.Contains(d.asked, id) {
				writeError(w, http.StatusBadRequest, "invalid_input", "workspaces: the device did not ask for "+id)
				return nil, false
			}
		}
		return slices.Compact(slices.Sorted(slices.Values(*named))), true
	}
	if d.asked == nil {
		return nil, true
	}
	own, err := s.askedOwn(r.Context(), d, userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return nil, false
	}
	if len(own) == 0 {
		writeError(w, http.StatusBadRequest, "invalid_input", "the device asks for a workspace you are not in")
		return nil, false
	}
	limit := make([]string, 0, len(own))
	for _, ws := range own {
		limit = append(limit, ws.ID)
	}
	return limit, true
}

// handleDeviceApprove approves the device of the user code. The person may give
// less than it asked for, in access and in workspaces, never more (D4). The
// first answer decides. The device collects its tokens on its next poll.
func (s *Server) handleDeviceApprove(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	var in struct {
		Code string `json:"code"`
		// Scope is the access the person gives; absent or null is the requested one.
		Scope *string `json:"scope"`
		// Workspaces limits the device to these workspaces; absent or null gives
		// what it asked for.
		Workspaces *[]string `json:"workspaces"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if s.deviceCodeRefused(w, r) {
		return
	}
	d := s.devices.find(s.now(), in.Code)
	if d == nil {
		s.deviceCodeWrong(w, r)
		return
	}
	scope := d.scope
	if in.Scope != nil {
		if *in.Scope != d.scope && *in.Scope != mcpoauth.DeviceScopeRead {
			writeError(w, http.StatusBadRequest, "invalid_input", "scope: the device asked for "+d.scope)
			return
		}
		scope = *in.Scope
	}
	limit, ok := s.deviceLimit(w, r, d, in.Workspaces)
	if !ok {
		return
	}
	u := userFrom(r.Context())
	// The ending counter is read in the statement that checks this session is
	// still there, so an ending that removed it cannot be followed by an
	// approval that outlives it (design D5).
	cookie, err := r.Cookie(sessionCookie)
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized", "sign in first")
		return
	}
	ended, err := s.auth.DeviceEndedCount(r.Context(), u.ID, auth.SessionHash(cookie.Value))
	if errors.Is(err, auth.ErrSessionGone) {
		writeError(w, http.StatusUnauthorized, "unauthorized", "sign in first")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	if !s.devices.approve(s.now(), in.Code, d.hash, u.ID, scope, limit, ended) {
		s.deviceCodeWrong(w, r)
		return
	}
	// The approval stands, so it is recorded even when the browser hung up.
	s.audit.Record(context.WithoutCancel(r.Context()), audit.MCPOAuthDeviceGranted(u.ID, mcpoauth.DeviceClientID, scope, d.device, len(limit)))
	w.WriteHeader(http.StatusNoContent)
}

// handleDeviceCancel refuses the device of the user code. It asks for no
// confirmation: cancelling must never need a password.
func (s *Server) handleDeviceCancel(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	var in struct {
		Code string `json:"code"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if s.deviceCodeRefused(w, r) {
		return
	}
	if !s.devices.cancel(s.now(), in.Code) {
		s.deviceCodeWrong(w, r)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// deviceRefused answers 403 device_refused when the request comes with a
// signed-in device's token: a device never signs out the person's other apps,
// devices, API tokens, agents and their tokens, app passwords or trusted
// devices (device-no-revoke).
// It reports whether it answered.
func (s *Server) deviceRefused(w http.ResponseWriter, r *http.Request) bool {
	t := tokenFrom(r.Context())
	if t.ID == "" {
		return false
	}
	_, err := s.mcpOAuth.DeviceGrantByToken(r.Context(), t.ID)
	if errors.Is(err, mcpoauth.ErrNotFound) {
		return false
	}
	if err != nil {
		s.internal(w, err)
		return true
	}
	writeError(w, http.StatusForbidden, "device_refused", "a signed-in device cannot sign out other apps, devices or tokens")
	return true
}
