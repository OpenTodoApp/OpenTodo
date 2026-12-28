package calsync

import (
	"context"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/caldav"
	"github.com/OpenTodoApp/opentodo/internal/persons"
)

// Reading an address book over CardDAV (OpenSpec change people-address-book):
// once, for the person who asked, with nothing kept and nothing written.

const (
	nsCardDAV = "urn:ietf:params:xml:ns:carddav"
	// MaxContacts is the most contacts read from one account.
	MaxContacts = 5000
	// ContactsTimeout stays under the 60 s a response may take.
	ContactsTimeout = 50 * time.Second
	contactsBatch   = 100
	maxAddressBooks = 20
	// maxContactsText bounds what one read holds in memory, whatever the server sends.
	maxContactsText  = 16 << 20
	maxContactsCards = MaxContacts + 1000 // groups are members too
)

// contactsStart is where the address book of an account is looked for: hosts
// known to keep contacts elsewhere are mapped, before credentials are bound to
// a site (D3).
func contactsStart(base string) string {
	u, err := url.Parse(base)
	if err != nil {
		return base
	}
	host := strings.ToLower(u.Hostname())
	in := func(domains ...string) bool {
		for _, d := range domains {
			if host == d || strings.HasSuffix(host, "."+d) {
				return true
			}
		}
		return false
	}
	switch {
	case in("icloud.com", "me.com", "mac.com"):
		return "https://contacts.icloud.com/"
	case in("fastmail.com", "fastmail.fm"):
		return "https://carddav.fastmail.com/"
	}
	return base
}

// contactsCandidates are the addresses asked for the principal, in order.
func contactsCandidates(start string) []string {
	u, err := url.Parse(start)
	if err != nil {
		return []string{start}
	}
	known := func(host string) string {
		w := *u
		w.Host, w.Path = host, "/.well-known/carddav"
		return w.String()
	}
	out := []string{known(u.Host), start}
	if u.Path != "" && u.Path != "/" {
		out = []string{start, known(u.Host)}
	}
	if rest, ok := strings.CutPrefix(u.Host, "caldav."); ok {
		out = append(out, known("carddav."+rest))
	}
	return out
}

// Contacts reads the address books of the account at start.
func (w *Worker) Contacts(ctx context.Context, start, username, password string) ([]persons.Contact, error) {
	base, err := StartURL(start)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, ContactsTimeout)
	defer cancel()
	base = contactsStart(base)
	return basicDAV(w, base, username, password).contacts(ctx, base)
}

// ConnectionContacts reads the address books of a connected CalDAV account.
func (w *Worker) ConnectionContacts(ctx context.Context, c *Connection) ([]persons.Contact, error) {
	secret, err := w.Secrets.Get(c.ID)
	if err != nil {
		return nil, err
	}
	if secret == "" {
		return nil, &Error{Reason: ReasonSecretMissing}
	}
	return w.Contacts(ctx, c.ServerURL, c.Username, secret)
}

func (d *DAV) contacts(ctx context.Context, start string) ([]persons.Contact, error) {
	books, err := d.addressBooks(ctx, start)
	if err != nil {
		return nil, err
	}
	out := []persons.Contact{}
	batch, size := contactsBatch, 0
	for _, book := range books {
		cards, err := d.cardsOf(ctx, book)
		if err != nil {
			return nil, err
		}
		for len(cards) > 0 {
			n := min(batch, len(cards))
			found, err := d.readCards(ctx, book, cards[:n])
			if reasonOf(err) == ReasonTooLarge {
				// Photos: smaller batches from here on, and a single card that is
				// still too large is left out.
				if n == 1 {
					cards = cards[1:]
				}
				batch = max(1, n/2)
				continue
			}
			if err != nil {
				return nil, err
			}
			for _, c := range found {
				size += c.Size()
			}
			if out = append(out, found...); len(out) > MaxContacts || size > maxContactsText {
				return nil, &Error{Reason: ReasonTooManyContacts}
			}
			cards = cards[n:]
		}
	}
	return out, nil
}

// addressBooks finds the address books of the account, trying each address in
// turn; a refused password ends it.
func (d *DAV) addressBooks(ctx context.Context, start string) ([]string, error) {
	var last error
	for _, c := range contactsCandidates(start) {
		books, err := d.addressBooksAt(ctx, c)
		if len(books) > 0 {
			return books, nil
		}
		if err == nil {
			err = &Error{Reason: ReasonNoAddressBook}
		}
		if r := reasonOf(err); r == ReasonUnauthorized || r == ReasonRateLimited || ctx.Err() != nil {
			return nil, err
		}
		// An address that answers without an address book says more than one that fails.
		if last == nil || reasonOf(last) != ReasonNoAddressBook {
			last = err
		}
	}
	if s := statusOf(last); s == http.StatusNotFound || s == http.StatusMethodNotAllowed {
		return nil, &Error{Reason: ReasonNoAddressBook}
	}
	return nil, last
}

func statusOf(err error) int {
	if e, ok := err.(*Error); ok {
		return e.Status
	}
	return 0
}

func (d *DAV) addressBooksAt(ctx context.Context, at string) ([]string, error) {
	principal, err := d.principalAt(ctx, at)
	if err != nil {
		return nil, err
	}
	ms, err := d.PropFind(ctx, principal, "0", `<addressbook-home-set xmlns="`+nsCardDAV+`"/>`)
	if err != nil {
		return nil, contactsError(err)
	}
	homes := []string{}
	for _, r := range ms.Resources {
		for _, h := range nodeChildren(r.Prop(nsCardDAV, "addressbook-home-set")) {
			if href := strings.TrimSpace(h.Text); h.Is(caldav.NSDAV, "href") && href != "" {
				homes = append(homes, Resolve(r.Href, href))
			}
		}
	}
	if len(homes) == 0 {
		homes = append(homes, principal)
	}
	var out []string
	for _, home := range homes[:min(len(homes), maxAddressBooks)] {
		ms, err := d.PropFind(ctx, home, "1", `<d:resourcetype/>`)
		if err != nil {
			return nil, contactsError(err)
		}
		for _, r := range ms.Resources {
			if rt := r.Prop(caldav.NSDAV, "resourcetype"); rt != nil && rt.Child(nsCardDAV, "addressbook") != nil && len(out) < maxAddressBooks {
				out = append(out, r.Href)
			}
		}
	}
	return out, nil
}

// principalAt is the principal an address names, the address itself when it names none.
func (d *DAV) principalAt(ctx context.Context, at string) (string, error) {
	ms, err := d.PropFind(ctx, at, "0", `<d:current-user-principal/>`)
	if err != nil {
		return "", contactsError(err)
	}
	for _, r := range ms.Resources {
		if p := r.Prop(caldav.NSDAV, "current-user-principal"); p != nil {
			if href := strings.TrimSpace(nodeText(p.Child(caldav.NSDAV, "href"))); href != "" {
				return Resolve(r.Href, href), nil
			}
		}
	}
	if len(ms.Resources) > 0 {
		return ms.Resources[0].Href, nil
	}
	return at, nil
}

// contactsError is davError with the status kept.
func contactsError(err error) error {
	s := asStatus(err)
	if s == 0 {
		return err
	}
	e := statusError(s).(*Error)
	e.Status = s
	return e
}

// cardsOf lists the members of an address book.
func (d *DAV) cardsOf(ctx context.Context, book string) ([]string, error) {
	ms, err := d.PropFind(ctx, book, "1", `<d:getetag/><d:resourcetype/>`)
	if err != nil {
		return nil, contactsError(err)
	}
	var out []string
	for _, r := range ms.Resources {
		rt := r.Prop(caldav.NSDAV, "resourcetype")
		if rt != nil && rt.Child(caldav.NSDAV, "collection") != nil || strings.TrimSuffix(r.Href, "/") == strings.TrimSuffix(book, "/") {
			continue
		}
		if out = append(out, r.Href); len(out) > maxContactsCards {
			return nil, &Error{Reason: ReasonTooManyContacts}
		}
	}
	return out, nil
}

func (d *DAV) readCards(ctx context.Context, book string, cards []string) ([]persons.Contact, error) {
	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="utf-8"?><cr:addressbook-multiget xmlns:d="DAV:" xmlns:cr="` + nsCardDAV + `"><d:prop><d:getetag/><cr:address-data/></d:prop>`)
	for _, c := range cards {
		if u, err := url.Parse(c); err == nil {
			b.WriteString(`<d:href>` + caldav.Esc(u.EscapedPath()) + `</d:href>`)
		}
	}
	b.WriteString(`</cr:addressbook-multiget>`)
	ms, err := d.Report(ctx, book, "1", b.String())
	if err != nil {
		return nil, contactsError(err)
	}
	var out []persons.Contact
	for _, r := range ms.Resources {
		for _, c := range persons.ReadVcards(r.Text(nsCardDAV, "address-data"), 1) {
			if c = c.Storable(); c.Name != "" {
				out = append(out, c)
			}
		}
	}
	return out, nil
}
