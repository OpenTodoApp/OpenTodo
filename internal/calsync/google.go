package calsync

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/config"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	ob "github.com/OpenTodoApp/opentodo/internal/outbound"
	"github.com/OpenTodoApp/opentodo/internal/settings"
)

// Google's OAuth endpoints and the scope calendar sync asks for (design D13).
const (
	GoogleAuthURL  = "https://accounts.google.com/o/oauth2/v2/auth"
	GoogleTokenURL = "https://oauth2.googleapis.com/token"
	GoogleScope    = "https://www.googleapis.com/auth/calendar"
	// GoogleClientIDKey is the owner's client id in the settings table.
	GoogleClientIDKey = "calendar_sync.google_client_id"
	// StateTTL bounds a pending Google sign-in.
	StateTTL = 10 * time.Minute
)

// GoogleClient is the owner's OAuth client.
type GoogleClient struct {
	ID, Secret string
	// FromEnv is set when OPENTODO_GOOGLE_* configure it.
	FromEnv bool
}

// googleClientID is the shape of every client ID Google issues: the project
// number, a dash, a key and ".apps.googleusercontent.com".
var googleClientID = regexp.MustCompile(`^[0-9]+-[A-Za-z0-9_]+\.apps\.googleusercontent\.com$`)

// GoogleClientIDValid reports whether id has the shape of a Google client ID.
// Google answers any other value with its own "Error 401: invalid_client"
// page, which never returns to OpenTodo (GitHub issue #3795).
func GoogleClientIDValid(id string) bool { return googleClientID.MatchString(id) }

// Complete reports whether both values are there.
func (g GoogleClient) Complete() bool { return g.ID != "" && g.Secret != "" }

// GoogleConfig resolves the Google client: the environment, else the settings
// table and the secrets file.
type GoogleConfig struct {
	Env     config.GoogleConfig
	Store   *settings.Store
	Secrets *Secrets
}

// Client returns the configured client (maybe incomplete).
func (g *GoogleConfig) Client(ctx context.Context) (GoogleClient, error) {
	if g.Env.Set() {
		return GoogleClient{ID: g.Env.ClientID, Secret: g.Env.ClientSecret, FromEnv: true}, nil
	}
	var c GoogleClient
	if _, err := g.Store.Get(ctx, GoogleClientIDKey, &c.ID); err != nil {
		return c, err
	}
	secret, err := g.Secrets.Get(GoogleSecretKey)
	c.Secret = secret
	return c, err
}

// Save stores the owner's client; a nil secret keeps the stored one, an empty
// one removes it.
func (g *GoogleConfig) Save(ctx context.Context, id string, secret *string) error {
	if err := g.Store.Set(ctx, GoogleClientIDKey, strings.TrimSpace(id)); err != nil {
		return err
	}
	if secret == nil {
		return nil
	}
	if *secret == "" {
		return g.Secrets.Delete(GoogleSecretKey)
	}
	return g.Secrets.Set(GoogleSecretKey, strings.TrimSpace(*secret))
}

// PKCE returns a new code verifier and its S256 challenge.
func PKCE() (verifier, challenge string) {
	verifier = ids.Secret(48)
	sum := sha256.Sum256([]byte(verifier))
	return verifier, base64.RawURLEncoding.EncodeToString(sum[:])
}

// StateHash is how a state is stored (never the state itself).
func StateHash(state string) string { return hash16(state) + hash16("calsync\x00"+state) }

// AuthorizationURL is Google's consent page for this client, asking for a
// refresh token.
func AuthorizationURL(authURL, clientID, redirectURI, state, challenge string) string {
	q := url.Values{
		"client_id": {clientID}, "redirect_uri": {redirectURI}, "response_type": {"code"}, "scope": {GoogleScope},
		"access_type": {"offline"}, "prompt": {"consent"}, "include_granted_scopes": {"true"},
		"state": {state}, "code_challenge": {challenge}, "code_challenge_method": {"S256"},
	}
	return authURL + "?" + q.Encode()
}

// Token is an answer of Google's token endpoint.
type Token struct {
	Access  string
	Refresh string
	Expires time.Time
	// Scope is the granted scopes, space-separated ("" when not said).
	Scope string
}

// GrantsCalendar reports whether the calendar scope was granted: Google's
// consent page lets a person untick it. A token that names no scopes counts
// as granted.
func (t *Token) GrantsCalendar() bool {
	return t.Scope == "" || slices.Contains(strings.Fields(t.Scope), GoogleScope)
}

// Results of a Google sign-in that name their cause, each shown with the
// matching section of the guide (OpenSpec change google-sync-guide).
const (
	// ResultDenied: Google returned access_denied (the person declined, or
	// is not a test user of an app in Testing).
	ResultDenied = "denied"
	// ResultAuthorizationFailed: Google returned another error.
	ResultAuthorizationFailed = "authorization_failed"
	// ResultRedirectMismatch: Google refused the redirect address.
	ResultRedirectMismatch = "redirect_uri_mismatch"
	// ResultClientRefused: Google refused the owner's client id or secret.
	ResultClientRefused = "google_client_refused"
	// ResultScopeNotGranted: the calendar permission was unticked.
	ResultScopeNotGranted = "scope_not_granted"
	// ResultCalDAVDisabled: Google's CalDAV answered 403 to a fresh grant,
	// which means the CalDAV API is not enabled in the owner's project.
	ResultCalDAVDisabled = "caldav_api_disabled"
)

// GoogleCallbackResult maps the error Google put on the callback address to
// a result. Only known codes pass; anything else is ResultAuthorizationFailed,
// so the address never carries text Google or a third party chose.
func GoogleCallbackResult(code string) string {
	switch code {
	case "access_denied":
		return ResultDenied
	case "redirect_uri_mismatch":
		return ResultRedirectMismatch
	}
	return ResultAuthorizationFailed
}

// GoogleDiscoveryResult is the result of a discovery that failed right after
// a granted sign-in: a 403 means the CalDAV API is off in the owner's project.
func GoogleDiscoveryResult(err error) string {
	var e *Error
	if !errors.As(err, &e) {
		return "internal_error"
	}
	if e.Reason == ReasonUnauthorized && e.Status == http.StatusForbidden {
		return ResultCalDAVDisabled
	}
	return e.Reason
}

// TokenEndpoint talks to Google's token endpoint.
type TokenEndpoint struct {
	HTTP *http.Client
	URL  string
	now  func() time.Time
}

func (t *TokenEndpoint) post(ctx context.Context, form url.Values) (*Token, error) {
	return postToken(ctx, t.HTTP, t.URL, form, t.now, googleTokenError)
}

// googleTokenError: every refusal of the grant or the client asks to reconnect.
func googleTokenError(a tokenAnswer) string {
	switch a.Error {
	case "invalid_grant", "unauthorized_client", "invalid_client":
		return ReasonUnauthorized
	}
	return ""
}

// googleExchangeError: a refused client or redirect address is the owner's
// set-up, not the person's grant (google-sync-guide).
func googleExchangeError(a tokenAnswer) string {
	switch a.Error {
	case "invalid_client", "unauthorized_client":
		return ResultClientRefused
	case "redirect_uri_mismatch":
		return ResultRedirectMismatch
	}
	return googleTokenError(a)
}

// tokenAnswer is an OAuth token endpoint's JSON answer.
type tokenAnswer struct {
	Access      string `json:"access_token"`
	Refresh     string `json:"refresh_token"`
	ExpiresIn   int64  `json:"expires_in"`
	Scope       string `json:"scope"`
	Error       string `json:"error"`
	Description string `json:"error_description"`
}

// postToken sends a form to an OAuth token endpoint (Google's or Microsoft's)
// and reads its answer; reasonOf maps a refusal to a stored reason ("" for
// none in particular).
func postToken(ctx context.Context, client *http.Client, endpoint string, form url.Values, clock func() time.Time, reasonOf func(tokenAnswer) string) (*Token, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, &Error{Reason: ReasonInvalid}
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")
	resp, err := client.Do(req)
	if err != nil {
		return nil, &Error{Reason: ob.Reason(err)}
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<16))
	if err != nil {
		return nil, &Error{Reason: ob.Reason(err)}
	}
	var out tokenAnswer
	_ = json.Unmarshal(body, &out)
	now := time.Now
	if clock != nil {
		now = clock
	}
	if r := reasonOf(out); out.Error != "" && r != "" {
		return nil, &Error{Reason: r}
	}
	switch {
	case resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode == http.StatusServiceUnavailable:
		return nil, &Error{Reason: ReasonRateLimited, Until: retryAfter(resp.Header, now())}
	case resp.StatusCode != http.StatusOK || out.Access == "":
		return nil, statusError(resp.StatusCode)
	}
	if out.ExpiresIn <= 0 {
		out.ExpiresIn = 3600
	}
	return &Token{Access: out.Access, Refresh: out.Refresh, Scope: out.Scope, Expires: now().Add(time.Duration(out.ExpiresIn) * time.Second)}, nil
}

// Exchange trades an authorization code for tokens.
func (t *TokenEndpoint) Exchange(ctx context.Context, c GoogleClient, code, verifier, redirectURI string) (*Token, error) {
	return postToken(ctx, t.HTTP, t.URL, url.Values{"grant_type": {"authorization_code"}, "code": {code}, "code_verifier": {verifier},
		"redirect_uri": {redirectURI}, "client_id": {c.ID}, "client_secret": {c.Secret}}, t.now, googleExchangeError)
}

// Refresh gets a new access token; a revoked grant is ReasonUnauthorized.
func (t *TokenEndpoint) Refresh(ctx context.Context, c GoogleClient, refresh string) (*Token, error) {
	return t.post(ctx, url.Values{"grant_type": {"refresh_token"}, "refresh_token": {refresh}, "client_id": {c.ID}, "client_secret": {c.Secret}})
}

// tokenCache keeps access tokens in memory per connection (never stored).
type tokenCache struct {
	mu sync.Mutex
	m  map[string]Token
}

func (c *tokenCache) get(id string, now time.Time) (string, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	t, ok := c.m[id]
	if !ok || now.Add(time.Minute).After(t.Expires) {
		return "", false
	}
	return t.Access, true
}

func (c *tokenCache) put(id string, t Token) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.m == nil {
		c.m = map[string]Token{}
	}
	c.m[id] = t
}

func (c *tokenCache) drop(id string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	delete(c.m, id)
}
