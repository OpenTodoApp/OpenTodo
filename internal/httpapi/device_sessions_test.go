package httpapi

import (
	"context"
	"fmt"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/mcpoauth"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Devices alongside other sessions (the account-access spec delta).

// deviceRefused checks that every token of a signed-in device stopped working.
func (e *env) deviceRefused(name, access, refresh string) {
	e.t.Helper()
	if status, out := e.asDevice(access, "GET", "/api/v1/me", nil); status != 401 {
		e.t.Fatalf("%s: the access token answered %d %v", name, status, out)
	}
	if status, out := e.deviceRefresh(refresh); status != 400 || errCode(out) != "invalid_grant" {
		e.t.Fatalf("%s: the refresh token answered %d %v", name, status, out)
	}
}

// Devices are listed with the apps, under the name they gave, with their
// access; another person cannot sign one out; signing one out refuses its
// tokens.
func TestDeviceSessionsListAndRevoke(t *testing.T) {
	e := ownerEnv(t)
	access, refresh := e.deviceSignIn("Kitchen", "read")
	keep, _ := e.deviceSignIn("Hall", "full")
	appAccess, _ := e.appSignIn("iPhone")
	list := e.appSessions()
	if len(list) != 3 {
		t.Fatalf("sessions = %v", list)
	}
	var kitchen map[string]any
	kinds := map[string]int{}
	for _, a := range list {
		kinds[a["kind"].(string)]++
		if a["device"] == "Kitchen" {
			kitchen = a
		}
	}
	if kinds["app"] != 1 || kinds["device"] != 2 || kitchen == nil || kitchen["scope"] != "read" || kitchen["kind"] != "device" ||
		kitchen["workspaces"] != nil || kitchen["lastUsedAt"].(float64) <= 0 {
		t.Fatalf("sessions = %v", list)
	}
	m, _ := e.member("member@example.com", "198.51.100.9")
	if resp, out := m.do("DELETE", appSessionsPath+"/"+kitchen["id"].(string), nil); resp.StatusCode != 404 {
		t.Fatalf("another person's revoke: %d %v", resp.StatusCode, out)
	}
	resp, out := e.do("DELETE", appSessionsPath+"/"+kitchen["id"].(string), nil)
	e.mustStatus(resp, 204, out)
	e.deviceRefused("revoked", access, refresh)
	for name, tok := range map[string]string{"the other device": keep, "the app": appAccess} {
		if status, _ := e.asDevice(tok, "GET", "/api/v1/me", nil); status != 200 {
			t.Fatalf("%s was signed out too: %d", name, status)
		}
	}
	if resp, out := e.do("DELETE", appSessionsPath+"/"+kitchen["id"].(string), nil); resp.StatusCode != 404 {
		t.Fatalf("revoking twice: %d %v", resp.StatusCode, out)
	}
	if got := e.events(audit.MCPOAuthRevokedName); len(got) != 1 || got[0].Details["oauth_client_id"] != mcpoauth.DeviceClientID {
		t.Fatalf("revoked events: %+v", got)
	}
}

// deviceSignOut posts a refresh token to the sign-out route from the device.
func (e *env) deviceSignOut(refresh string) (int, map[string]any) {
	e.t.Helper()
	resp, out := e.bearerClient().do("POST", deviceSignOutPath, map[string]any{"refresh_token": refresh})
	return resp.StatusCode, out
}

// A device with the scope read ends its own grant with its refresh token. An
// unknown token gets the same answer and ends nothing, so the answer never
// tells whether a token exists.
func TestDeviceSignOut(t *testing.T) {
	e := ownerEnv(t)
	access, refresh := e.deviceSignIn("Panel", "read")
	if s, out := e.asDevice(access, "POST", "/api/v1/app/sign-out", nil); s == 204 {
		t.Fatalf("a device signed out through the app route: %d %v", s, out)
	}
	if s, out := e.deviceSignOut("unknown"); s != 204 || out != nil || len(e.appSessions()) != 1 {
		t.Fatalf("unknown token: %d %v", s, out)
	}
	for name, body := range map[string]any{"no token": map[string]any{}, "not an object": []any{}, "unknown field": map[string]any{"refresh_token": refresh, "x": 1}} {
		resp, out := e.bearerClient().do("POST", deviceSignOutPath, body)
		e.deviceExpect(name, resp.StatusCode, out, 400, "invalid_request")
	}
	if s, out := e.deviceSignOut(refresh); s != 204 || out != nil {
		t.Fatalf("sign-out: %d %v", s, out)
	}
	e.deviceRefused("signed out", access, refresh)
	if list := e.appSessions(); len(list) != 0 {
		t.Fatalf("sessions = %v", list)
	}
	if s, out := e.deviceSignOut(refresh); s != 204 || out != nil {
		t.Fatalf("signing out again: %d %v", s, out)
	}
	if got := e.events(audit.MCPOAuthRevokedName); len(got) != 1 {
		t.Fatalf("revoked events: %+v", got)
	}
}

// A device that lost the answer to its last refresh holds only the token it
// already exchanged: it ends the grant all the same, recorded as a reuse. So
// does a token that has expired.
func TestDeviceSignOutAfterALostAnswer(t *testing.T) {
	e := ownerEnv(t)
	_, first := e.deviceSignIn("Panel", "read")
	status, out := e.deviceRefresh(first)
	if status != 200 {
		t.Fatalf("refresh: %d %v", status, out)
	}
	if s, out := e.deviceSignOut(first); s != 204 || out != nil {
		t.Fatalf("sign-out with the exchanged token: %d %v", s, out)
	}
	if list := e.appSessions(); len(list) != 0 {
		t.Fatalf("sessions = %v", list)
	}
	e.deviceRefused("signed out", out["access_token"].(string), out["refresh_token"].(string))
	if got := e.events(audit.MCPOAuthRefreshReusedName); len(got) != 1 || got[0].Details["device_name"] != "Panel" {
		t.Fatalf("refresh_reused events: %+v", got)
	}

	_, refresh := e.deviceSignIn("Hall", "read")
	e.now.Advance(mcpoauth.RefreshTTL + time.Hour)
	if s, out := e.deviceSignOut(refresh); s != 204 || out != nil {
		t.Fatalf("sign-out with an expired token: %d %v", s, out)
	}
	if n := e.count(`SELECT COUNT(*) FROM device_sign_in_grant`); n != 0 {
		t.Fatalf("%d grants left", n)
	}
}

// Signing out has a window of its own: the 11th in a minute is refused, for a
// valid token as for an unknown one, and polling goes on; a used up poll limit
// does not keep a device from signing out.
func TestDeviceSignOutLimit(t *testing.T) {
	e := ownerEnv(t)
	_, refresh := e.deviceSignIn("Panel", "read")
	c := newClientAt(e, "198.51.100.91")
	for i := range deviceSignOutsPerMinute {
		if resp, out := c.do("POST", deviceSignOutPath, map[string]any{"refresh_token": "unknown"}); resp.StatusCode != 204 {
			t.Fatalf("sign-out %d: %d %v", i, resp.StatusCode, out)
		}
	}
	for name, tok := range map[string]string{"valid": refresh, "unknown": "unknown"} {
		resp, out := c.do("POST", deviceSignOutPath, map[string]any{"refresh_token": tok})
		e.deviceExpect(name, resp.StatusCode, out, 429, "rate_limited")
		if resp.Header.Get("Retry-After") == "" {
			t.Errorf("%s: no Retry-After", name)
		}
	}
	if n := len(e.appSessions()); n != 1 {
		t.Fatalf("%d devices after refused sign-outs", n)
	}
	if resp, out := c.do("POST", deviceTokenPath, map[string]any{"grant_type": "refresh_token", "refresh_token": refresh}); resp.StatusCode != 200 {
		t.Fatalf("a refresh from the same address: %d %v", resp.StatusCode, out)
	} else {
		refresh = out["refresh_token"].(string)
	}

	p := newClientAt(e, "198.51.100.92")
	for range devicePollsPerMinute + 1 {
		p.do("POST", deviceTokenPath, map[string]any{"grant_type": "refresh_token", "refresh_token": "x"})
	}
	if resp, out := p.do("POST", deviceSignOutPath, map[string]any{"refresh_token": refresh}); resp.StatusCode != 204 {
		t.Fatalf("sign-out behind a used up poll limit: %d %v", resp.StatusCode, out)
	}
	if n := len(e.appSessions()); n != 0 {
		t.Fatalf("%d devices left", n)
	}
}

// Sign out everywhere ends the devices with the other sessions.
func TestDeviceSignOutEverywhere(t *testing.T) {
	e := ownerEnv(t)
	access, refresh := e.deviceSignIn("Kitchen", "full")
	resp, out := e.do("POST", "/api/v1/me/sign-out-everywhere", nil)
	e.mustStatus(resp, 204, out)
	e.deviceRefused("sign out everywhere", access, refresh)
}

// A password change ends the devices.
func TestDevicePasswordChange(t *testing.T) {
	e := ownerEnv(t)
	access, refresh := e.deviceSignIn("Kitchen", "full")
	resp, out := e.do("POST", "/api/v1/me/password", map[string]string{"currentPassword": "correct horse battery", "newPassword": "another long passphrase"})
	requireStatus(t, "password change", resp, 204, out)
	e.deviceRefused("password change", access, refresh)
}

// Deactivation ends a member's devices, and a sign-in approved before it
// gives no tokens afterwards.
func TestDeviceDeactivation(t *testing.T) {
	e := ownerEnv(t)
	m, mid := e.member("member@example.com", "198.51.100.10")
	e.now.Freeze(time.Now())
	signIn := func(device, scope string) string {
		deviceCode, userCode := e.deviceStarted(device, scope)
		if s, out := m.deviceApprove(userCode, true, nil); s != 204 {
			t.Fatalf("approve: %d %v", s, out)
		}
		return deviceCode
	}
	status, tokens := e.devicePoll(signIn("Kitchen", "full"))
	if status != 200 {
		t.Fatalf("collect: %d %v", status, tokens)
	}
	access, refresh := tokens["access_token"].(string), tokens["refresh_token"].(string)
	deviceCode := signIn("Hall", "read")
	resp, out := e.do("POST", "/api/v1/users/"+mid+"/deactivate", nil)
	e.mustStatus(resp, 200, out)
	e.deviceRefused("deactivated", access, refresh)
	if status, out := e.devicePoll(deviceCode); status != 400 || errCode(out) != "access_denied" {
		t.Fatalf("a sign-in approved before the deactivation: %d %v", status, out)
	}
	if n := e.count(`SELECT COUNT(*) FROM device_sign_in_grant WHERE user_id = '` + mid + `'`); n != 0 {
		t.Fatalf("%d grants after the deactivation", n)
	}
}

// deviceEndings are the four actions that end every device of a person: e is
// the owner's browser, m the person's and mid their id.
var deviceEndings = map[string]func(e, m *env, mid string){
	"sign out everywhere": func(e, m *env, mid string) {
		resp, out := m.do("POST", "/api/v1/me/sign-out-everywhere", nil)
		m.mustStatus(resp, 204, out)
	},
	"password change": func(e, m *env, mid string) {
		resp, out := m.do("POST", "/api/v1/me/password", map[string]string{"currentPassword": "member long password", "newPassword": "another long passphrase"})
		requireStatus(e.t, "password change", resp, 204, out)
	},
	"password reset": func(e, m *env, mid string) {
		_, secret, err := e.server.auth.IssuePasswordReset(context.Background(), e.ownerID(), mid, 0)
		if err != nil {
			e.t.Fatal(err)
		}
		resp, out := newClientAt(e, "198.51.100.12").do("POST", "/api/v1/password-resets/"+secret, map[string]string{"password": "a brand new passphrase"})
		e.mustStatus(resp, 204, out)
	},
	"deactivation": func(e, m *env, mid string) {
		resp, out := e.do("POST", "/api/v1/users/"+mid+"/deactivate", nil)
		e.mustStatus(resp, 200, out)
	},
}

// eachDeviceEnding runs check for each ending with a member who can use it.
func eachDeviceEnding(t *testing.T, check func(t *testing.T, e, m *env, mid string, end func())) {
	t.Helper()
	for name, end := range deviceEndings {
		t.Run(name, func(t *testing.T) {
			e := ownerEnv(t)
			m, mid := e.member("member@example.com", "198.51.100.11")
			e.now.Freeze(time.Now())
			check(t, e, m, mid, func() { end(e, m, mid) })
		})
	}
}

// An approval that no device has collected yet is stopped by each of the four
// endings: the next poll is access_denied and no grant is created (D5).
func TestDeviceApprovalNotCollectedEndings(t *testing.T) {
	eachDeviceEnding(t, func(t *testing.T, e, m *env, mid string, end func()) {
		deviceCode, userCode := e.deviceStarted("Kitchen", "full")
		if s, out := m.deviceApprove(userCode, true, nil); s != 204 {
			t.Fatalf("approve: %d %v", s, out)
		}
		end()
		status, out := e.devicePoll(deviceCode)
		e.deviceExpect("collect", status, out, 400, "access_denied")
		if out["access_token"] != nil {
			t.Fatalf("a token was issued: %v", out)
		}
		if n := e.count(`SELECT COUNT(*) FROM device_sign_in_grant`); n != 0 {
			t.Fatalf("%d grants", n)
		}
	})
}

// An ending that lands while a device collects, after its grant was created
// and before the access token is attached, leaves it no token that works (D5).
func TestDeviceEndingWhileCollecting(t *testing.T) {
	eachDeviceEnding(t, func(t *testing.T, e, m *env, mid string, end func()) {
		g, refresh, err := e.server.mcpOAuth.CreateDeviceGrant(context.Background(), mid, "Kitchen", "full", nil, 0)
		if err != nil {
			t.Fatal(err)
		}
		end()
		e.deviceAttachRefused(g)
		status, out := e.deviceRefresh(refresh)
		e.deviceExpect("the refresh token", status, out, 400, "invalid_grant")
	})
}

// The same for an ending between the rotation of the refresh token and the
// new access token.
func TestDeviceEndingWhileRefreshing(t *testing.T) {
	eachDeviceEnding(t, func(t *testing.T, e, m *env, mid string, end func()) {
		deviceCode, userCode := e.deviceStarted("Kitchen", "full")
		if s, out := m.deviceApprove(userCode, true, nil); s != 204 {
			t.Fatalf("approve: %d %v", s, out)
		}
		tokens := e.deviceCollected(deviceCode)
		first := tokens["refresh_token"].(string)
		g, err := e.server.mcpOAuth.DeviceGrantByRefresh(context.Background(), first)
		if err != nil {
			t.Fatal(err)
		}
		next, err := e.server.mcpOAuth.RotateDeviceRefresh(context.Background(), g.ID, first)
		if err != nil {
			t.Fatal(err)
		}
		end()
		e.deviceAttachRefused(g)
		e.deviceRefused("after the ending", tokens["access_token"].(string), next)
	})
}

// deviceAttachRefused mints an access token for a grant that has ended: the
// answer is invalid_grant, and neither the token nor a grant is left.
func (e *env) deviceAttachRefused(g mcpoauth.DeviceGrant) {
	e.t.Helper()
	w := httptest.NewRecorder()
	if plain, ok := e.server.issueDeviceAccess(w, httptest.NewRequest("POST", deviceTokenPath, nil), g); ok || plain != "" {
		e.t.Fatal("an access token was handed out after the ending")
	}
	if w.Code != 400 || !strings.Contains(w.Body.String(), `"invalid_grant"`) {
		e.t.Fatalf("attach: %d %s", w.Code, w.Body)
	}
	if n := e.count(`SELECT COUNT(*) FROM api_tokens WHERE name LIKE 'Device%'`); n != 0 {
		e.t.Fatalf("%d access tokens were kept", n)
	}
	if n := e.count(`SELECT COUNT(*) FROM device_sign_in_grant`); n != 0 {
		e.t.Fatalf("%d grants", n)
	}
}

// deviceApps is the person's list of apps as the device reads it.
func (e *env) deviceApps(access string) string {
	e.t.Helper()
	return e.appList(e.bearerClient(), bearer(access)...)
}

// A device's entry in the person's list of apps belongs to the device: a later
// access token changes and removes it, and ending the device drops it.
func TestDeviceEntryInTheListOfApps(t *testing.T) {
	e := ownerEnv(t)
	put := func(access, address string) {
		t.Helper()
		if s, out := e.asDevice(access, "PUT", "/api/v1/apps/self", map[string]any{"app": "family", "url": address}); s != 200 {
			t.Fatalf("put %s: %d %v", address, s, out)
		}
	}
	refreshed := func(refresh string) (string, string) {
		t.Helper()
		status, out := e.deviceRefresh(refresh)
		if status != 200 {
			t.Fatalf("refresh: %d %v", status, out)
		}
		return out["access_token"].(string), out["refresh_token"].(string)
	}
	access, refresh := e.deviceSignIn("Family", "full")
	put(access, "https://one.example")
	access, refresh = refreshed(refresh)
	put(access, "https://two.example")
	if got := e.deviceApps(access); got != "family https://two.example;" {
		t.Fatalf("after a new address: %q", got)
	}
	access, refresh = refreshed(refresh)
	if s, out := e.asDevice(access, "DELETE", "/api/v1/apps/self", nil); s != 204 {
		t.Fatalf("delete: %d %v", s, out)
	}
	if got := e.deviceApps(access); got != "" {
		t.Fatalf("after the device removed it: %q", got)
	}

	// Another token's entry stays when the device ends.
	_, other := e.newAppToken("full")
	if resp, out := e.bearerClient().do("PUT", "/api/v1/apps/self", map[string]any{"app": "read", "url": "https://read.example"}, bearer(other)...); resp.StatusCode != 200 {
		t.Fatalf("another app: %d %v", resp.StatusCode, out)
	}
	put(access, "https://three.example")
	_, refresh = refreshed(refresh)
	if s, out := e.deviceSignOut(refresh); s != 204 {
		t.Fatalf("sign-out: %d %v", s, out)
	}
	if got := e.appList(e); got != "read https://read.example;" {
		t.Fatalf("after the device signed out: %q", got)
	}

	// Signed out in Settings.
	access, _ = e.deviceSignIn("Family", "full")
	put(access, "https://four.example")
	id := e.appSessions()[0]["id"].(string)
	resp, out := e.do("DELETE", appSessionsPath+"/"+id, nil)
	e.mustStatus(resp, 204, out)
	if got := e.appList(e); got != "read https://read.example;" {
		t.Fatalf("after signing the device out in Settings: %q", got)
	}
}

// Each of the four endings drops the entries of the devices it ends; for a
// deactivated account, whose data is frozen, once it is active again.
func TestDeviceEntryInTheListOfAppsEndings(t *testing.T) {
	eachDeviceEnding(t, func(t *testing.T, e, m *env, mid string, end func()) {
		for i := range 2 {
			deviceCode, userCode := e.deviceStarted("Family", "full")
			if s, out := m.deviceApprove(userCode, true, nil); s != 204 {
				t.Fatalf("approve: %d %v", s, out)
			}
			access := e.deviceCollected(deviceCode)["access_token"].(string)
			if s, out := e.asDevice(access, "PUT", "/api/v1/apps/self", map[string]any{"app": "family", "url": fmt.Sprintf("https://%d.example", i)}); s != 200 {
				t.Fatalf("put: %d %v", s, out)
			}
		}
		end()
		if strings.HasSuffix(t.Name(), "/deactivation") {
			resp, out := e.do("POST", "/api/v1/users/"+mid+"/reactivate", nil)
			e.mustStatus(resp, 200, out)
		}
		p, err := e.sync.Get(context.Background(), mid, "user_prefs", "me")
		if err != nil {
			t.Fatal(err)
		}
		if got := opsync.StringOf(p["apps"]); got != "" {
			t.Fatalf("the list still holds %s", got)
		}
	})
}

// A person who must set up a second factor first can neither open the page nor
// approve.
func TestDeviceApprovalAndTheSecondFactor(t *testing.T) {
	m := newMFAEnv(t)
	mc, _ := m.member("member@example.com", "203.0.113.70")
	deviceCode, userCode := m.deviceStarted("Kitchen", "read")
	resp, out := m.do("PUT", "/api/v1/settings/mfa", map[string]string{"required": "all"})
	m.mustStatus(resp, 200, out)
	for _, req := range []struct{ method, path string }{{"GET", devicePagePath}, {"POST", deviceLookupPath}, {"POST", deviceAnswerPath}} {
		resp, out := mc.do(req.method, req.path, map[string]any{"code": userCode})
		if resp.StatusCode != 403 || errCode(out) != "mfa_enrolment_required" {
			t.Fatalf("%s %s: %d %v", req.method, req.path, resp.StatusCode, out)
		}
	}
	status, out := m.deviceToken(map[string]any{"grant_type": deviceGrantType, "device_code": deviceCode})
	m.deviceExpect("still pending", status, out, 400, "authorization_pending")
}

// On an end-to-end encrypted account a device reads what an API token of its
// scope reads, ciphertext, and nothing hands it the key.
func TestDeviceOnAnEncryptedAccount(t *testing.T) {
	e := ownerEnv(t)
	resp, out := e.do("PUT", "/api/v1/encryption/keys", keyRecord(1, 1))
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": ct("title")})
	e.mustStatus(resp, 201, out)
	access, _ := e.deviceSignIn("Panel", "read")
	token := e.token("read")
	for _, path := range []string{"/api/v1/tasks", "/api/v1/encryption/keys"} {
		ds, do := e.asDevice(access, "GET", path, nil)
		ts, to := e.asDevice(token, "GET", path, nil)
		if ds != ts || string(mustJSON(do)) != string(mustJSON(to)) {
			t.Fatalf("%s: device %d %v, token %d %v", path, ds, do, ts, to)
		}
		if path == "/api/v1/tasks" && !strings.Contains(string(mustJSON(do)), ct("title")) {
			t.Fatalf("tasks = %v", do)
		}
	}
}

// The races of a refresh, staged as for the app (grant_refresh_test.go): a
// token exchanged by another request meanwhile ends the grant, a lost swap is
// tried again, and one that keeps losing hands nothing out.
func TestDeviceRefreshRaces(t *testing.T) {
	const tokens = `SELECT COUNT(*) FROM api_tokens WHERE name LIKE 'Device%'`
	t.Run("reuse between lookup and rotate", func(t *testing.T) {
		e := ownerEnv(t)
		_, refresh := e.deviceSignIn("Kitchen", "full")
		e.reuseBeforeRotate("device_sign_in_grant")
		status, out := e.deviceRefresh(refresh)
		e.wantAnswer("raced", status, out, appReused)
		if e.count(`SELECT COUNT(*) FROM device_sign_in_grant`) != 0 || e.count(tokens) != 0 {
			t.Fatal("the grant was not revoked")
		}
	})
	t.Run("swap lost once is retried", func(t *testing.T) {
		e := ownerEnv(t)
		_, refresh := e.deviceSignIn("Kitchen", "full")
		e.loseSwapOnce("device_sign_in_grant", "Device")
		status, out := e.deviceRefresh(refresh)
		e.wantTokens("refresh", status, out, "full", refresh, true, func(access string) bool {
			s, _ := e.asDevice(access, "GET", "/api/v1/me", nil)
			return s == 200
		})
	})
	t.Run("swap attempts run out", func(t *testing.T) {
		e := ownerEnv(t)
		_, refresh := e.deviceSignIn("Kitchen", "full")
		held := e.count(tokens)
		e.loseEverySwap("device_sign_in_grant")
		status, out := e.deviceRefresh(refresh)
		e.wantAnswer("exhausted", status, out, appSwapLost)
		if n := e.count(tokens); n != held {
			t.Fatalf("%d device tokens, want %d: the minted token was kept", n, held)
		}
	})
}

// deviceStuck makes the database refuse to delete access tokens, as a full
// disk would, until the returned function is called.
func (e *env) deviceStuck() (freed func()) {
	e.t.Helper()
	run := func(q string) {
		if _, err := e.db.Exec(q); err != nil {
			e.t.Fatal(err)
		}
	}
	run(`CREATE TRIGGER stuck BEFORE DELETE ON api_tokens BEGIN SELECT RAISE(ABORT, 'stuck'); END`)
	return func() { run(`DROP TRIGGER stuck`) }
}

// A device that could not be signed out is reported as such and stays listed,
// so nobody believes a stolen display is out; the next try ends it. The same
// for a reused refresh token.
func TestDeviceSignOutFailing(t *testing.T) {
	for name, signOut := range map[string]func(e *env, used, refresh, id string) int{
		"in Settings": func(e *env, _, _, id string) int {
			resp, _ := e.do("DELETE", "/api/v1/me/apps/"+id, nil)
			return resp.StatusCode
		},
		"by the device": func(e *env, _, refresh, _ string) int {
			status, _ := e.deviceSignOut(refresh)
			return status
		},
		"by a reused token": func(e *env, used, _, _ string) int {
			status, _ := e.deviceRefresh(used)
			return status
		},
	} {
		t.Run(name, func(t *testing.T) {
			e := ownerEnv(t)
			_, used := e.deviceSignIn("Kitchen", "read")
			status, out := e.deviceRefresh(used)
			if status != 200 {
				t.Fatalf("refresh: %d %v", status, out)
			}
			access, refresh := out["access_token"].(string), out["refresh_token"].(string)
			g, err := e.server.mcpOAuth.DeviceGrantByRefresh(context.Background(), refresh)
			if err != nil {
				t.Fatal(err)
			}
			freed := e.deviceStuck()
			if s := signOut(e, used, refresh, g.ID); s != 500 {
				t.Fatalf("a sign-out that failed: %d", s)
			}
			if s, _ := e.asDevice(access, "GET", "/api/v1/me", nil); s != 200 {
				t.Fatalf("the device after a failed sign-out: %d", s)
			}
			freed()
			if s := signOut(e, used, refresh, g.ID); s != 204 && s != 400 {
				t.Fatalf("the second try: %d", s)
			}
			e.deviceRefused("after the second try", access, refresh)
		})
	}
}

// A refresh that cannot delete the old access token hands out no new one: no
// token is left that signing out would not find.
func TestDeviceRefreshThatCannotDropTheOldToken(t *testing.T) {
	e := ownerEnv(t)
	_, refresh := e.deviceSignIn("Kitchen", "read")
	held := `SELECT COUNT(*) FROM device_sign_in_grant g JOIN api_tokens t ON t.id = g.token_id`
	freed := e.deviceStuck()
	if status, out := e.deviceRefresh(refresh); status != 500 || out["access_token"] != nil {
		t.Fatalf("refresh: %d %v", status, out)
	}
	freed()
	if e.count(held) != 1 {
		t.Fatal("the grant no longer names the token the device holds")
	}
	if resp, out := e.do("POST", "/api/v1/me/sign-out-everywhere", nil); resp.StatusCode/100 != 2 {
		t.Fatalf("sign out everywhere: %d %v", resp.StatusCode, out)
	}
	if n := e.count(`SELECT COUNT(*) FROM device_sign_in_grant`); n != 0 {
		t.Fatalf("%d grants", n)
	}
}

// A client that hangs up during a sign-out, or right after sending a stolen
// refresh token, does not keep the device signed in.
func TestDeviceSignOutOutlivesTheClient(t *testing.T) {
	e := ownerEnv(t)
	access, refresh := e.deviceSignIn("Kitchen", "read")
	g, err := e.server.mcpOAuth.DeviceGrantByRefresh(context.Background(), refresh)
	if err != nil {
		t.Fatal(err)
	}
	gone, cancel := context.WithCancel(context.Background())
	cancel()
	if err := e.server.revokeDeviceGrant(gone, g, false); err != nil {
		t.Fatal(err)
	}
	e.deviceRefused("after the client hung up", access, refresh)
}

// A new sign-in removes the person's expired devices, and their apps go with them.
func TestDeviceExpiredLeavesTheListOfApps(t *testing.T) {
	e := ownerEnv(t)
	access, _ := e.deviceSignIn("Family", "full")
	if s, out := e.asDevice(access, "PUT", "/api/v1/apps/self", map[string]any{"app": "family", "url": "https://one.example"}); s != 200 {
		t.Fatalf("put: %d %v", s, out)
	}
	if _, err := e.db.Exec(`UPDATE device_sign_in_grant SET refresh_expires_at = 1`); err != nil {
		t.Fatal(err)
	}
	access, _ = e.deviceSignIn("Kitchen", "read")
	if got := e.deviceApps(access); got != "" {
		t.Fatalf("the list still holds %q", got)
	}
}
