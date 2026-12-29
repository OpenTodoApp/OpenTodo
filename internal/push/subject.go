package push

import (
	"net"
	"net/url"
	"strings"
)

// privateSuffixes are names no one outside the network can reach (RFC 6761, RFC 6762,
// RFC 8375, the ICANN-reserved .internal) and common home-router domains.
var privateSuffixes = []string{".internal", ".local", ".localhost", ".lan", ".home", ".home.arpa", ".corp", ".intranet", ".private", ".test", ".invalid", ".example"}

// publicSubject reports whether a VAPID subject is a contact a push service takes
// (#3543): a mailto: address, or an https: address whose host is a public name.
// Apple's push service refuses an https subject on a private name, such as
// https://todo.internal, with 403 BadJwtToken; such a server sends DefaultSubject.
func publicSubject(subject string) bool {
	u, err := url.Parse(subject)
	if err != nil {
		return false
	}
	switch u.Scheme {
	case "mailto":
		return u.Opaque != ""
	case "https":
	default:
		return false
	}
	host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
	if host == "" || !strings.Contains(host, ".") || net.ParseIP(host) != nil {
		return false
	}
	for _, s := range privateSuffixes {
		if strings.HasSuffix(host, s) {
			return false
		}
	}
	return true
}
