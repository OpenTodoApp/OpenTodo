package mcpoauth

import (
	"context"
	"errors"
	"strings"
	"testing"
)

func TestValidLoopbackRedirect(t *testing.T) {
	for _, uri := range []string{
		"http://127.0.0.1:12345/callback",
		"http://127.0.0.1/callback",
		"http://127.0.0.1:1/cb?state=abc&x=1",
		"http://[::1]:54321/callback",
		"http://[::1]/callback",
		"http://127.0.0.1:8080/",
		"http://127.0.0.1:8080",
	} {
		if err := ValidLoopbackRedirect(uri); err != nil {
			t.Errorf("%q: %v", uri, err)
		}
	}
	for _, uri := range []string{
		"",
		"https://127.0.0.1:8080/callback",
		"HTTP://127.0.0.1:8080/callback",
		"http://localhost:8080/callback",
		"http://127.0.0.2:8080/callback",
		"http://[::2]:8080/callback",
		"http://192.168.1.10:8080/callback",
		"http://example.com:8080/callback",
		"http://127.0.0.1.evil.example:8080/callback",
		"http://user@127.0.0.1:8080/callback",
		"http://127.0.0.1:8080/callback#frag",
		"http://127.0.0.1:8080/*",
		"http://127.0.0.1:0/callback",
		"http://127.0.0.1:65536/callback",
		"http://127.0.0.1:abc/callback",
		"http://127.0.0.1:/callback",
		"http://127.0.0.1:8080/cb c",
		"http://127.0.0.1:8080/cb\n",
		"http://127.0.0.1:8080\\callback",
		"http://127.0.0.1:8080/" + strings.Repeat("a", 2000),
		"ftp://127.0.0.1/callback",
		"/relative/callback",
		"http://[::1%25lo]:8080/callback",
	} {
		err := ValidLoopbackRedirect(uri)
		if err == nil {
			t.Errorf("%q was accepted", uri)
			continue
		}
		if !errors.Is(err, ErrLoopbackRedirect) || err.Error() == "" {
			t.Errorf("%q: error %v", uri, err)
		}
	}
}

// A loopback redirect matches the same host, path and query on any port; a
// different host, scheme, path or query is refused.
func TestLoopbackRedirectPortAgnosticMatching(t *testing.T) {
	c := Client{RedirectURIs: []string{"http://127.0.0.1:8123/callback"}}
	for _, uri := range []string{
		"http://127.0.0.1:8123/callback",
		"http://127.0.0.1:9321/callback",
		"http://127.0.0.1/callback",
	} {
		if !c.AllowsRedirect(uri) {
			t.Errorf("loopback client refused %q", uri)
		}
	}
	for _, uri := range []string{
		"http://[::1]:9321/callback",
		"https://127.0.0.1:8123/callback",
		"http://localhost:8123/callback",
		"http://127.0.0.1:8123/callback/",
		"http://127.0.0.1:8123/callback?x=1",
		"http://127.0.0.1:8123/callback#x",
		"http://127.0.0.1.evil.example:8123/callback",
		"http://127.0.0.1:8123/other",
		"http://127.0.0.1:8123/callback/extra",
		"http://127.0.0.1:99999/callback",
	} {
		if c.AllowsRedirect(uri) {
			t.Errorf("loopback client allowed %q", uri)
		}
	}

	v6 := Client{RedirectURIs: []string{"http://[::1]:8123/callback"}}
	if !v6.AllowsRedirect("http://[::1]:9321/callback") {
		t.Fatal("IPv6 loopback client refused another port")
	}
	if v6.AllowsRedirect("http://127.0.0.1:9321/callback") {
		t.Fatal("IPv6 loopback client allowed the IPv4 literal")
	}

	query := Client{RedirectURIs: []string{"http://127.0.0.1:8123/callback?tenant=a"}}
	if !query.AllowsRedirect("http://127.0.0.1:9321/callback?tenant=a") {
		t.Fatal("a matching loopback query was refused")
	}
	if query.AllowsRedirect("http://127.0.0.1:9321/callback?tenant=b") || query.AllowsRedirect("http://127.0.0.1:9321/callback") {
		t.Fatal("a different loopback query was allowed")
	}

	// Loopback is a redirect rule, not a connector platform, and a platform
	// client never accepts a loopback address.
	if _, ok := PlatformOf("http://127.0.0.1:8123/callback"); ok {
		t.Fatal("a loopback address was taken for a platform")
	}
	google := Client{RedirectURIs: GoogleRegistration()}
	if google.AllowsRedirect("http://127.0.0.1:8123/callback") {
		t.Fatal("a Google client accepted a loopback address")
	}
	if c.AllowsRedirect("https://oauth-redirect.googleusercontent.com/r/x") {
		t.Fatal("a loopback client accepted a platform address")
	}
}

// A loopback client holds no secret, authenticates by client id with PKCE,
// rotates its refresh token and is named as a local app.
func TestLoopbackClientIsPublic(t *testing.T) {
	s, _ := appStore(t)
	ctx := context.Background()
	redirect := "http://127.0.0.1:8123/callback"
	c, secret, err := s.CreateClient(ctx, "Codex", []string{redirect}, ScopeRead, true, "")
	if err != nil {
		t.Fatal(err)
	}
	if secret != "" || c.SecretSet || !c.Public() || !c.Loopback() || !c.RotatesRefresh() {
		t.Fatalf("public client: %+v secret=%q", c, secret)
	}
	read, err := s.Client(ctx, c.ID)
	if err != nil || read.SecretSet || !read.Public() || !read.Loopback() {
		t.Fatalf("stored public client: %+v %v", read, err)
	}
	if got, err := s.Authenticate(ctx, c.ID, ""); err != nil || got.ID != c.ID {
		t.Fatalf("authenticate public client: %+v %v", got, err)
	}
	if _, err := s.Authenticate(ctx, c.ID, "not-a-secret"); !errors.Is(err, ErrBadSecret) {
		t.Fatalf("public client authenticated with a secret: %v", err)
	}
	if got := c.DisplayName(); got != LocalAppName {
		t.Fatalf("DisplayName = %q, want %q", got, LocalAppName)
	}
	if got := c.ClaimedName(); got != "Codex" {
		t.Fatalf("ClaimedName = %q", got)
	}
	named := Client{Name: LocalAppName, Dynamic: true, RedirectURIs: []string{"http://[::1]:9000/cb"}}
	if got := named.ClaimedName(); got != "" {
		t.Fatalf("default local name quoted as claimed: %q", got)
	}

	// A confidential client still needs its secret, and the built-in client
	// never authenticates at the OAuth endpoints.
	conf, confSecret, err := s.CreateClient(ctx, "Desk", []string{"https://assistant.example/cb"}, ScopeRead, false, "u1")
	if err != nil || confSecret == "" || !conf.SecretSet || conf.Public() {
		t.Fatalf("confidential client: %+v secret=%q err=%v", conf, confSecret, err)
	}
	if _, err := s.Authenticate(ctx, conf.ID, ""); !errors.Is(err, ErrBadSecret) {
		t.Fatalf("confidential client without secret: %v", err)
	}
	if got, err := s.Authenticate(ctx, conf.ID, confSecret); err != nil || got.ID != conf.ID {
		t.Fatalf("confidential client with secret: %+v %v", got, err)
	}
	if _, err := s.Authenticate(ctx, AppClientID, ""); !errors.Is(err, ErrBadSecret) {
		t.Fatalf("built-in client authenticated: %v", err)
	}
}
