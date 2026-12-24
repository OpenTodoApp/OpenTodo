package issues

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	ob "github.com/OpenTodoApp/opentodo/internal/outbound"
)

// Request limits (spec "Request limits", design D2).
const (
	Timeout = 20 * time.Second
	MaxBody = 2 << 20
	PerPage = 100
)

// NewHTTPClient builds the client of every provider request: the outbound
// policy's dialer (the webhooks' private-network switch), no proxy, a 20 s
// timeout and no redirects (outbound.NewClient follows none unless asked: a
// redirect would carry the token to another host).
func NewHTTPClient(allowPrivate func(context.Context) bool) *http.Client {
	return ob.NewClient(&ob.Dialer{AllowPrivate: allowPrivate}, Timeout)
}

// api performs requests against one provider API base with the token.
type api struct {
	client  *http.Client
	base    string
	auth    func(h http.Header)
	version string
	now     func() time.Time
}

// response is a successful answer: the body (nil for 304) and its headers.
type response struct {
	body        []byte
	header      http.Header
	notModified bool
}

// get requests base+path?query, conditional on etag when set.
func (a *api) get(ctx context.Context, path string, query url.Values, etag string) (*response, error) {
	return a.do(ctx, http.MethodGet, path, query, nil, etag)
}

// post sends a JSON body to base+path?query. Providers whose read API is a
// POST (Linear's GraphQL, Azure DevOps' WIQL) use it; it never changes data.
func (a *api) post(ctx context.Context, path string, query url.Values, body []byte) (*response, error) {
	return a.do(ctx, http.MethodPost, path, query, body, "")
}

func (a *api) do(ctx context.Context, method, path string, query url.Values, payload []byte, etag string) (*response, error) {
	target := a.base + path
	if len(query) > 0 {
		target += "?" + query.Encode()
	}
	var rd io.Reader
	if payload != nil {
		rd = bytes.NewReader(payload)
	}
	req, err := http.NewRequestWithContext(ctx, method, target, rd)
	if err != nil {
		return nil, &Error{ReasonConnection}
	}
	req.Header.Set("User-Agent", "OpenTodo/"+a.version)
	a.auth(req.Header)
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if etag != "" {
		req.Header.Set("If-None-Match", etag)
	}
	resp, err := a.client.Do(req)
	if err != nil {
		return nil, &Error{ob.Reason(err)}
	}
	defer resp.Body.Close()
	switch {
	case resp.StatusCode == http.StatusNotModified:
		return &response{header: resp.Header, notModified: true}, nil
	case resp.StatusCode >= 300 && resp.StatusCode < 400:
		return nil, &Error{ReasonRedirect}
	case resp.StatusCode == http.StatusTooManyRequests, resp.StatusCode == http.StatusForbidden && rateLimited(resp.Header):
		return nil, &RateLimitedError{Until: resetTime(resp.Header, a.now())}
	case resp.StatusCode == http.StatusUnauthorized, resp.StatusCode == http.StatusForbidden:
		return nil, &Error{ReasonUnauthorized}
	case resp.StatusCode == http.StatusNotFound:
		return nil, &Error{ReasonNotFoundRemote}
	case resp.StatusCode < 200 || resp.StatusCode >= 300:
		return nil, &Error{ob.StatusReason(resp.StatusCode)}
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, MaxBody+1))
	if err != nil {
		return nil, &Error{ob.Reason(err)}
	}
	if len(body) > MaxBody {
		return nil, &Error{ReasonTooLarge}
	}
	return &response{body: body, header: resp.Header}, nil
}

// rateLimited reports whether a 403 is the provider's rate limit rather than a
// refused token: a Retry-After or an exhausted remaining count.
func rateLimited(h http.Header) bool {
	return h.Get("Retry-After") != "" || h.Get("X-RateLimit-Remaining") == "0" || h.Get("RateLimit-Remaining") == "0"
}

// resetTime reads when requests may resume: X-RateLimit-Reset or
// RateLimit-Reset (Unix seconds), else Retry-After (seconds or a future HTTP
// date), else one minute from now.
func resetTime(h http.Header, now time.Time) time.Time {
	for _, k := range []string{"X-RateLimit-Reset", "RateLimit-Reset"} {
		if v, err := strconv.ParseInt(strings.TrimSpace(h.Get(k)), 10, 64); err == nil && v > 0 {
			if t := time.Unix(v, 0).UTC(); t.After(now) {
				return t
			}
		}
	}
	if t, date, ok := ob.RetryAfter(h, now); ok && (!date || t.After(now)) {
		return t
	}
	return now.Add(time.Minute)
}

// isoTime is the updated-since parameter: the cursor minus one second, since
// both providers compare inclusively and the deterministic op ids make the
// overlap harmless (design, Risks).
func isoTime(ms int64) string {
	return time.UnixMilli(ms).Add(-time.Second).UTC().Format(time.RFC3339)
}

func parseTime(s string) int64 {
	if s == "" {
		return 0
	}
	for _, layout := range []string{time.RFC3339, "2006-01-02T15:04:05.999999999-0700", "2006-01-02T15:04:05-0700"} {
		if t, err := time.Parse(layout, s); err == nil {
			return t.UnixMilli()
		}
	}
	return 0
}

// parseMillis reads a time given as Unix milliseconds in a string (ClickUp).
func parseMillis(s string) int64 {
	v, err := strconv.ParseInt(strings.TrimSpace(s), 10, 64)
	if err != nil || v <= 0 {
		return 0
	}
	return v
}

// hostName is the host part of a connection's host.
func hostName(host string) string {
	if u, err := url.Parse(host); err == nil {
		return strings.ToLower(u.Hostname())
	}
	return ""
}

// cursors remembers the opaque token of each page of a cursor-paginated
// listing, so a numbered page can be asked for (design D4). A page whose token
// is not known yet is reached by walking from the nearest known one.
type cursors struct{ tokens map[string]map[int]string }

func newCursors() *cursors { return &cursors{tokens: map[string]map[int]string{}} }

// fetchFn reads one page from a token and returns the next page's token, or
// "" on the last page.
type fetchFn func(token string) (next string, err error)

// page reads page n of the listing named key. Pages before n that must be
// walked are read and dropped; only page n's result is kept by fetch.
func (c *cursors) page(key string, n int, walk, fetch fetchFn) (more bool, err error) {
	m := c.tokens[key]
	if m == nil || n <= 1 {
		m = map[int]string{1: ""}
		c.tokens[key] = m
	}
	n = max(n, 1)
	start := n
	for ; start > 1; start-- {
		if _, ok := m[start]; ok {
			break
		}
	}
	for p := start; p < n; p++ {
		next, err := walk(m[p])
		if err != nil {
			return false, err
		}
		if next == "" {
			return false, nil
		}
		m[p+1] = next
	}
	next, err := fetch(m[n])
	if err != nil {
		return false, err
	}
	if next != "" {
		m[n+1] = next
	}
	return next != "", nil
}

// hasNext reports whether a page has a successor: a Link rel="next", GitLab's
// X-Next-Page, or a full page when neither header is present.
func hasNext(h http.Header, n int) bool {
	if l := h.Get("Link"); l != "" {
		return strings.Contains(l, `rel="next"`)
	}
	if _, ok := h["X-Next-Page"]; ok {
		return strings.TrimSpace(h.Get("X-Next-Page")) != ""
	}
	return n >= PerPage
}

// NewProvider builds the provider client of a connection.
func NewProvider(client *http.Client, provider, host, token, version string) (Provider, error) {
	a := &api{client: client, base: APIBase(provider, host), version: version, now: time.Now, auth: authFor(provider, token)}
	host = strings.TrimRight(host, "/")
	switch provider {
	case GitHub:
		return &githubClient{api: a}, nil
	case GitLab:
		return &gitlabClient{api: a}, nil
	case Gitea:
		return &giteaClient{api: a}, nil
	case Jira:
		return &jiraClient{api: a, host: host, cloud: strings.HasSuffix(hostName(host), ".atlassian.net"), cursors: newCursors()}, nil
	case Linear:
		return &linearClient{api: a, cursors: newCursors()}, nil
	case Trello:
		return &trelloClient{api: a}, nil
	case Redmine:
		return &redmineClient{api: a, host: host}, nil
	case OpenProject:
		return &openProjectClient{api: a, host: host}, nil
	case Deck:
		return &deckClient{api: a, host: host}, nil
	case AzureDevOps:
		return &azureClient{api: a, host: host}, nil
	case ClickUp:
		return &clickUpClient{api: a, cursors: newCursors()}, nil
	}
	return nil, fmt.Errorf("issues: unknown provider %q", provider)
}
