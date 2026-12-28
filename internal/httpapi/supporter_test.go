package httpapi

import (
	"crypto/ed25519"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/supporter"
)

// The supporter's badge (OpenSpec change supporting-member, "Adding the badge with a key").

// trustSupporterKey makes the server trust a test key and returns a signer.
func (e *env) trustSupporterKey() func(account string) string {
	priv := ed25519.NewKeyFromSeed(make([]byte, ed25519.SeedSize))
	pub, _ := priv.Public().(ed25519.PublicKey)
	e.sync.SetSupporterKeys(supporter.Verifier{pub})
	return func(account string) string {
		e.t.Helper()
		key, err := supporter.Sign(priv, supporter.Badge{Account: account, Year: 2026, Day: "2026-12-28", Stamps: []string{supporter.StampHelper}})
		if err != nil {
			e.t.Fatal(err)
		}
		return key
	}
}

func TestSupporterBadge(t *testing.T) {
	e := ownerEnv(t)
	e.sync.SetSupporterKeys(nil)
	if _, out := e.do("GET", "/api/v1/supporter", nil); out["account"] != "" {
		t.Errorf("a code from a version that trusts no key: %v", out)
	}
	sign := e.trustSupporterKey()
	resp, out := e.do("GET", "/api/v1/supporter", nil)
	e.mustStatus(resp, 200, out)
	account := out["account"].(string)
	if len(out) != 1 || !supporter.ValidAccountCode(account) {
		t.Fatalf("%v", out)
	}
	key := sign(account)
	for range 2 { // the same key again changes nothing
		resp, out = e.do("PUT", "/api/v1/supporter", map[string]any{"key": key})
		e.mustStatus(resp, 200, out)
		if out["year"] != 2026.0 || out["stamps"].([]any)[0] != "helper" || e.prefValue("supporter") != key {
			t.Fatalf("%v", out)
		}
	}
	if n := demoRows(t, e, `SELECT COUNT(*) FROM ops WHERE field = 'supporter'`); n != 1 {
		t.Errorf("%d writes for one badge", n)
	}
}

func TestSupporterBadgeRefuses(t *testing.T) {
	e := ownerEnv(t)
	sign := e.trustSupporterKey()
	_, full := e.newAppToken("full")
	mine := sign(supporter.AccountCode(e.userID()))
	c := e.bearerClient()
	for _, x := range []struct {
		name    string
		client  *env
		key     string
		headers []string
		status  int
		code    string
	}{
		{"not signed in", c, mine, nil, 401, "unauthorized"},
		{"an API token", c, mine, bearer(full), 403, "session_required"},
		{"one character missing", e, mine[:len(mine)-1], nil, 400, "supporter_key_invalid"},
		{"empty", e, "", nil, 400, "supporter_key_invalid"},
		{"another account's", e, sign(supporter.AccountCode("someone")), nil, 400, "supporter_other_account"},
	} {
		resp, out := x.client.do("PUT", "/api/v1/supporter", map[string]any{"key": x.key}, x.headers...)
		if resp.StatusCode != x.status || errCode(out) != x.code {
			t.Errorf("%s = %d %v", x.name, resp.StatusCode, out)
		}
	}
	if v := e.prefValue("supporter"); v != "" {
		t.Fatalf("a refused key was stored: %s", v)
	}
	last := 0
	for range 31 {
		resp, _ := e.do("PUT", "/api/v1/supporter", map[string]any{"key": "x"})
		last = resp.StatusCode
	}
	if last != 429 {
		t.Errorf("the 31st try in an hour = %d", last)
	}
}
