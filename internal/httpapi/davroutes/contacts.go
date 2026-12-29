package davroutes

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/caldav"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// People as an address book (OpenSpec change people-on-phone): CardDAV (RFC
// 6352) under the same address as CalDAV, for app passwords made for contacts.
// Such a password reaches this address book and nothing else, and no other
// password reaches it.

const (
	nsCardDAV = "urn:ietf:params:xml:ns:carddav"
	// contactsCompliance is the DAV header a contacts app reads.
	contactsCompliance = "1, 3, addressbook"
	contactsMethods    = "OPTIONS, GET, HEAD, PUT, DELETE, PROPFIND, PROPPATCH, REPORT"
	// maxContactBytes bounds a card: a phone sends the picture with it, which is not kept.
	maxContactBytes = 8 << 20

	kindBooks   = "books"
	kindBook    = "book"
	kindContact = "contact"
)

var (
	pBookHome     = pn(nsCardDAV, "addressbook-home-set")
	pBookDesc     = pn(nsCardDAV, "supported-address-data")
	pBookMaxSize  = pn(nsCardDAV, "max-resource-size")
	pAddressData  = pn(nsCardDAV, "address-data")
	contactReport = `<d:supported-report><d:report><card:addressbook-query xmlns:card="` + nsCardDAV + `"/></d:report></d:supported-report>` +
		`<d:supported-report><d:report><card:addressbook-multiget xmlns:card="` + nsCardDAV + `"/></d:report></d:supported-report>` +
		`<d:supported-report><d:report><d:sync-collection/></d:report></d:supported-report>`
)

func booksHref(uid string) string { return "/dav/addressbooks/" + uid + "/" }
func bookHref(uid string) string  { return booksHref(uid) + "people/" }

// parseContactsPath resolves a request path for a contacts password of user
// uid; ok is false for the calendars and for anything of somebody else.
func parseContactsPath(p, uid string) (davPath, bool) {
	rest, ok := strings.CutPrefix(p, "/dav")
	if !ok {
		return davPath{}, false
	}
	seg := strings.Split(strings.Trim(rest, "/"), "/")
	switch {
	case len(seg) == 1 && seg[0] == "":
		return davPath{kind: kindRoot}, true
	case len(seg) < 2 || seg[1] != uid:
	case seg[0] == "principals" && len(seg) == 2:
		return davPath{kind: kindPrincipal}, true
	case seg[0] == "addressbooks" && len(seg) == 2:
		return davPath{kind: kindBooks}, true
	case seg[0] == "addressbooks" && seg[2] == "people" && len(seg) == 3:
		return davPath{kind: kindBook}, true
	case seg[0] == "addressbooks" && seg[2] == "people" && len(seg) == 4 && seg[3] != "":
		return davPath{kind: kindContact, name: seg[3]}, true
	}
	return davPath{}, false
}

// contact is a person as the address book serves them.
type contact struct {
	person     opsync.Entity
	card       persons.Card
	file, etag string
	body       []byte
}

func (c *contact) id() string { return idOf(c.person["id"]) }

// contactsRequest is a request of a contacts password.
type contactsRequest struct {
	*davRequest
	cursor int64
	people []*contact
	// away are the people the address book does not serve: archived ones.
	away []*contact
}

func (s *Server) handleContacts(w http.ResponseWriter, r *http.Request, u *auth.User, ap *auth.AppPassword) {
	w.Header().Set("DAV", contactsCompliance)
	p, ok := parseContactsPath(r.URL.Path, u.ID)
	if !ok {
		http.NotFound(w, r)
		return
	}
	d := &contactsRequest{davRequest: &davRequest{s: s, w: w, r: r, user: u, device: "caldav:" + ap.ID, appPassword: ap.ID, path: p}}
	if r.Method == http.MethodOptions {
		w.Header().Set("Allow", contactsMethods)
		w.WriteHeader(http.StatusOK)
		return
	}
	if p.kind == kindBook || p.kind == kindContact {
		if err := d.load(); err != nil {
			d.fail(err)
			return
		}
	}
	switch r.Method {
	case "PROPFIND":
		d.propfind()
	case "REPORT":
		d.report()
	case http.MethodGet, http.MethodHead:
		d.get()
	case http.MethodPut:
		d.put()
	case http.MethodDelete:
		d.delete()
	case "PROPPATCH":
		body, err := caldav.ParseXML(r.Body)
		if err != nil || body == nil || !body.Is(caldav.NSDAV, "propertyupdate") {
			http.Error(w, "expected a DAV:propertyupdate body", http.StatusBadRequest)
			return
		}
		d.proppatchRefuse(body, r.URL.Path)
	default:
		d.notAllowed()
	}
}

func (d *contactsRequest) notAllowed() {
	d.w.Header().Set("Allow", contactsMethods)
	http.Error(d.w, "method not allowed", http.StatusMethodNotAllowed)
}

// cardPrecondition answers a CardDAV precondition (RFC 6352 6.3.2.1).
func (d *contactsRequest) cardPrecondition(code int, element string) {
	d.w.Header().Set("Content-Type", "application/xml; charset=utf-8")
	d.w.WriteHeader(code)
	_, _ = io.WriteString(d.w, `<?xml version="1.0" encoding="utf-8"?>`+"\n"+
		`<d:error xmlns:d="DAV:" xmlns:card="`+nsCardDAV+`"><card:`+element+`/></d:error>`)
}

// load reads the user's people. The cursor is read first: anything written
// meanwhile moves the next token past it.
func (d *contactsRequest) load() (err error) {
	if d.cursor, err = d.s.sync.Cursor(d.ctx(), d.user.ID); err != nil {
		return err
	}
	rows, err := d.s.sync.List(d.ctx(), d.user.ID, "person", false)
	if err != nil {
		return err
	}
	d.people, d.away = nil, nil
	for _, p := range rows {
		switch {
		case !persons.Readable(p):
		case p.Bool("archived"):
			d.away = append(d.away, contactOf(p))
		default:
			d.people = append(d.people, contactOf(p))
		}
	}
	return nil
}

func contactOf(p opsync.Entity) *contact {
	c := &contact{person: p, card: persons.CardOf(p)}
	c.file = c.card.File(c.id())
	c.body = []byte(c.card.Vcard(p))
	sum := sha256.Sum256(c.body)
	c.etag = `"` + hex.EncodeToString(sum[:16]) + `"`
	return c
}

func named(list []*contact, file string) *contact {
	if i := slices.IndexFunc(list, func(c *contact) bool { return c.file == file }); i >= 0 {
		return list[i]
	}
	return nil
}

func (d *contactsRequest) href(file string) string {
	return bookHref(d.user.ID) + url.PathEscape(file)
}

// ---- properties ----

func (d *contactsRequest) bookProps() map[caldav.PropName]propFunc {
	uid, tok := d.user.ID, syncToken(d.cursor)
	m := map[caldav.PropName]propFunc{
		pResourceType: func() string { return `<d:collection/><card:addressbook xmlns:card="` + nsCardDAV + `"/>` },
		pDisplayName:  func() string { return "OpenTodo" },
		pOwner:        func() string { return caldav.Href(principalHref(uid)) },
		pPrivileges: func() string {
			return privileges("read", "read-current-user-privilege-set", "write-content", "bind", "unbind")
		},
		pReports: func() string { return contactReport },
		pBookDesc: func() string {
			return `<card:address-data-type xmlns:card="` + nsCardDAV + `" content-type="text/vcard" version="3.0"/>`
		},
		pBookMaxSize: func() string { return strconv.Itoa(maxContactBytes) },
		pCTag:        func() string { return caldav.Esc(tok) },
		pSyncToken:   func() string { return caldav.Esc(tok) },
	}
	d.commonProps(m)
	return m
}

func (c *contact) props() map[caldav.PropName]propFunc {
	return map[caldav.PropName]propFunc{
		pResourceType:  func() string { return "" },
		pETag:          func() string { return caldav.Esc(c.etag) },
		pContentType:   func() string { return "text/vcard; charset=utf-8" },
		pContentLength: func() string { return strconv.Itoa(len(c.body)) },
		pAddressData:   func() string { return caldav.Esc(string(c.body)) },
	}
}

func (d *contactsRequest) respond(m *caldav.Multistatus, c *contact, names []caldav.PropName, all bool) {
	respond(m, d.href(c.file), c.props(), names, all)
}

func (d *contactsRequest) propfind() {
	body, err := caldav.ParseXML(d.r.Body)
	if err != nil || body != nil && !body.Is(caldav.NSDAV, "propfind") {
		http.Error(d.w, "expected a DAV:propfind body", http.StatusBadRequest)
		return
	}
	names, all := caldav.RequestedProps(body)
	members := d.r.Header.Get("Depth") != "0"
	uid := d.user.ID
	m := caldav.NewMultistatus()
	switch d.path.kind {
	case kindRoot:
		respond(m, "/dav/", d.rootProps(), names, all)
	case kindPrincipal:
		props := d.principalProps()
		delete(props, pHomeSet)
		delete(props, pAddressSet)
		props[pBookHome] = func() string { return caldav.Href(booksHref(uid)) }
		respond(m, principalHref(uid), props, names, all)
	case kindBooks:
		props := map[caldav.PropName]propFunc{
			pResourceType: func() string { return "<d:collection/>" },
			pDisplayName:  func() string { return "Contacts" },
			pOwner:        func() string { return caldav.Href(principalHref(uid)) },
			pPrivileges:   func() string { return privilegesReadOnly },
		}
		d.commonProps(props)
		respond(m, booksHref(uid), props, names, all)
		if members {
			if d.cursor, err = d.s.sync.Cursor(d.ctx(), uid); err != nil {
				d.fail(err)
				return
			}
			respond(m, bookHref(uid), d.bookProps(), names, all)
		}
	case kindBook:
		respond(m, bookHref(uid), d.bookProps(), names, all)
		if members {
			for _, c := range d.people {
				d.respond(m, c, names, all)
			}
		}
	case kindContact:
		c := named(d.people, d.path.name)
		if c == nil {
			http.NotFound(d.w, d.r)
			return
		}
		d.respond(m, c, names, all)
	}
	d.multistatus(m)
}

// ---- REPORT ----

func (d *contactsRequest) report() {
	body, err := caldav.ParseXML(d.r.Body)
	if err != nil || body == nil {
		http.Error(d.w, "malformed REPORT body", http.StatusBadRequest)
		return
	}
	names, all := caldav.RequestedProps(body)
	m := caldav.NewMultistatus()
	switch {
	case d.path.kind != kindBook:
		d.precondition(http.StatusForbidden, "d", "supported-report")
		return
	case body.Is(nsCardDAV, "addressbook-multiget"):
		byFile := map[string]*contact{}
		for _, c := range d.people {
			byFile[c.file] = c
		}
		answered := map[*contact]bool{} // each card once, as in the calendars' multiget
		for _, h := range body.Children {
			if !h.Is(caldav.NSDAV, "href") {
				continue
			}
			href := strings.TrimSpace(h.Text)
			c := byFile[d.fileOf(href)]
			switch {
			case c == nil:
				m.Status(href, http.StatusNotFound)
			case !answered[c]:
				answered[c] = true
				d.respond(m, c, names, all)
			}
		}
	case body.Is(nsCardDAV, "addressbook-query"):
		filter := body.Child(nsCardDAV, "filter")
		for _, c := range d.people {
			if persons.CardMatches(string(c.body), filter) {
				d.respond(m, c, names, all)
			}
		}
	case body.Is(caldav.NSDAV, "sync-collection"):
		if !d.changes(m, body, names, all) {
			return
		}
	default:
		d.precondition(http.StatusForbidden, "d", "supported-report")
		return
	}
	d.multistatus(m)
}

// fileOf is the name an href has in the address book, "" for one elsewhere.
func (d *contactsRequest) fileOf(href string) string {
	u, err := url.Parse(href)
	if err != nil {
		return ""
	}
	name, ok := strings.CutPrefix(u.Path, bookHref(d.user.ID))
	if !ok || strings.Contains(name, "/") {
		return ""
	}
	return name
}

// cardFields are the fields of a person that change their card or whether it is served.
var cardFields = []string{"name", "nickname", "ways", "dates", "card", "archived", "died_on", "deleted_at"}

// changes answers sync-collection (RFC 6578): everybody without a token, else
// who changed since it and who is no longer there. false means it has answered.
func (d *contactsRequest) changes(m *caldav.Multistatus, body *caldav.Node, names []caldav.PropName, all bool) bool {
	tok := ""
	if n := body.Child(caldav.NSDAV, "sync-token"); n != nil {
		tok = strings.TrimSpace(n.Text)
	}
	m.SyncToken(syncToken(d.cursor))
	if tok == "" {
		for _, c := range d.people {
			d.respond(m, c, names, all)
		}
		return true
	}
	since, ok := parseSyncToken(tok)
	var delta opsync.Delta
	if ok = ok && since <= d.cursor; ok {
		var err error
		if delta, err = d.s.sync.ChangedSince(d.ctx(), d.user.ID, since); err != nil {
			d.fail(err)
			return false
		}
		// The name of somebody purged is gone with them: the app starts over.
		ok = len(delta.Purged["person"]) == 0
	}
	if !ok {
		d.precondition(http.StatusForbidden, "d", "valid-sync-token")
		return false
	}
	changed := func(id string) bool {
		f := delta.Fields["person"][id]
		return slices.ContainsFunc(cardFields, func(name string) bool { return f[name] })
	}
	here := map[string]bool{}
	for _, c := range d.people {
		if here[c.id()] = true; changed(c.id()) {
			d.respond(m, c, names, all)
		}
	}
	rows, err := d.s.sync.List(d.ctx(), d.user.ID, "person", true)
	if err != nil {
		d.fail(err)
		return false
	}
	for _, p := range rows {
		if id := idOf(p["id"]); !here[id] && changed(id) {
			m.Status(d.href(persons.CardOf(p).File(id)), http.StatusNotFound)
		}
	}
	return true
}

// ---- GET, PUT, DELETE ----

func (d *contactsRequest) get() {
	if d.path.kind != kindContact {
		d.notAllowed()
		return
	}
	c := named(d.people, d.path.name)
	if c == nil {
		http.NotFound(d.w, d.r)
		return
	}
	h := d.w.Header()
	h.Set("Content-Type", "text/vcard; charset=utf-8")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Disposition", "attachment")
	h.Set("ETag", c.etag)
	h.Set("Content-Length", strconv.Itoa(len(c.body)))
	h.Set("Cache-Control", "no-store")
	if etagListHas(d.r.Header.Get("If-None-Match"), c.etag) {
		h.Del("Content-Length")
		d.w.WriteHeader(http.StatusNotModified)
		return
	}
	d.w.WriteHeader(http.StatusOK)
	if d.r.Method == http.MethodGet {
		_, _ = d.w.Write(c.body)
	}
}

func (d *contactsRequest) put() {
	if d.path.kind != kindContact {
		d.notAllowed()
		return
	}
	if ct := d.r.Header.Get("Content-Type"); ct != "" {
		if mt, _, err := mime.ParseMediaType(ct); err != nil || mt != "text/vcard" && mt != "text/x-vcard" && mt != "text/directory" {
			d.cardPrecondition(http.StatusUnsupportedMediaType, "supported-address-data")
			return
		}
	}
	text, err := io.ReadAll(io.LimitReader(d.r.Body, maxContactBytes+1))
	if err != nil {
		http.Error(d.w, "could not read body", http.StatusBadRequest)
		return
	}
	if len(text) > maxContactBytes || len(d.path.name) > persons.MaxCardName {
		d.cardPrecondition(http.StatusForbidden, "max-resource-size")
		return
	}
	in, card, ok := persons.ReadCard(string(text))
	if !ok {
		d.cardPrecondition(http.StatusForbidden, "valid-address-data")
		return
	}
	card.Name = d.path.name
	served, etag := named(d.people, card.Name), ""
	if served != nil {
		etag = served.etag
	}
	if !d.checkPreconditions(etag) {
		return
	}
	cur := served
	if cur == nil {
		// Somebody deleted on the phone, or archived here, is back.
		cur = named(d.away, card.Name)
	}
	for _, c := range d.people {
		if c != cur && card.UID != "" && c.card.UID == card.UID {
			d.cardPrecondition(http.StatusForbidden, "no-uid-conflict")
			return
		}
	}
	id, person := ids.New(), opsync.Entity(nil)
	if cur != nil {
		id, person = cur.id(), cur.person
	}
	patch, err := persons.WriteCard(person, in, card)
	if err != nil {
		d.cardPrecondition(http.StatusForbidden, "max-resource-size")
		return
	}
	switch {
	case cur == nil:
		now := mustJSON(d.s.now().UnixMilli())
		patch["position"], patch["created_at"], patch["deleted_at"] = now, now, json.RawMessage("null")
	case served == nil:
		patch["archived"] = mustJSON(false)
	}
	if !d.write(id, patch) {
		return
	}
	// No ETag: what is served is not byte for byte what was sent (RFC 6352
	// 6.3.2.3), so the app reads it again.
	if served == nil {
		d.w.WriteHeader(http.StatusCreated)
		return
	}
	d.w.WriteHeader(http.StatusNoContent)
}

// delete archives: what the user keeps about somebody is not lost with a tap in
// a contacts app (people-on-phone D4).
func (d *contactsRequest) delete() {
	if d.path.kind != kindContact {
		d.precondition(http.StatusForbidden, "d", "need-privileges")
		return
	}
	c := named(d.people, d.path.name)
	if c == nil {
		http.NotFound(d.w, d.r)
		return
	}
	if d.checkPreconditions(c.etag) && d.write(c.id(), map[string]json.RawMessage{"archived": mustJSON(true)}) {
		d.w.WriteHeader(http.StatusNoContent)
	}
}

// write applies a person's patch; false means it was refused and answered.
func (d *contactsRequest) write(id string, patch map[string]json.RawMessage) bool {
	if len(patch) == 0 {
		return true
	}
	ts, ops := d.s.opTS(), make([]opsync.Op, 0, len(patch))
	for field, value := range patch {
		ops = append(ops, d.op("person", id, field, value, ts))
	}
	if _, err := d.apply(ops); err != nil {
		d.applyError(err)
		return false
	}
	return true
}
