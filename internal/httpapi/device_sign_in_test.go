package httpapi

import (
	"context"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/mcpoauth"
)

// Device sign-in (device-sign-in, the account-access spec delta).

// deviceStart is a device asking to be signed in: no cookie, no token.
func (e *env) deviceStart(body map[string]any) (int, map[string]any) {
	e.t.Helper()
	resp, out := e.bearerClient().do("POST", deviceSignInPath, body)
	return resp.StatusCode, out
}

// deviceToken posts to the token route from the device.
func (e *env) deviceToken(body map[string]any) (int, map[string]any) {
	e.t.Helper()
	resp, out := e.bearerClient().do("POST", deviceTokenPath, body)
	return resp.StatusCode, out
}

// devicePoll is the device's poll of its device code, a while after the last
// one, so the interval that earlier slow_down answers lengthened is over.
func (e *env) devicePoll(code string) (int, map[string]any) {
	e.t.Helper()
	e.now.Advance(deviceInterval*6 + time.Second)
	return e.deviceToken(map[string]any{"grant_type": deviceGrantType, "device_code": code})
}

func (e *env) deviceRefresh(refresh string) (int, map[string]any) {
	e.t.Helper()
	return e.deviceToken(map[string]any{"grant_type": "refresh_token", "refresh_token": refresh})
}

// deviceStarted starts a sign-in and returns the device code and the user code.
func (e *env) deviceStarted(device, scope string) (string, string) {
	e.t.Helper()
	status, out := e.deviceStart(map[string]any{"device": device, "scope": scope})
	if status != 200 {
		e.t.Fatalf("start: %d %v", status, out)
	}
	return out["device_code"].(string), out["user_code"].(string)
}

// confirmed makes every session confirmed as of the test clock, which the
// approval needs (a session confirmed within the last ten minutes).
func (e *env) confirmed() {
	e.t.Helper()
	if _, err := e.db.Exec("UPDATE session_auth SET reauth_at = ?", e.server.now().UnixMilli()); err != nil {
		e.t.Fatal(err)
	}
}

// deviceApprove answers the confirmation as the signed-in browser e.
func (e *env) deviceApprove(userCode string, allow bool, workspaces any) (int, map[string]any) {
	e.t.Helper()
	if !allow {
		resp, out := e.do("POST", deviceCancelPath, map[string]any{"code": userCode})
		return resp.StatusCode, out
	}
	body := map[string]any{"code": userCode}
	e.confirmed()
	if workspaces != nil {
		body["workspaces"] = workspaces
	}
	resp, out := e.do("POST", deviceAnswerPath, body)
	return resp.StatusCode, out
}

// deviceSignIn runs the whole flow for a person and returns the device's
// access and refresh tokens.
func (e *env) deviceSignIn(device, scope string) (string, string) {
	e.t.Helper()
	e.now.Freeze(time.Now())
	deviceCode, userCode := e.deviceStarted(device, scope)
	if status, out := e.deviceApprove(userCode, true, nil); status != 204 {
		e.t.Fatalf("approve: %d %v", status, out)
	}
	status, out := e.devicePoll(deviceCode)
	if status != 200 {
		e.t.Fatalf("collect: %d %v", status, out)
	}
	return out["access_token"].(string), out["refresh_token"].(string)
}

// asDevice sends a request with the device's access token.
func (e *env) asDevice(access, method, path string, body any) (int, map[string]any) {
	e.t.Helper()
	resp, out := e.bearerClient().do(method, path, body, bearer(access)...)
	return resp.StatusCode, out
}

func (e *env) deviceExpect(name string, status int, out map[string]any, wantStatus int, wantCode string) {
	e.t.Helper()
	if status != wantStatus || errCode(out) != wantCode {
		e.t.Errorf("%s: %d %v, want %d %s", name, status, out, wantStatus, wantCode)
	}
}

// A display starts a sign-in as "Kitchen" with the scope full, a person on a
// signed-in phone approves, and the display's next poll returns a full access
// token and a refresh token. The display can complete a task.
func TestDeviceSignInByScanning(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	status, start := e.deviceStart(map[string]any{"device": " Kitchen\n", "scope": "full"})
	if status != 200 {
		t.Fatalf("start: %d %v", status, start)
	}
	userCode := start["user_code"].(string)
	uri := start["verification_uri"].(string)
	if len(userCode) != 9 || userCode[4] != '-' || !strings.HasSuffix(uri, "/device") ||
		start["verification_uri_complete"] != uri+"?code="+userCode ||
		start["expires_in"] != float64(600) || start["interval"] != float64(5) || start["device_code"] == "" {
		t.Fatalf("start = %v", start)
	}
	// The phone opens the link: the web app's confirmation, nothing approved.
	restore := e.noRedirect()
	resp, err := e.client.Get(e.srv.URL + devicePagePath + "?code=" + userCode)
	restore()
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	here, _ := url.Parse(resp.Header.Get("Location"))
	consent, _ := url.ParseQuery(here.Query().Get("oauth_consent"))
	if resp.StatusCode != 302 || consent.Get("client_id") != mcpoauth.DeviceClientID || consent.Get("code") != userCode {
		t.Fatalf("device page: %d %s", resp.StatusCode, here)
	}
	r, info := e.do("POST", deviceLookupPath, map[string]any{"code": userCode})
	e.mustStatus(r, 200, info)
	if info["device"] != "Kitchen" || info["scope"] != "full" || info["code"] != userCode || info["expires_in"].(float64) <= 0 {
		t.Fatalf("lookup = %v", info)
	}
	if s, out := e.deviceApprove(userCode, true, nil); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	status, out := e.devicePoll(start["device_code"].(string))
	if status != 200 || out["token_type"] != "Bearer" || out["scope"] != "full" || out["expires_in"] != float64(3600) || out["refresh_token"] == "" {
		t.Fatalf("collect: %d %v", status, out)
	}
	access := out["access_token"].(string)
	if s, me := e.asDevice(access, "GET", "/api/v1/me", nil); s != 200 {
		t.Fatalf("me: %d %v", s, me)
	} else if cred, _ := me["auth"].(map[string]any); cred["scope"] != "full" {
		t.Fatalf("auth = %v", me["auth"])
	}
	s, task := e.asDevice(access, "POST", "/api/v1/tasks", map[string]any{"title": "From the kitchen"})
	if s != 201 {
		t.Fatalf("create: %d %v", s, task)
	}
	if s, out := e.asDevice(access, "PATCH", "/api/v1/tasks/"+task["id"].(string), map[string]any{"completed_at": time.Now().UnixMilli()}); s != 200 || out["completed_at"] == nil {
		t.Fatalf("complete: %d %v", s, out)
	}
	// The device's access token is not an API token in Settings.
	resp2, list := e.do("GET", "/api/v1/tokens", nil)
	e.mustStatus(resp2, 200, list)
	if tokens, _ := list["tokens"].([]any); len(tokens) != 0 {
		t.Fatalf("the device's token is listed with the API tokens: %v", tokens)
	}
	if got := e.events(audit.MCPOAuthGrantedName); len(got) != 1 || got[0].Details["oauth_client_id"] != mcpoauth.DeviceClientID {
		t.Fatalf("granted events: %+v", got)
	}
	for _, ev := range e.events(audit.MCPOAuthGrantedName) {
		if strings.Contains(string(mustJSON(ev)), start["device_code"].(string)) || strings.Contains(string(mustJSON(ev)), access) {
			t.Fatal("the audit log holds a code or token")
		}
	}
}

// Not signed in on the phone: the server's sign-in comes first and returns to
// the same address, with the code. A token is not a browser session.
func TestDevicePageWithoutSession(t *testing.T) {
	e := ownerEnv(t)
	anon := newClientFor(e)
	restore := anon.noRedirect()
	defer restore()
	resp, err := anon.client.Get(e.srv.URL + devicePagePath + "?code=WDJB-MJHT")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	loc, _ := url.Parse(resp.Header.Get("Location"))
	if resp.StatusCode != 302 || loc.Path != "/" {
		t.Fatalf("no session: %d %s", resp.StatusCode, loc)
	}
	next, _ := url.Parse(loc.Query().Get("oauth"))
	if next.Path != devicePagePath || next.RawQuery != "code=WDJB-MJHT" {
		t.Fatalf("return address = %s", next)
	}
	r, out := e.bearerClient().do("GET", devicePagePath, nil, bearer(e.token("full"))...)
	if r.StatusCode != 403 || errCode(out) != "session_required" {
		t.Fatalf("token at the page: %d %v", r.StatusCode, out)
	}
}

// The error table of the token route, row by row.
func TestDeviceTokenErrors(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())

	// authorization_pending, and slow_down for a poll sooner than the interval.
	deviceCode, userCode := e.deviceStarted("Kitchen", "read")
	poll := map[string]any{"grant_type": deviceGrantType, "device_code": deviceCode}
	status, out := e.deviceToken(poll)
	e.deviceExpect("pending", status, out, 400, "authorization_pending")
	if out["access_token"] != nil {
		t.Fatalf("a token was issued while pending: %v", out)
	}
	e.now.Advance(time.Second)
	status, out = e.deviceToken(poll)
	e.deviceExpect("too early", status, out, 400, "slow_down")
	// The interval grew by five seconds: the old interval is early now.
	e.now.Advance(deviceInterval + time.Second)
	status, out = e.deviceToken(poll)
	e.deviceExpect("early after the increase", status, out, 400, "slow_down")

	// The link alone grants nothing: looking up and closing the page leaves it pending.
	if r, info := e.do("POST", deviceLookupPath, map[string]any{"code": userCode}); r.StatusCode != 200 {
		t.Fatalf("lookup: %d %v", r.StatusCode, info)
	}
	status, out = e.devicePoll(deviceCode)
	e.deviceExpect("still pending after a lookup", status, out, 400, "authorization_pending")

	// access_denied once, then the code is gone.
	if s, out := e.deviceApprove(userCode, false, nil); s != 204 {
		t.Fatalf("cancel: %d %v", s, out)
	}
	status, out = e.devicePoll(deviceCode)
	e.deviceExpect("cancelled", status, out, 400, "access_denied")
	status, out = e.devicePoll(deviceCode)
	e.deviceExpect("after the cancel", status, out, 400, "invalid_grant")
	if s, out := e.deviceApprove(userCode, true, nil); s != 404 {
		t.Fatalf("approving a cancelled code: %d %v", s, out)
	}

	// expired_token, and the user code is unknown from the expiry on.
	deviceCode, userCode = e.deviceStarted("Kitchen", "read")
	e.now.Advance(deviceCodeTTL + time.Second)
	if r, out := e.do("POST", deviceLookupPath, map[string]any{"code": userCode}); r.StatusCode != 404 || errCode(out) != "not_found" {
		t.Fatalf("lookup of an expired code: %d %v", r.StatusCode, out)
	}
	status, out = e.deviceToken(map[string]any{"grant_type": deviceGrantType, "device_code": deviceCode})
	e.deviceExpect("expired", status, out, 400, "expired_token")

	// invalid_grant: an unknown device code, and one already collected.
	status, out = e.deviceToken(map[string]any{"grant_type": deviceGrantType, "device_code": "unknown"})
	e.deviceExpect("unknown device code", status, out, 400, "invalid_grant")
	deviceCode, userCode = e.deviceStarted("Kitchen", "read")
	if s, out := e.deviceApprove(userCode, true, nil); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	if status, out = e.devicePoll(deviceCode); status != 200 {
		t.Fatalf("collect: %d %v", status, out)
	}
	// The answer counts as received once the device uses its access token; a
	// poll before that is answered again (device-lost-answer).
	if s, _ := e.asDevice(out["access_token"].(string), "GET", "/api/v1/me", nil); s != 200 {
		t.Fatalf("the device's first request: %d", s)
	}
	status, out = e.devicePoll(deviceCode)
	e.deviceExpect("collected twice", status, out, 400, "invalid_grant")
	if out["access_token"] != nil || e.count(`SELECT COUNT(*) FROM device_sign_in_grant`) != 1 {
		t.Fatalf("a second grant was issued: %v", out)
	}
	// invalid_grant: a refresh token unknown.
	status, out = e.deviceRefresh("unknown")
	e.deviceExpect("unknown refresh token", status, out, 400, "invalid_grant")

	// invalid_request: a required field missing or malformed.
	for name, body := range map[string]map[string]any{
		"no grant_type":      {"device_code": "x"},
		"unknown grant_type": {"grant_type": "password"},
		"no device_code":     {"grant_type": deviceGrantType},
		"no refresh_token":   {"grant_type": "refresh_token"},
		"unknown field":      {"grant_type": "refresh_token", "refresh_token": "x", "client_secret": "y"},
		"not an object":      nil,
	} {
		status, out := e.deviceToken(body)
		e.deviceExpect(name, status, out, 400, "invalid_request")
	}
}

// The start route: a scope that is not offered, a missing one meaning read,
// and no pending sign-in left behind by a refusal.
func TestDeviceStartScopes(t *testing.T) {
	e := ownerEnv(t)
	for _, scope := range []string{"admin", "agent", "app", "write", "FULL"} {
		status, out := e.deviceStart(map[string]any{"device": "x", "scope": scope})
		e.deviceExpect("scope "+scope, status, out, 400, "invalid_request")
	}
	if n := e.server.devices.size(); n != 0 {
		t.Fatalf("%d sign-ins pending after refusals", n)
	}
	status, out := e.deviceStart(map[string]any{"device": "x"})
	if status != 200 {
		t.Fatalf("no scope: %d %v", status, out)
	}
	if info := e.server.devices.find(time.Now(), out["user_code"].(string)); info == nil || info.scope != "read" {
		t.Fatalf("pending = %+v", info)
	}
	if resp, out := e.bearerClient().do("POST", deviceSignInPath, []any{}); resp.StatusCode != 400 || errCode(out) != "invalid_request" {
		t.Fatalf("not an object: %d %v", resp.StatusCode, out)
	}
}

// A typed code ignores case, spaces and hyphens; an unknown, expired or
// answered code is 404 and the page can ask again.
func TestDeviceTypedCode(t *testing.T) {
	e := ownerEnv(t)
	_, userCode := e.deviceStarted("Kitchen", "read")
	typed := strings.ToLower(userCode[:4]) + " " + strings.ToLower(userCode[5:])
	r, out := e.do("POST", deviceLookupPath, map[string]any{"code": typed})
	e.mustStatus(r, 200, out)
	if out["code"] != userCode {
		t.Fatalf("lookup = %v", out)
	}
	if r, out := e.do("POST", deviceLookupPath, map[string]any{"code": "BCDF-GHJK"}); r.StatusCode != 404 || errCode(out) != "not_found" {
		t.Fatalf("unknown code: %d %v", r.StatusCode, out)
	}
	if s, out := e.deviceApprove(typed, true, nil); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	if r, out := e.do("POST", deviceLookupPath, map[string]any{"code": userCode}); r.StatusCode != 404 {
		t.Fatalf("lookup of an answered code: %d %v", r.StatusCode, out)
	}
}

// Ten wrong codes in 15 minutes lock the account's attempts, also for a
// correct code; another account is not affected.
func TestDeviceGuessingCodes(t *testing.T) {
	e := ownerEnv(t)
	_, userCode := e.deviceStarted("Kitchen", "read")
	for i := range deviceWrongPerAccount {
		r, out := e.do("POST", deviceLookupPath, map[string]any{"code": "BBBB-BBB" + string(deviceCodeAlphabet[i])})
		if r.StatusCode != 404 {
			t.Fatalf("wrong code %d: %d %v", i, r.StatusCode, out)
		}
	}
	r, out := e.do("POST", deviceLookupPath, map[string]any{"code": userCode})
	if r.StatusCode != 429 || errCode(out) != "rate_limited" || r.Header.Get("Retry-After") == "" {
		t.Fatalf("the eleventh attempt: %d %v", r.StatusCode, out)
	}
	if s, out := e.deviceApprove(userCode, true, nil); s != 429 {
		t.Fatalf("answering after the limit: %d %v", s, out)
	}
	m, _ := e.member("member@example.com", "198.51.100.30")
	if r, out := m.do("POST", deviceLookupPath, map[string]any{"code": userCode}); r.StatusCode != 200 {
		t.Fatalf("another account: %d %v", r.StatusCode, out)
	}
}

// Wrong codes are limited per address too, whichever account tries.
func TestDeviceGuessingCodesPerAddress(t *testing.T) {
	e := ownerEnv(t)
	a, _ := e.member("a@example.com", "198.51.100.41")
	b, _ := e.member("b@example.com", "198.51.100.41")
	c, _ := e.member("c@example.com", "198.51.100.41")
	people := []*env{a, b, c}
	for i := range deviceWrongPerAddress {
		if r, _ := people[i%3].do("POST", deviceLookupPath, map[string]any{"code": "BBBB-BBBB"}); r.StatusCode != 404 {
			t.Fatalf("wrong code %d: %d", i, r.StatusCode)
		}
	}
	if r, out := a.do("POST", deviceLookupPath, map[string]any{"code": "BBBB-BBBB"}); r.StatusCode != 429 || errCode(out) != "rate_limited" {
		t.Fatalf("over the address limit: %d %v", r.StatusCode, out)
	}
}

// Looking up and answering need a browser session: no session is 401, any
// token is 403 session_required and the device stays pending.
func TestDeviceApprovalNeedsASession(t *testing.T) {
	e := ownerEnv(t)
	deviceCode, userCode := e.deviceStarted("Kitchen", "read")
	anon := newClientAt(e, "198.51.100.60")
	for _, path := range []string{deviceLookupPath, deviceAnswerPath} {
		r, out := anon.do("POST", path, map[string]any{"code": userCode})
		if r.StatusCode != 401 || errCode(out) != "unauthorized" {
			t.Fatalf("%s without a session: %d %v", path, r.StatusCode, out)
		}
	}
	var owner string
	if err := e.db.QueryRow(`SELECT id FROM users`).Scan(&owner); err != nil {
		t.Fatal(err)
	}
	_, app, err := e.server.auth.CreateAppToken(context.Background(), owner, "OpenTodo app", time.Now().Add(time.Hour))
	if err != nil {
		t.Fatal(err)
	}
	for _, scope := range []string{"read", "full", "agent", "admin", "app"} {
		secret := app
		if scope != "app" {
			secret = e.token(scope)
		}
		for _, path := range []string{deviceLookupPath, deviceAnswerPath} {
			r, out := e.bearerClient().do("POST", path, map[string]any{"code": userCode}, bearer(secret)...)
			// A read or agent token never reaches the handler: the scope
			// check refuses it first, with insufficient_scope.
			want := "session_required"
			if scope == "read" || scope == "agent" {
				want = "insufficient_scope"
			}
			if r.StatusCode != 403 || errCode(out) != want {
				t.Fatalf("%s with a %s token: %d %v", path, scope, r.StatusCode, out)
			}
		}
	}
	// A cross-site POST from a session is refused too.
	r, out := e.do("POST", deviceAnswerPath, map[string]any{"code": userCode}, "Origin", "https://evil.example", "Sec-Fetch-Site", "cross-site")
	if r.StatusCode != 403 {
		t.Fatalf("cross-site answer: %d %v", r.StatusCode, out)
	}
	status, out := e.devicePoll(deviceCode)
	e.deviceExpect("still pending", status, out, 400, "authorization_pending")
}

// Limited to a workspace on the confirmation: every access token of the
// device reaches it and no other workspace, also after a refresh. A workspace
// that is not the person's, or an empty choice, is refused and the device
// stays pending.
func TestDeviceLimitedToWorkspaces(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	resp, out := e.do("POST", "/api/v1/workspaces", map[string]any{"name": "Work"})
	e.mustStatus(resp, 201, out)
	work := out["id"].(string)
	deviceCode, userCode := e.deviceStarted("Kitchen", "full")
	for _, bad := range [][]string{{}, {"nope"}, {work, "nope"}} {
		if s, out := e.deviceApprove(userCode, true, bad); s != 400 || errCode(out) != "invalid_input" {
			t.Fatalf("workspaces %v: %d %v", bad, s, out)
		}
	}
	status, out := e.devicePoll(deviceCode)
	e.deviceExpect("pending after refusals", status, out, 400, "authorization_pending")
	if s, out := e.deviceApprove(userCode, true, []string{work}); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	status, out = e.devicePoll(deviceCode)
	if status != 200 {
		t.Fatalf("collect: %d %v", status, out)
	}
	only := func(access string) {
		t.Helper()
		s, list := e.asDevice(access, "GET", "/api/v1/workspaces", nil)
		if s != 200 {
			t.Fatalf("workspaces: %d %v", s, list)
		}
		if list, _ := list["workspaces"].([]any); len(list) != 1 || !strings.Contains(string(mustJSON(list)), work) {
			t.Fatalf("workspaces = %s", mustJSON(list))
		}
	}
	only(out["access_token"].(string))
	status, out = e.deviceRefresh(out["refresh_token"].(string))
	if status != 200 {
		t.Fatalf("refresh: %d %v", status, out)
	}
	only(out["access_token"].(string))
}

// A device with the scope read gets what a read token gets: it sees, never
// changes. A full device is refused on credential routes like a full token.
func TestDeviceScopeIsAnOrdinaryTokenScope(t *testing.T) {
	e := ownerEnv(t)
	resp, out := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Existing"})
	e.mustStatus(resp, 201, out)
	read, _ := e.deviceSignIn("Panel", "read")
	if s, out := e.asDevice(read, "GET", "/api/v1/tasks", nil); s != 200 {
		t.Fatalf("read: %d %v", s, out)
	}
	for _, req := range []struct{ method, path string }{{"POST", "/api/v1/tasks"}, {"POST", "/api/v1/tokens"}} {
		if s, out := e.asDevice(read, req.method, req.path, map[string]any{"title": "No", "name": "x"}); s != 403 || errCode(out) != "insufficient_scope" {
			t.Fatalf("%s %s with a read device: %d %v", req.method, req.path, s, out)
		}
	}
	full, _ := e.deviceSignIn("Kitchen", "full")
	fullToken := e.token("full")
	for _, req := range []struct {
		method, path string
		body         any
	}{
		{"POST", "/api/v1/tokens", map[string]any{"name": "x"}},
		{"POST", "/api/v1/me/password", map[string]string{"currentPassword": "correct horse battery", "newPassword": "another long passphrase"}},
	} {
		fs, fo := e.asDevice(fullToken, req.method, req.path, req.body)
		ds, do := e.asDevice(full, req.method, req.path, req.body)
		if ds != 403 || ds != fs || errCode(do) != errCode(fo) || errCode(do) != "insufficient_scope" {
			t.Errorf("%s %s: device %d %v, full token %d %v", req.method, req.path, ds, do, fs, fo)
		}
	}
}

// A signed-in device, even with full access, never signs out the person's
// other apps, devices, API tokens, app passwords or trusted devices; an
// ordinary full token still can (device-no-revoke).
func TestDeviceCannotSignOutOthers(t *testing.T) {
	e := ownerEnv(t)
	full, _ := e.deviceSignIn("Kitchen", "full")
	fullToken := e.token("full")
	for _, path := range []string{
		"/api/v1/tokens/nope",
		appSessionsPath + "/nope",
		connectedAppsPath + "/nope",
		"/api/v1/app-passwords/nope",
		"/api/v1/mfa/trusted-devices/nope",
		"/api/v1/mfa/trusted-devices",
		"/api/v1/agents/nope/tokens/nope",
		"/api/v1/agents/nope",
	} {
		if s, out := e.asDevice(full, "DELETE", path, nil); s != 403 || errCode(out) != "device_refused" {
			t.Errorf("device DELETE %s: %d %v", path, s, out)
		}
		if s, out := e.asDevice(fullToken, "DELETE", path, nil); s == 403 {
			t.Errorf("full token DELETE %s: %d %v", path, s, out)
		}
	}
}

// The refresh token rotates; one presented again revokes the grant, so every
// token of it stops working, and the event is audited.
func TestDeviceRefreshRotationAndReuse(t *testing.T) {
	e := ownerEnv(t)
	access, first := e.deviceSignIn("Kitchen", "full")
	status, out := e.deviceRefresh(first)
	if status != 200 || out["refresh_token"] == first || out["access_token"] == access || out["scope"] != "full" {
		t.Fatalf("refresh: %d %v", status, out)
	}
	second, access2 := out["refresh_token"].(string), out["access_token"].(string)
	if s, _ := e.asDevice(access, "GET", "/api/v1/me", nil); s != 401 {
		t.Fatalf("the replaced access token answered %d", s)
	}
	if s, _ := e.asDevice(access2, "GET", "/api/v1/me", nil); s != 200 {
		t.Fatalf("the new access token answered %d", s)
	}
	status, out = e.deviceRefresh(first)
	e.deviceExpect("reused refresh token", status, out, 400, "invalid_grant")
	if s, _ := e.asDevice(access2, "GET", "/api/v1/me", nil); s != 401 {
		t.Fatalf("an access token of a revoked grant answered %d", s)
	}
	status, out = e.deviceRefresh(second)
	e.deviceExpect("the newest refresh token of a revoked grant", status, out, 400, "invalid_grant")
	if got := e.events(audit.MCPOAuthRefreshReusedName); len(got) != 1 || got[0].Details["oauth_client_id"] != mcpoauth.DeviceClientID {
		t.Fatalf("refresh_reused events: %+v", got)
	}
}

// A refresh token past its expiry is refused.
func TestDeviceRefreshExpired(t *testing.T) {
	e := ownerEnv(t)
	_, refresh := e.deviceSignIn("Kitchen", "read")
	e.now.Advance(mcpoauth.RefreshTTL + time.Hour)
	status, out := e.deviceRefresh(refresh)
	e.deviceExpect("expired refresh token", status, out, 400, "invalid_grant")
}

// Starting, and polling or refreshing, are limited per address; a full server
// refuses a start with 429.
func TestDeviceRateLimits(t *testing.T) {
	e := ownerEnv(t)
	c := newClientAt(e, "198.51.100.77")
	for i := range deviceStartsPerMinute {
		if resp, out := c.do("POST", deviceSignInPath, map[string]any{"device": "x"}); resp.StatusCode != 200 {
			t.Fatalf("start %d: %d %v", i, resp.StatusCode, out)
		}
	}
	resp, out := c.do("POST", deviceSignInPath, map[string]any{"device": "x"})
	if resp.StatusCode != 429 || errCode(out) != "rate_limited" {
		t.Fatalf("over the start limit: %d %v", resp.StatusCode, out)
	}
	if resp, _ := newClientAt(e, "198.51.100.78").do("POST", deviceSignInPath, map[string]any{"device": "x"}); resp.StatusCode != 200 {
		t.Fatalf("another address: %d", resp.StatusCode)
	}
	p := newClientAt(e, "198.51.100.79")
	for i := range devicePollsPerMinute {
		if resp, out := p.do("POST", deviceTokenPath, map[string]any{"grant_type": "refresh_token", "refresh_token": "x"}); resp.StatusCode != 400 {
			t.Fatalf("poll %d: %d %v", i, resp.StatusCode, out)
		}
	}
	resp, out = p.do("POST", deviceTokenPath, map[string]any{"grant_type": "refresh_token", "refresh_token": "x"})
	if resp.StatusCode != 429 || errCode(out) != "rate_limited" || resp.Header.Get("Retry-After") == "" {
		t.Fatalf("over the poll limit: %d %v %v", resp.StatusCode, out, resp.Header)
	}
	// One address holds at most 20 waiting sign-ins.
	e.now.Advance(time.Minute)
	full := newClientAt(e, "198.51.100.80")
	for i := range devicePendingPerAddress {
		e.server.devices.start(time.Now(), prefixKey("198.51.100.80", 64), deviceCodeHash(string(rune('a'+i))), "x", "read", nil)
	}
	if resp, out := full.do("POST", deviceSignInPath, map[string]any{"device": "x"}); resp.StatusCode != 429 || errCode(out) != "rate_limited" {
		t.Fatalf("a full address: %d %v", resp.StatusCode, out)
	}
}

// A demo instance refuses all seven routes before authentication, the three
// public ones included, and keeps nothing.
func TestDeviceSignInDemoDenied(t *testing.T) {
	d := newDemoServer(t)
	v, _ := d.visitor()
	for who, c := range map[string]*env{"visitor": v, "no session": d.anonymous()} {
		for _, req := range []struct{ method, path string }{
			{"POST", deviceSignInPath}, {"POST", deviceTokenPath}, {"POST", deviceSignOutPath},
			{"GET", devicePagePath}, {"POST", deviceLookupPath}, {"POST", deviceAnswerPath}, {"POST", deviceCancelPath},
		} {
			resp, out := c.do(req.method, req.path, map[string]any{"scope": "read"})
			if resp.StatusCode != 403 || errCode(out) != "demo_restricted" {
				t.Errorf("%s: %s %s on a demo: %d %v", who, req.method, req.path, resp.StatusCode, out)
			}
		}
	}
	if n := d.base.server.devices.size(); n != 0 {
		t.Errorf("%d sign-ins pending on a demo", n)
	}
}

// A demo instance refuses device sign-in, so its health check says so and a
// device does not offer it.
func TestHealthDeviceSignInOffOnDemo(t *testing.T) {
	d := newDemoServer(t)
	for _, path := range []string{"/healthz", "/api/v1/health"} {
		resp, out := d.anonymous().do("GET", path, nil)
		if resp.StatusCode != 200 || out["device_sign_in"] != false {
			t.Fatalf("%s on a demo: %d %v", path, resp.StatusCode, out)
		}
	}
}

// Approving needs a session confirmed within the last ten minutes; cancelling
// and looking up do not. After the person confirms, the same approval works.
func TestDeviceApproveNeedsARecentSession(t *testing.T) {
	e := ownerEnv(t)
	deviceCode, userCode := e.deviceStarted("Kitchen", "full")
	e.staleSessions()
	resp, out := e.do("POST", deviceAnswerPath, map[string]any{"code": userCode})
	if resp.StatusCode != 403 || errCode(out) != "reauth_required" {
		t.Fatalf("approve on a stale session: %d %v", resp.StatusCode, out)
	}
	if r, out := e.do("POST", deviceLookupPath, map[string]any{"code": userCode}); r.StatusCode != 200 {
		t.Fatalf("lookup on a stale session: %d %v", r.StatusCode, out)
	}
	if status, out := e.devicePoll(deviceCode); status != 400 || errCode(out) != "authorization_pending" {
		t.Fatalf("the device after a refused approval: %d %v", status, out)
	}
	resp, out = e.do("POST", "/api/v1/auth/reauth", map[string]string{"password": "correct horse battery"})
	e.mustStatus(resp, 200, out)
	if resp, out := e.do("POST", deviceAnswerPath, map[string]any{"code": userCode}); resp.StatusCode != 204 {
		t.Fatalf("approve after confirming: %d %v", resp.StatusCode, out)
	}

	// Cancelling asks for no confirmation.
	deviceCode, userCode = e.deviceStarted("Hall", "read")
	e.staleSessions()
	if resp, out := e.do("POST", deviceCancelPath, map[string]any{"code": userCode}); resp.StatusCode != 204 {
		t.Fatalf("cancel on a stale session: %d %v", resp.StatusCode, out)
	}
	status, out := e.devicePoll(deviceCode)
	e.deviceExpect("cancelled on a stale session", status, out, 400, "access_denied")
}

// Cancelling, like approving, needs a browser session and the first answer
// decides: a later one changes nothing.
func TestDeviceCancelAndFirstAnswerDecides(t *testing.T) {
	e := ownerEnv(t)
	anon := newClientAt(e, "198.51.100.61")
	_, userCode := e.deviceStarted("Kitchen", "read")
	if r, out := anon.do("POST", deviceCancelPath, map[string]any{"code": userCode}); r.StatusCode != 401 || errCode(out) != "unauthorized" {
		t.Fatalf("cancel without a session: %d %v", r.StatusCode, out)
	}
	for _, scope := range []string{"read", "full"} {
		r, out := e.bearerClient().do("POST", deviceCancelPath, map[string]any{"code": userCode}, bearer(e.token(scope))...)
		want := "session_required"
		if scope == "read" {
			want = "insufficient_scope"
		}
		if r.StatusCode != 403 || errCode(out) != want {
			t.Fatalf("cancel with a %s token: %d %v", scope, r.StatusCode, out)
		}
	}
	if s, out := e.deviceApprove(userCode, true, nil); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	if s, out := e.deviceApprove(userCode, false, nil); s != 404 {
		t.Fatalf("cancel after the approval: %d %v", s, out)
	}
	if s, out := e.deviceApprove(userCode, true, nil); s != 404 {
		t.Fatalf("a second approval: %d %v", s, out)
	}
}

// The approval, a device signed out and a reused refresh token are recorded
// with the device's name, never a code or token.
func TestDeviceAuditEvents(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	resp, out := e.do("POST", "/api/v1/workspaces", map[string]any{"name": "Work"})
	e.mustStatus(resp, 201, out)
	work := out["id"].(string)
	deviceCode, userCode := e.deviceStarted("Kitchen", "full")
	if s, out := e.deviceApprove(userCode, true, []string{work}); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	granted := e.events(audit.MCPOAuthGrantedName)
	if len(granted) != 1 || granted[0].Details["device_name"] != "Kitchen" || granted[0].Details["workspace_count"] != "1" ||
		granted[0].Details["token_scope"] != "full" || granted[0].Details["oauth_client_id"] != mcpoauth.DeviceClientID {
		t.Fatalf("granted = %+v", granted)
	}
	// Approved for all workspaces: 0.
	_, userCode2 := e.deviceStarted("Hall", "read")
	if s, _ := e.deviceApprove(userCode2, true, nil); s != 204 {
		t.Fatal("approve")
	}
	if got := e.events(audit.MCPOAuthGrantedName); len(got) != 2 || got[1].Details["workspace_count"] != "0" && got[0].Details["workspace_count"] != "0" {
		t.Fatalf("granted = %+v", got)
	}
	status, tokens := e.devicePoll(deviceCode)
	if status != 200 {
		t.Fatalf("collect: %d %v", status, tokens)
	}
	first := tokens["refresh_token"].(string)
	status, tokens = e.deviceRefresh(first)
	if status != 200 {
		t.Fatalf("refresh: %d %v", status, tokens)
	}
	// The exchange counts as received once its access token is used; only an
	// old token presented after that is a reuse (device-lost-answer).
	if s, _ := e.asDevice(tokens["access_token"].(string), "GET", "/api/v1/me", nil); s != 200 {
		t.Fatalf("the device's first request: %d", s)
	}
	if status, _ := e.deviceRefresh(first); status != 400 {
		t.Fatalf("reuse: %d", status)
	}
	reused := e.events(audit.MCPOAuthRefreshReusedName)
	if len(reused) != 1 || reused[0].Details["device_name"] != "Kitchen" {
		t.Fatalf("refresh_reused = %+v", reused)
	}
	// A device signing itself out.
	_, refresh := e.deviceSignIn("Panel", "read")
	if resp, out := e.bearerClient().do("POST", deviceSignOutPath, map[string]any{"refresh_token": refresh}); resp.StatusCode != 204 {
		t.Fatalf("sign-out: %d %v", resp.StatusCode, out)
	}
	revoked := e.events(audit.MCPOAuthRevokedName)
	if len(revoked) != 1 || revoked[0].Details["device_name"] != "Panel" {
		t.Fatalf("revoked = %+v", revoked)
	}
	for _, name := range []audit.Name{audit.MCPOAuthGrantedName, audit.MCPOAuthRevokedName, audit.MCPOAuthRefreshReusedName} {
		for _, ev := range e.events(name) {
			if b := string(mustJSON(ev)); strings.Contains(b, deviceCode) || strings.Contains(b, first) || strings.Contains(b, refresh) {
				t.Fatalf("%s holds a code or token", name)
			}
		}
	}
}

// A name that tries to mislead loses its control and format characters, on the
// confirmation, in the list of apps and in the audit log, and a device that sent
// none is shown with an empty name (the web app words it).
func TestDeviceNameIsCleaned(t *testing.T) {
	e := ownerEnv(t)
	_, userCode := e.deviceStarted("Kit\u202echen\u200b", "read")
	r, out := e.do("POST", deviceLookupPath, map[string]any{"code": userCode})
	e.mustStatus(r, 200, out)
	if out["device"] != "Kitchen" {
		t.Fatalf("lookup = %v", out)
	}
	e.deviceSignIn("Kit\u202echen\u200b", "read")
	r, out = e.do("GET", "/api/v1/me/apps", nil)
	e.mustStatus(r, 200, out)
	if got := mustJSON(out); !strings.Contains(string(got), `"Kitchen"`) {
		t.Fatalf("the list of apps = %s", got)
	}
	if got := e.events(audit.MCPOAuthGrantedName); len(got) != 1 || got[0].Details["device_name"] != "Kitchen" {
		t.Fatalf("the audit log = %+v", got)
	}
	_, userCode = e.deviceStarted("\u202e\u200b ", "read")
	r, out = e.do("POST", deviceLookupPath, map[string]any{"code": userCode})
	e.mustStatus(r, 200, out)
	if out["device"] != "" {
		t.Fatalf("an empty name: %v", out)
	}
}

// A refused start (20 pending from one address) leaves the 20 pending.
func TestDeviceTooManyPendingKeepsThem(t *testing.T) {
	e := ownerEnv(t)
	c := newClientAt(e, "198.51.100.90")
	for i := range devicePendingPerAddress {
		if _, err := e.server.devices.start(time.Now(), prefixKey("198.51.100.90", 64), deviceCodeHash(string(rune('a'+i))), "x", "read", nil); err != nil {
			t.Fatal(err)
		}
	}
	before := e.server.devices.size()
	if resp, out := c.do("POST", deviceSignInPath, map[string]any{"device": "x"}); resp.StatusCode != 429 || errCode(out) != "rate_limited" {
		t.Fatalf("the 21st: %d %v", resp.StatusCode, out)
	}
	if after := e.server.devices.size(); after != before {
		t.Fatalf("pending went from %d to %d", before, after)
	}
}
