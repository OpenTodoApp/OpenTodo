package calsynctest

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"

	"github.com/OpenTodoApp/opentodo/internal/caldav"
)

// Contacts is an in-process CardDAV server with one address book (OpenSpec
// change people-address-book): well-known discovery, a principal, a home,
// PROPFIND and addressbook-multiget. Any other method is counted and refused.
type Contacts struct {
	*httptest.Server
	User, Password string
	// Cards are the vCards of the address book; NoBook hides it.
	Cards  []string
	NoBook bool

	mu       sync.Mutex
	requests []string
}

// NewContacts starts a server with the given vCards.
func NewContacts(cards ...string) *Contacts {
	c := &Contacts{User: "me", Password: "app-pass", Cards: cards}
	c.Server = httptest.NewServer(http.HandlerFunc(c.serve))
	return c
}

// Methods are the methods asked for so far, in order.
func (c *Contacts) Methods() []string {
	c.mu.Lock()
	defer c.mu.Unlock()
	return slices.Clone(c.requests)
}

func (c *Contacts) serve(w http.ResponseWriter, r *http.Request) {
	c.mu.Lock()
	c.requests = append(c.requests, r.Method)
	c.mu.Unlock()
	if r.URL.Path == "/.well-known/carddav" {
		http.Redirect(w, r, "/dav/", http.StatusMovedPermanently)
		return
	}
	if u, p, ok := r.BasicAuth(); !ok || u != c.User || p != c.Password {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	answer := func(inner string) {
		w.Header().Set("Content-Type", "application/xml; charset=utf-8")
		w.WriteHeader(http.StatusMultiStatus)
		fmt.Fprintf(w, `<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="DAV:" xmlns:cr="urn:ietf:params:xml:ns:carddav">%s</d:multistatus>`, inner)
	}
	member := func(i int) string { return fmt.Sprintf("/dav/me/book/%d.vcf", i) }
	switch {
	case r.Method == "PROPFIND" && r.URL.Path == "/dav/":
		answer(response("/dav/", `<d:current-user-principal><d:href>/dav/principal/</d:href></d:current-user-principal>`))
	case r.Method == "PROPFIND" && r.URL.Path == "/dav/principal/":
		answer(response("/dav/principal/", `<cr:addressbook-home-set><d:href>/dav/me/</d:href></cr:addressbook-home-set>`))
	case r.Method == "PROPFIND" && r.URL.Path == "/dav/me/":
		out := response("/dav/me/", `<d:resourcetype><d:collection/></d:resourcetype>`)
		if !c.NoBook {
			out += response("/dav/me/book/", `<d:resourcetype><d:collection/><cr:addressbook/></d:resourcetype>`)
		}
		answer(out)
	case r.Method == "PROPFIND" && r.URL.Path == "/dav/me/book/":
		var out strings.Builder
		out.WriteString(response("/dav/me/book/", `<d:resourcetype><d:collection/><cr:addressbook/></d:resourcetype>`))
		for i := range c.Cards {
			out.WriteString(response(member(i), `<d:getetag>"1"</d:getetag><d:resourcetype/>`))
		}
		answer(out.String())
	case r.Method == "REPORT" && r.URL.Path == "/dav/me/book/":
		body, _ := io.ReadAll(r.Body)
		var out strings.Builder
		for i, card := range c.Cards {
			if strings.Contains(string(body), "<d:href>"+member(i)+"</d:href>") {
				out.WriteString(response(member(i), `<cr:address-data>`+caldav.Esc(card)+`</cr:address-data>`))
			}
		}
		answer(out.String())
	default:
		http.Error(w, "no", http.StatusMethodNotAllowed)
	}
}
