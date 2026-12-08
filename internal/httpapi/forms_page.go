package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"regexp"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/auth"
)

// The form page (OpenSpec change desk-forms, design D4): /f/<token> serves the
// task page document (t.html), never the app, whose script draws the form
// from GET /api/v1/forms/{token} (task 3.5). /f/<token>?embed=1 is the same
// document, drawn without chrome, that the form's allowed origins may frame:
// its Content-Security-Policy names them in frame-ancestors. Every other page,
// an unusable link and a form without origins included, keeps
// frame-ancestors 'none' and X-Frame-Options DENY.

// maxEmbedOrigins bounds the frame-ancestors list of one form.
const maxEmbedOrigins = 20

// embedHost is the host (and port) of an allowed origin: letters, digits,
// dots and hyphens only, so nothing can end the CSP source or add another.
var embedHost = regexp.MustCompile(`^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?$`)

// embedOrigin reads one allowed origin as a CSP source: an http or https
// origin, without credentials, path, query, fragment or wildcard. ok is false
// for anything else, which is then left out.
func embedOrigin(raw string) (string, bool) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.User != nil || u.Opaque != "" ||
		u.RawQuery != "" || u.ForceQuery || u.Fragment != "" || (u.Path != "" && u.Path != "/") {
		return "", false
	}
	host := strings.ToLower(u.Host)
	if !embedHost.MatchString(host) {
		return "", false
	}
	return u.Scheme + "://" + host, true
}

// embedOrigins are a form's allowed origins as CSP sources, without
// duplicates, at most maxEmbedOrigins.
func embedOrigins(raw json.RawMessage) []string {
	var list []string
	if json.Unmarshal(raw, &list) != nil {
		return nil
	}
	var out []string
	seen := map[string]bool{}
	for _, o := range list {
		src, ok := embedOrigin(o)
		if !ok || seen[src] {
			continue
		}
		seen[src] = true
		out = append(out, src)
		if len(out) == maxEmbedOrigins {
			break
		}
	}
	return out
}

// formEmbedOrigins are the origins that may frame the form behind the page's
// token, after the same limits and use-time checks as the form's API; none
// for anything unusable, so such a page can't be framed.
func (s *Server) formEmbedOrigins(r *http.Request) []string {
	token, _, _ := strings.Cut(strings.TrimPrefix(r.URL.Path, "/f/"), "/")
	ip := clientIP(r)
	// Guessing links costs as much as guessing passwords, here too: an address
	// that used up its attempts learns nothing, not even from a right guess.
	if !s.forms.addr.allow(ip) || s.limiter.blocked(ip) {
		return nil
	}
	ctx := r.Context()
	l, err := s.auth.LookupFormLink(ctx, token)
	if errors.Is(err, auth.ErrFormLinkInvalid) {
		_ = s.limiter.allow(ip)
		return nil
	}
	if err != nil || !s.forms.read.allow(l.ID) {
		return nil
	}
	lf, ok, err := s.usableForm(ctx, l)
	if err != nil || !ok {
		return nil
	}
	return embedOrigins(lf.form["origins"])
}

// formPage serves a request form's page: the task page document, not indexed,
// without referrer, never stored, framable only by the form's origins when
// embedded.
func (s *Server) formPage(web http.Handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		publicHeaders(w)
		if r.URL.Query().Get("embed") == "1" {
			if origins := s.formEmbedOrigins(r); len(origins) > 0 {
				h := w.Header()
				h.Set("Content-Security-Policy", strings.Replace(h.Get("Content-Security-Policy"),
					"frame-ancestors 'none'", "frame-ancestors "+strings.Join(origins, " "), 1))
				// Browsers that read both would let DENY win.
				h.Del("X-Frame-Options")
			}
		}
		r2 := r.Clone(r.Context())
		r2.URL.Path = "/t.html"
		web.ServeHTTP(noStoreWriter{w}, r2)
	}
}
