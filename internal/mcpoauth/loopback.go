package mcpoauth

import (
	"errors"
	"net/url"
	"strconv"
	"strings"
	"unicode"
)

// LocalAppName is what people see for a client that registered a loopback
// redirect (RFC 8252 §7.3): an app on the person's computer, never one of the
// known AI connector platforms.
const LocalAppName = "Local app on this computer"

// ErrLoopbackRedirect is a loopback redirect address that breaks a rule; its
// message says which.
var ErrLoopbackRedirect = errors.New("invalid loopback redirect address")

type loopbackRedirectError struct{ reason string }

func (e loopbackRedirectError) Error() string { return e.reason }
func (e loopbackRedirectError) Unwrap() error { return ErrLoopbackRedirect }

// ValidLoopbackRedirect checks an RFC 8252 §7.3 loopback redirect address:
// http://127.0.0.1 or http://[::1] on any port, without user information,
// fragment, wildcard, white space or control characters. The port is ignored
// when matching, so an app may use a fresh ephemeral port at every
// authorization; the host literal, path and query match exactly.
func ValidLoopbackRedirect(uri string) error {
	_, err := parseLoopbackRedirect(uri)
	return err
}

// IsLoopbackRedirect reports whether uri is a valid loopback redirect
// address.
func IsLoopbackRedirect(uri string) bool {
	return ValidLoopbackRedirect(uri) == nil
}

// parseLoopbackRedirect parses and validates a loopback redirect address.
func parseLoopbackRedirect(uri string) (*url.URL, error) {
	fail := func(reason string) (*url.URL, error) { return nil, loopbackRedirectError{reason} }
	if uri == "" {
		return fail("the redirect address is empty")
	}
	if len(uri) > 2000 {
		return fail("the redirect address is longer than 2,000 characters")
	}
	for _, r := range uri {
		if unicode.IsSpace(r) || unicode.IsControl(r) {
			return fail("the redirect address contains white space")
		}
	}
	if strings.Contains(uri, "*") {
		return fail("the redirect address must be exact; wildcards are not supported")
	}
	if strings.Contains(uri, "\\") {
		return fail("the redirect address must not contain a backslash")
	}
	if !strings.HasPrefix(uri, "http://") {
		return fail("a loopback redirect address must start with http://")
	}
	u, err := url.Parse(uri)
	if err != nil || !u.IsAbs() || u.Scheme != "http" || u.Opaque != "" {
		return fail("the redirect address is not an absolute http address")
	}
	if u.User != nil {
		return fail("the redirect address must not contain a user name or password")
	}
	if u.Fragment != "" || strings.Contains(uri, "#") {
		return fail("the redirect address must not contain a fragment (#)")
	}
	// The host has to be exactly one of the two loopback IP literals, with an
	// optional numeric port. Anything else (localhost, 127.0.0.2, a host name,
	// an unbracketed IPv6 address or a zone) is refused.
	var host string
	switch u.Hostname() {
	case "127.0.0.1":
		host = "127.0.0.1"
	case "::1":
		host = "[::1]"
	default:
		return fail("a loopback redirect address must use 127.0.0.1 or [::1] as its host")
	}
	if u.Host != host {
		if !strings.HasPrefix(u.Host, host+":") {
			return fail("a loopback redirect address must use 127.0.0.1 or [::1] as its host")
		}
		port := strings.TrimPrefix(u.Host, host+":")
		if port == "" {
			return fail("the redirect address has an empty port")
		}
		for i := 0; i < len(port); i++ {
			if port[i] < '0' || port[i] > '9' {
				return fail("the redirect address has an invalid port")
			}
		}
		n, err := strconv.Atoi(port)
		if err != nil || n < 1 || n > 65535 {
			return fail("the redirect address has an invalid port")
		}
	}
	if u.Path != "" && !strings.HasPrefix(u.Path, "/") {
		return fail("the redirect address has an invalid path")
	}
	return u, nil
}

// loopbackRedirectMatches reports whether requested is stored with any port:
// the same loopback host literal, path and query, ignoring the port. Both
// must be valid loopback redirect addresses.
func loopbackRedirectMatches(stored, requested string) bool {
	s, err := parseLoopbackRedirect(stored)
	if err != nil {
		return false
	}
	r, err := parseLoopbackRedirect(requested)
	if err != nil {
		return false
	}
	return s.Hostname() == r.Hostname() &&
		s.EscapedPath() == r.EscapedPath() &&
		s.RawQuery == r.RawQuery && s.ForceQuery == r.ForceQuery
}

// allLoopbackRedirects reports whether there is at least one redirect address
// and every one is a loopback redirect.
func allLoopbackRedirects(uris []string) bool {
	if len(uris) == 0 {
		return false
	}
	for _, uri := range uris {
		if !IsLoopbackRedirect(uri) {
			return false
		}
	}
	return true
}

// Loopback reports whether every redirect address of the client is an
// RFC 8252 loopback redirect.
func (c Client) Loopback() bool { return allLoopbackRedirects(c.RedirectURIs) }

// Public reports whether the client is a public client: it holds no secret
// and authenticates with PKCE alone. Dynamic loopback clients are public; the
// built-in app client and every confidential client are not.
func (c Client) Public() bool {
	return !c.BuiltIn() && !c.SecretSet && c.Loopback()
}
