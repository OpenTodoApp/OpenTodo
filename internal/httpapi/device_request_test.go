package httpapi

import (
	"fmt"
	"slices"
	"strings"
	gosync "sync"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
)

// What a device asks for and what the person makes of it (device-sign-in D4):
// the workspaces it names, and the narrowing of its access and workspaces.

// deviceWorkspace creates a workspace of e's person and returns its id.
func (e *env) deviceWorkspace(name string) string {
	e.t.Helper()
	resp, out := e.do("POST", "/api/v1/workspaces", map[string]any{"name": name})
	e.mustStatus(resp, 201, out)
	return out["id"].(string)
}

// deviceAsks starts a sign-in with body and returns its codes.
func (e *env) deviceAsks(body map[string]any) (deviceCode, userCode string) {
	e.t.Helper()
	status, out := e.deviceStart(body)
	if status != 200 {
		e.t.Fatalf("start %v: %d %v", body, status, out)
	}
	return out["device_code"].(string), out["user_code"].(string)
}

// deviceAnswers approves as the signed-in browser e, with a confirmed session.
func (e *env) deviceAnswers(body map[string]any) (int, map[string]any) {
	e.t.Helper()
	e.confirmed()
	resp, out := e.do("POST", deviceAnswerPath, body)
	return resp.StatusCode, out
}

// deviceCollected polls once and returns the token response.
func (e *env) deviceCollected(deviceCode string) map[string]any {
	e.t.Helper()
	status, out := e.devicePoll(deviceCode)
	if status != 200 {
		e.t.Fatalf("collect: %d %v", status, out)
	}
	return out
}

// deviceLookup is the confirmation's view of a user code.
func (e *env) deviceLookup(userCode string) map[string]any {
	e.t.Helper()
	resp, out := e.do("POST", deviceLookupPath, map[string]any{"code": userCode})
	e.mustStatus(resp, 200, out)
	return out
}

// deviceReaches checks that the token response names the workspaces and that
// its access token reaches them and no other.
func (e *env) deviceReaches(step string, tokens map[string]any, want ...string) {
	e.t.Helper()
	slices.Sort(want)
	if got := string(mustJSON(tokens["workspaces"])); got != string(mustJSON(want)) {
		e.t.Fatalf("%s: the token response names the workspaces %s, want %v", step, got, want)
	}
	s, list := e.asDevice(tokens["access_token"].(string), "GET", "/api/v1/workspaces", nil)
	if s != 200 {
		e.t.Fatalf("%s: workspaces: %d %v", step, s, list)
	}
	got := []string{}
	for _, ws := range list["workspaces"].([]any) {
		got = append(got, ws.(map[string]any)["id"].(string))
	}
	slices.Sort(got)
	if !slices.Equal(got, want) {
		e.t.Fatalf("%s: the device reaches %v, want %v", step, got, want)
	}
}

// A device that asks for Home gets Home only, also after a refresh, and the
// confirmation named it before the answer.
func TestDeviceAsksForAWorkspace(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	home, _ := e.deviceWorkspace("Home"), e.deviceWorkspace("Work")
	deviceCode, userCode := e.deviceAsks(map[string]any{"device": "Kitchen", "scope": "full", "workspaces": []string{home}})
	info := e.deviceLookup(userCode)
	if want := fmt.Sprintf(`[{"id":%q,"name":"Home"}]`, home); string(mustJSON(info["workspaces"])) != want {
		t.Fatalf("lookup names %s, want %s", mustJSON(info["workspaces"]), want)
	}
	if s, out := e.deviceAnswers(map[string]any{"code": userCode}); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	tokens := e.deviceCollected(deviceCode)
	e.deviceReaches("collected", tokens, home)
	status, tokens := e.deviceRefresh(tokens["refresh_token"].(string))
	if status != 200 {
		t.Fatalf("refresh: %d %v", status, tokens)
	}
	e.deviceReaches("refreshed", tokens, home)
	if got := e.events(audit.MCPOAuthGrantedName); len(got) != 1 || got[0].Details["workspace_count"] != "1" {
		t.Fatalf("granted = %+v", got)
	}
}

// A device that names no workspace is unlimited: the lookup carries no
// workspaces and the token response says null.
func TestDeviceAsksForEveryWorkspace(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	deviceCode, userCode := e.deviceAsks(map[string]any{"device": "Kitchen", "scope": "read"})
	if info := e.deviceLookup(userCode); hasKey(info, "workspaces") {
		t.Fatalf("lookup = %v", info)
	}
	if s, out := e.deviceAnswers(map[string]any{"code": userCode}); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	tokens := e.deviceCollected(deviceCode)
	if ws, ok := tokens["workspaces"]; !ok || ws != nil || tokens["scope"] != "read" {
		t.Fatalf("tokens = %v", tokens)
	}
	status, tokens := e.deviceRefresh(tokens["refresh_token"].(string))
	if ws, ok := tokens["workspaces"]; status != 200 || !ok || ws != nil || tokens["scope"] != "read" {
		t.Fatalf("refresh: %d %v", status, tokens)
	}
}

func hasKey(m map[string]any, k string) bool { _, ok := m[k]; return ok }

// Malformed workspaces are refused at the start and leave nothing pending. The
// route checks the form only: an id nobody has is accepted, so an
// unauthenticated caller learns nothing about which workspaces exist.
func TestDeviceStartWorkspaces(t *testing.T) {
	e := ownerEnv(t)
	many := make([]string, 51)
	for i := range many {
		many[i] = fmt.Sprintf("ws-%d", i)
	}
	for name, ws := range map[string]any{
		"empty list": []string{}, "51": many, "empty id": []string{""}, "a space": []string{"a b"}, "too long": []string{strings.Repeat("a", 65)},
		"not text": []any{1}, "not a list": "home", "a slash": []string{"../x"},
	} {
		status, out := e.deviceStart(map[string]any{"device": "x", "scope": "read", "workspaces": ws})
		e.deviceExpect(name, status, out, 400, "invalid_request")
	}
	if n := e.server.devices.size(); n != 0 {
		t.Fatalf("%d sign-ins pending after refusals", n)
	}
	for name, ws := range map[string][]string{"fifty": many[:50], "unknown": {"00000000-0000-4000-8000-000000000000"}} {
		if status, out := e.deviceStart(map[string]any{"device": "x", "workspaces": ws}); status != 200 {
			t.Fatalf("%s: %d %v", name, status, out)
		}
	}
}

// The person narrows a request for Home and Garage to Home, and cannot widen
// one: a workspace that was not requested, or is not theirs, is refused and the
// device stays pending.
func TestDeviceNarrowingAndWideningWorkspaces(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	home, garage, work := e.deviceWorkspace("Home"), e.deviceWorkspace("Garage"), e.deviceWorkspace("Work")
	m, _ := e.member("member@example.com", "198.51.100.21")
	theirs := m.deviceWorkspace("Theirs")
	deviceCode, userCode := e.deviceAsks(map[string]any{"device": "Kitchen", "scope": "full", "workspaces": []string{home, garage, theirs}})
	if got := string(mustJSON(e.deviceLookup(userCode))); !strings.Contains(got, home) || !strings.Contains(got, garage) || strings.Contains(got, theirs) || strings.Contains(got, "Theirs") {
		t.Fatalf("lookup = %s", got)
	}
	for name, ws := range map[string][]string{"not requested": {home, work}, "not the person's": {home, theirs}, "unknown": {"nope"}, "none": {}} {
		status, out := e.deviceAnswers(map[string]any{"code": userCode, "workspaces": ws})
		e.deviceExpect(name, status, out, 400, "invalid_input")
		if strings.Contains(string(mustJSON(out)), "Theirs") {
			t.Fatalf("%s: the refusal names another person's workspace: %v", name, out)
		}
	}
	status, out := e.devicePoll(deviceCode)
	e.deviceExpect("pending after refusals", status, out, 400, "authorization_pending")
	if s, out := e.deviceAnswers(map[string]any{"code": userCode, "workspaces": []string{home, home}}); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	e.deviceReaches("narrowed", e.deviceCollected(deviceCode), home)
}

// An approval that names no workspaces grants the requested ones that are the
// person's own.
func TestDeviceRequestPartlyThePersons(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	home := e.deviceWorkspace("Home")
	m, _ := e.member("member@example.com", "198.51.100.22")
	theirs := m.deviceWorkspace("Theirs")
	deviceCode, userCode := e.deviceAsks(map[string]any{"device": "Kitchen", "workspaces": []string{theirs, home}})
	if s, out := e.deviceAnswers(map[string]any{"code": userCode}); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	e.deviceReaches("collected", e.deviceCollected(deviceCode), home)
}

// When nothing requested is the person's, the lookup says so with an empty
// list and no name, and an approval is refused; cancelling works.
func TestDeviceRequestNoneOfThePersons(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	home := e.deviceWorkspace("Home")
	m, _ := e.member("member@example.com", "198.51.100.23")
	theirs := m.deviceWorkspace("Theirs")
	deviceCode, userCode := e.deviceAsks(map[string]any{"device": "Kitchen", "workspaces": []string{theirs}})
	info := e.deviceLookup(userCode)
	if string(mustJSON(info["workspaces"])) != "[]" || strings.Contains(string(mustJSON(info)), "Theirs") || strings.Contains(string(mustJSON(info)), theirs) {
		t.Fatalf("lookup = %v", info)
	}
	for name, body := range map[string]map[string]any{
		"none named":          {"code": userCode},
		"the requested one":   {"code": userCode, "workspaces": []string{theirs}},
		"one of the person's": {"code": userCode, "workspaces": []string{home}},
	} {
		status, out := e.deviceAnswers(body)
		e.deviceExpect(name, status, out, 400, "invalid_input")
	}
	status, out := e.devicePoll(deviceCode)
	e.deviceExpect("pending", status, out, 400, "authorization_pending")
	if s, out := e.deviceApprove(userCode, false, nil); s != 204 {
		t.Fatalf("cancel: %d %v", s, out)
	}
}

// The person gives a device that asked for full only read, which the token
// response shows and a refresh keeps. A read request cannot be widened.
func TestDeviceNarrowingAndWideningTheScope(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	deviceCode, userCode := e.deviceAsks(map[string]any{"device": "Kitchen", "scope": "full"})
	for _, scope := range []string{"admin", "agent", "app", ""} {
		status, out := e.deviceAnswers(map[string]any{"code": userCode, "scope": scope})
		e.deviceExpect("scope "+scope, status, out, 400, "invalid_input")
	}
	if s, out := e.deviceAnswers(map[string]any{"code": userCode, "scope": "read"}); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	if got := e.events(audit.MCPOAuthGrantedName); len(got) != 1 || got[0].Details["token_scope"] != "read" {
		t.Fatalf("granted = %+v", got)
	}
	tokens := e.deviceCollected(deviceCode)
	for _, step := range []string{"collected", "refreshed"} {
		if tokens["scope"] != "read" {
			t.Fatalf("%s: %v", step, tokens)
		}
		if s, out := e.asDevice(tokens["access_token"].(string), "POST", "/api/v1/tasks", map[string]any{"title": "No"}); s != 403 || errCode(out) != "insufficient_scope" {
			t.Fatalf("%s: a write: %d %v", step, s, out)
		}
		_, tokens = e.deviceRefresh(tokens["refresh_token"].(string))
	}

	deviceCode, userCode = e.deviceAsks(map[string]any{"device": "Panel", "scope": "read"})
	status, out := e.deviceAnswers(map[string]any{"code": userCode, "scope": "full"})
	e.deviceExpect("widening", status, out, 400, "invalid_input")
	status, out = e.devicePoll(deviceCode)
	e.deviceExpect("pending after widening", status, out, 400, "authorization_pending")
	if s, out := e.deviceAnswers(map[string]any{"code": userCode, "scope": "read"}); s != 204 {
		t.Fatalf("the requested scope by name: %d %v", s, out)
	}
}

// Two polls at the same moment after the approval: exactly one gets tokens,
// the other slow_down, and there is one grant, listed once. The other poll is
// told to wait, not that the code is used up, because the device may need the
// code again if the answer is lost (device-lost-answer).
func TestDeviceConcurrentPolls(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	for range 10 {
		deviceCode, userCode := e.deviceStarted("Kitchen", "full")
		if s, out := e.deviceApprove(userCode, true, nil); s != 204 {
			t.Fatalf("approve: %d %v", s, out)
		}
		e.now.Advance(deviceInterval + time.Second)
		before := e.count(`SELECT COUNT(*) FROM device_sign_in_grant`)
		type result struct {
			status int
			out    map[string]any
		}
		results := make([]result, 2)
		var wg gosync.WaitGroup
		for i := range results {
			c := e.bearerClient()
			wg.Go(func() {
				resp, out := c.do("POST", deviceTokenPath, map[string]any{"grant_type": deviceGrantType, "device_code": deviceCode})
				results[i] = result{resp.StatusCode, out}
			})
		}
		wg.Wait()
		if results[0].status != 200 {
			results[0], results[1] = results[1], results[0]
		}
		if results[0].status != 200 || results[0].out["access_token"] == nil || results[0].out["refresh_token"] == nil {
			t.Fatalf("no poll got tokens: %v", results)
		}
		e.deviceExpect("the other poll", results[1].status, results[1].out, 400, "slow_down")
		if results[1].out["access_token"] != nil {
			t.Fatalf("both polls got tokens: %v", results)
		}
		if n := e.count(`SELECT COUNT(*) FROM device_sign_in_grant`); n != before+1 {
			t.Fatalf("%d new grants", n-before)
		}
		e.now.Advance(time.Minute) // the start limit
	}
	if n := len(e.appSessions()); n != 10 {
		t.Fatalf("%d devices listed", n)
	}
}

// A long name keeps at most 100 bytes and no broken character; one that is
// missing or empty after cleaning stays empty, which the web app shows as
// "Unnamed device".
func TestDeviceNameLengthAndMissing(t *testing.T) {
	e := ownerEnv(t)
	e.now.Freeze(time.Now())
	// Byte 100 falls inside a two-byte character: 99 letters and then "ä".
	long := strings.Repeat("a", 99) + strings.Repeat("ä", 101)
	deviceCode, userCode := e.deviceStarted(long, "read")
	if got := e.deviceLookup(userCode)["device"]; got != strings.Repeat("a", 99) {
		t.Fatalf("a name of %d bytes: %q", len(long), got)
	}
	if s, out := e.deviceApprove(userCode, true, nil); s != 204 {
		t.Fatalf("approve: %d %v", s, out)
	}
	e.deviceCollected(deviceCode)
	if list := e.appSessions(); len(list) != 1 || list[0]["device"] != strings.Repeat("a", 99) {
		t.Fatalf("sessions = %v", list)
	}
	for name, body := range map[string]map[string]any{
		"missing": {"scope": "read"}, "empty": {"device": ""}, "invisible": {"device": " \u202e\u200b\u0007 "},
	} {
		deviceCode, userCode := e.deviceAsks(body)
		if got := e.deviceLookup(userCode)["device"]; got != "" {
			t.Fatalf("%s: lookup %q", name, got)
		}
		if s, out := e.deviceApprove(userCode, true, nil); s != 204 {
			t.Fatalf("%s: approve: %d %v", name, s, out)
		}
		tokens := e.deviceCollected(deviceCode)
		if s, me := e.asDevice(tokens["access_token"].(string), "GET", "/api/v1/me", nil); s != 200 {
			t.Fatalf("%s: me: %d %v", name, s, me)
		}
	}
	unnamed := 0
	for _, a := range e.appSessions() {
		if a["kind"] == "device" && a["device"] == "" {
			unnamed++
		}
	}
	if unnamed != 3 {
		t.Fatalf("%d unnamed devices listed, want 3", unnamed)
	}
}

// The link uses the configured base URL, whatever address the device called.
func TestDeviceLinkUsesTheBaseURL(t *testing.T) {
	e := newEnvWithBase(t, "https://todo.example.com", false)
	resp, out := e.bearerClient().do("POST", deviceSignInPath, map[string]any{"device": "Kitchen"})
	e.mustStatus(resp, 200, out)
	if out["verification_uri"] != "https://todo.example.com/device" ||
		out["verification_uri_complete"] != "https://todo.example.com/device?code="+out["user_code"].(string) {
		t.Fatalf("start = %v", out)
	}
}

// Wrong codes count together over looking up, approving and cancelling.
func TestDeviceWrongCodesCountTogether(t *testing.T) {
	e := ownerEnv(t)
	_, userCode := e.deviceStarted("Kitchen", "read")
	e.confirmed()
	paths := []string{deviceLookupPath, deviceAnswerPath, deviceCancelPath}
	for i := range deviceWrongPerAccount {
		if r, out := e.do("POST", paths[i%3], map[string]any{"code": "BBBB-BBBB"}); r.StatusCode != 404 || errCode(out) != "not_found" {
			t.Fatalf("wrong code %d: %d %v", i, r.StatusCode, out)
		}
	}
	for _, path := range paths {
		if r, out := e.do("POST", path, map[string]any{"code": userCode}); r.StatusCode != 429 || errCode(out) != "rate_limited" {
			t.Fatalf("%s after the limit: %d %v", path, r.StatusCode, out)
		}
	}
}
