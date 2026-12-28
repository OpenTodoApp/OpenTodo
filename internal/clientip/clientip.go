// Package clientip reads a caller's address behind a proxy, for the services
// the project runs beside the server (cmd/opentodo-push-relay,
// cmd/opentodo-supporter). The server has its own rules in internal/httpapi.
package clientip

import (
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"strings"
)

// ParseTrusted reads a comma-separated list of addresses and CIDR ranges.
func ParseTrusted(list string) ([]netip.Prefix, error) {
	var out []netip.Prefix
	for v := range strings.SplitSeq(list, ",") {
		if v = strings.TrimSpace(v); v == "" {
			continue
		}
		p, err := netip.ParsePrefix(v)
		if err != nil {
			a, aerr := netip.ParseAddr(v)
			if aerr != nil {
				return nil, fmt.Errorf("%q is not an address or a CIDR range", v)
			}
			p = netip.PrefixFrom(a.Unmap(), a.Unmap().BitLen())
		}
		out = append(out, p.Masked())
	}
	return out, nil
}

// Remote is the address of the connection itself.
func Remote(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// From reads the caller's address from header (its last entry, the one
// the proxy in front added) when the connection comes from loopback or a
// trusted proxy and the value is an IP address, and from the connection
// otherwise.
func From(header string, trusted []netip.Prefix) func(*http.Request) string {
	if header == "" {
		return Remote
	}
	return func(r *http.Request) string {
		peer := Remote(r)
		pa, err := netip.ParseAddr(peer)
		if err != nil || !trustedPeer(pa.Unmap(), trusted) {
			return peer
		}
		v := r.Header.Values(header)
		if len(v) == 0 {
			return peer
		}
		parts := strings.Split(v[len(v)-1], ",")
		a, err := netip.ParseAddr(strings.TrimSpace(parts[len(parts)-1]))
		if err != nil {
			return peer
		}
		return a.Unmap().String()
	}
}

func trustedPeer(a netip.Addr, trusted []netip.Prefix) bool {
	if a.IsLoopback() {
		return true
	}
	for _, p := range trusted {
		if p.Contains(a) {
			return true
		}
	}
	return false
}
