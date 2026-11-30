package httpapi

import (
	"net"
	"net/http"
	"net/netip"
	"slices"
	"strings"
	"sync/atomic"

	"github.com/OpenTodoApp/opentodo/internal/config"
)

// proxyTrust is the operator's OPENTODO_TRUSTED_PROXIES, installed by New. With
// the variable unset (no prefixes) the default applies: loopback, private and
// link-local networks (OpenSpec change trusted-client-identity).
type proxyTrust struct {
	prefixes   []netip.Prefix
	cloudflare []netip.Prefix // Cloudflare's edges, when trusted
}

var trustedProxies atomic.Pointer[proxyTrust]

// privatePrefixes is config.PrivateRanges parsed once.
var privatePrefixes = func() []netip.Prefix {
	out := make([]netip.Prefix, len(config.PrivateRanges))
	for i, r := range config.PrivateRanges {
		out[i] = netip.MustParsePrefix(r)
	}
	return out
}()

func setTrustedProxies(p []netip.Prefix, cloudflare bool) {
	t := &proxyTrust{prefixes: p}
	if cloudflare {
		for _, r := range config.CloudflareRanges {
			t.cloudflare = append(t.cloudflare, netip.MustParsePrefix(r))
		}
	}
	trustedProxies.Store(t)
}

// ConfigureClientIdentity installs the operator's trusted proxies before any
// server is built: a host counts requests per client before a tenant opens.
func ConfigureClientIdentity(cfg config.Config) {
	setTrustedProxies(cfg.TrustedProxies, cfg.TrustCloudflare)
}

// ClientKey is the rate-limit key of the request's client, the same address
// every limiter of a server uses (IPv6 grouped by /64).
func ClientKey(r *http.Request) string { return addrKey(clientIP(r)) }

// trusted returns the prefixes whose X-Forwarded-* headers are believed: the
// configured list, or the default when none is configured.
func trusted() *proxyTrust {
	t := trustedProxies.Load()
	if t == nil || len(t.prefixes) == 0 {
		return &proxyTrust{prefixes: privatePrefixes}
	}
	return t
}

func within(hop string, prefixes []netip.Prefix) bool {
	a, err := netip.ParseAddr(hop)
	if err != nil {
		return false
	}
	a = a.Unmap()
	for _, p := range prefixes {
		if p.Contains(a) {
			return true
		}
	}
	return false
}

// peerAddr is the address of the connection itself.
func peerAddr(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// clientIP is the address every rate limiter, the demo sandbox limit, the
// setup-code check and the audit log use.
//
// X-Forwarded-For is believed only when the connection comes from a trusted
// proxy (OPENTODO_TRUSTED_PROXIES, by default loopback and private networks);
// any other peer is the client whatever it sends. From a trusted peer the
// client is the nearest untrusted hop, reading the chain from the right: each
// proxy appends the address it saw, while earlier entries come from the client
// and can be forged. With "cloudflare", a hop that is a Cloudflare edge and a
// request carrying CF-Connecting-IP is attributed to that address, which covers
// reverse proxies that drop the incoming X-Forwarded-For. When every hop is
// trusted the client is the one the nearest proxy appended.
func clientIP(r *http.Request) string {
	peer := peerAddr(r)
	t := trusted()
	if !within(peer, t.prefixes) {
		return peer
	}
	var hops []string
	for _, v := range r.Header.Values("X-Forwarded-For") {
		for part := range strings.SplitSeq(v, ",") {
			if hop := strings.TrimSpace(part); hop != "" {
				hops = append(hops, hop)
			}
		}
	}
	hops = append(hops, peer)
	for _, hop := range slices.Backward(hops) {
		if !within(hop, t.prefixes) {
			return hop
		}
		if within(hop, t.cloudflare) {
			if cf, err := netip.ParseAddr(strings.TrimSpace(r.Header.Get("CF-Connecting-IP"))); err == nil {
				return cf.Unmap().String()
			}
		}
	}
	// Every hop is trusted: the address the nearest proxy appended, never the
	// leftmost entry, which the client wrote itself (setup-and-forwarding D2).
	if len(hops) >= 2 {
		return hops[len(hops)-2]
	}
	return peer
}

// fromTrustedProxy reports whether the connection itself comes from a trusted
// proxy (see clientIP), the only peers whose X-Forwarded-Host and
// X-Forwarded-Proto are believed.
func fromTrustedProxy(r *http.Request) bool {
	return within(peerAddr(r), trusted().prefixes)
}

// warnUnforwarded logs once per process when a request comes from a trusted
// proxy address other than loopback without X-Forwarded-For
// (setup-and-forwarding D3). Behind a NAT, a port forwarder or a proxy that
// does not append the client, every client then shares that address in rate
// limits and the audit log.
func (s *Server) warnUnforwarded(r *http.Request) {
	if s.unforwardedWarned.Load() || r.Header.Get("X-Forwarded-For") != "" || !fromTrustedProxy(r) {
		return
	}
	peer := peerAddr(r)
	if a, err := netip.ParseAddr(peer); err != nil || a.Unmap().IsLoopback() {
		return
	}
	if s.unforwardedWarned.CompareAndSwap(false, true) {
		s.log.Warn("a request came from a trusted proxy address without X-Forwarded-For: if a reverse proxy, NAT or port forwarder sits in front of OpenTodo, every client looks like this address in rate limits and the audit log; make the proxy append X-Forwarded-For, or set OPENTODO_TRUSTED_PROXIES to your proxy only",
			"peer", peer)
	}
}

// forwardingHeaders are the headers by which a proxy names another client.
var forwardingHeaders = []string{"X-Forwarded-For", "Forwarded", "X-Real-Ip", "CF-Connecting-IP", "True-Client-Ip"}

// isLocalSetup reports whether a first registration comes from this machine
// itself: a loopback connection carrying no forwarding header. Only then is no
// setup code needed (setup-and-forwarding D1). A private peer is not enough:
// behind a NAT, a port forwarder or a rootless container every client,
// including one on the internet, can arrive from a private address.
func isLocalSetup(r *http.Request) bool {
	a, err := netip.ParseAddr(peerAddr(r))
	if err != nil || !a.Unmap().IsLoopback() {
		return false
	}
	for _, h := range forwardingHeaders {
		if r.Header.Get(h) != "" {
			return false
		}
	}
	return true
}

// demoAddrKey is the key of the demo's sandbox-creation limit: IPv6 addresses
// grouped by their /48, the usual size of one site's allocation, so one site
// cannot hold the live cap with addresses from its own range.
func demoAddrKey(ip string) string {
	a, err := netip.ParseAddr(ip)
	if err != nil {
		return ip
	}
	a = a.Unmap()
	if a.Is4() {
		return a.String()
	}
	p, err := a.WithZone("").Prefix(48)
	if err != nil {
		return ip
	}
	return p.String()
}

// addrKey is the rate-limit key for a client address: IPv6 addresses are
// grouped by their /64 (one subscriber usually holds a whole /64), IPv4 and
// IPv4-mapped addresses stay as they are, anything else is returned unchanged.
func addrKey(ip string) string {
	a, err := netip.ParseAddr(ip)
	if err != nil {
		return ip
	}
	a = a.Unmap()
	if a.Is4() {
		return a.String()
	}
	p, err := a.WithZone("").Prefix(64)
	if err != nil {
		return ip
	}
	return p.String()
}

// requestIsHTTPS reports whether the client reached us over https: TLS on
// this connection, or a trusted proxy saying so in X-Forwarded-Proto.
func requestIsHTTPS(r *http.Request) bool {
	return r.TLS != nil || fromTrustedProxy(r) && strings.EqualFold(firstHeaderValue(r, "X-Forwarded-Proto"), "https")
}
