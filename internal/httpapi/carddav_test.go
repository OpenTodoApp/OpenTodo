package httpapi

import (
	"net/http"
	"regexp"
	"slices"
	"strings"
	"testing"
)

const (
	cardNS       = `xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav"`
	propfindTags = `<d:propfind xmlns:d="DAV:"><d:prop><d:getetag/></d:prop></d:propfind>`
	phoneCard    = "BEGIN:VCARD\r\nVERSION:3.0\r\nN:Ferri;Marta;;;\r\nFN:Marta Ferri\r\nORG:Atelier Ferri;\r\nTEL;type=CELL;type=VOICE;type=pref:+39 333 1234567\r\nBDAY:1986-01-05\r\nX-PHONETIC-LAST-NAME:Ferri\r\nUID:PHONE-1\r\nEND:VCARD\r\n"
)

// contactsSetup is davSetup with an app password for contacts.
func contactsSetup(t *testing.T) (*env, *davClient, *davClient) {
	t.Helper()
	e, calendars := davSetup(t)
	resp, out := e.do("POST", "/api/v1/app-passwords", map[string]any{"name": "Pixel", "contacts": true})
	e.mustStatus(resp, 201, out)
	if out["appPassword"].(map[string]any)["contacts"] != true {
		t.Fatalf("app password %v", out)
	}
	return e, calendars, &davClient{e: e, email: calendars.email, secret: out["secret"].(string), uid: calendars.uid}
}

func (c *davClient) book() string { return "/dav/addressbooks/" + c.uid + "/people/" }

func (c *davClient) sync(token string) (body, next string) {
	c.e.t.Helper()
	_, body = c.must("REPORT", c.book(), `<d:sync-collection `+cardNS+`><d:sync-token>`+token+`</d:sync-token><d:sync-level>1</d:sync-level><d:prop><d:getetag/><card:address-data/></d:prop></d:sync-collection>`, 207)
	m := regexp.MustCompile(`<d:sync-token>([^<]+)</d:sync-token>`).FindStringSubmatch(body)
	if m == nil {
		c.e.t.Fatalf("no token in %s", body)
	}
	return body, m[1]
}

func (e *env) people() []map[string]any {
	e.t.Helper()
	resp, out := e.do("GET", "/api/v1/people", nil)
	e.mustStatus(resp, 200, out)
	var list []map[string]any
	for _, p := range out["people"].([]any) {
		list = append(list, p.(map[string]any))
	}
	return list
}

func TestContactsDiscovery(t *testing.T) {
	_, calendars, phone := contactsSetup(t)
	resp, _ := phone.req("PROPFIND", "/.well-known/carddav", "")
	if resp.StatusCode != http.StatusMovedPermanently || !strings.HasSuffix(resp.Header.Get("Location"), "/dav/") {
		t.Fatalf("well-known: %d %s", resp.StatusCode, resp.Header.Get("Location"))
	}
	ask := `<d:propfind ` + cardNS + ` xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:current-user-principal/><card:addressbook-home-set/><c:calendar-home-set/><d:resourcetype/></d:prop></d:propfind>`
	principal := "/dav/principals/" + phone.uid + "/"
	if _, body := phone.must("PROPFIND", "/dav/", ask, 207, "Depth", "0"); !strings.Contains(body, principal) {
		t.Fatalf("root: %s", body)
	}
	if _, body := phone.must("PROPFIND", principal, ask, 207, "Depth", "0"); !strings.Contains(body, "/dav/addressbooks/"+phone.uid+"/") || strings.Contains(body, "/dav/calendars/") {
		t.Fatalf("principal: %s", body)
	}
	if _, body := phone.must("PROPFIND", "/dav/addressbooks/"+phone.uid+"/", ask, 207, "Depth", "1"); !strings.Contains(body, phone.book()) || !strings.Contains(body, "addressbook xmlns") {
		t.Fatalf("home: %s", body)
	}
	if _, body := calendars.must("PROPFIND", principal, ask, 207, "Depth", "0"); strings.Contains(body, "/dav/addressbooks/") {
		t.Fatalf("a calendar password is shown the address book: %s", body)
	}
}

// Each password reaches its own half, whatever address it asks.
func TestContactsPasswordReachesOnlyPeople(t *testing.T) {
	e, calendars, phone := contactsSetup(t)
	resp, out := e.do("POST", "/api/v1/people", map[string]any{"name": "Marta Ferri"})
	e.mustStatus(resp, 201, out)
	person := phone.book() + out["id"].(string) + ".vcf"
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Secret task"})
	e.mustStatus(resp, 201, out)
	phone.must("GET", person, "", 200)
	calendars.must("GET", person, "", 404)
	calendars.must("PUT", phone.book()+"x.vcf", phoneCard, 404, "Content-Type", "text/vcard")
	for _, path := range []string{phone.cal("inbox"), phone.cal("inbox") + out["id"].(string) + ".ics", "/dav/calendars/" + phone.uid + "/", "/dav/addressbooks/somebody/people/", "/dav/principals/somebody/", "/dav/push/x"} {
		for _, method := range []string{"GET", "PROPFIND", "PUT", "DELETE", "MKCOL"} {
			if resp, body := phone.req(method, path, ""); resp.StatusCode != 404 {
				t.Errorf("%s %s: %d %s", method, path, resp.StatusCode, body)
			}
		}
	}
	// It is no key to the API either.
	req, _ := http.NewRequest("GET", e.srv.URL+"/api/v1/people", nil)
	req.Header.Set("Authorization", "Bearer "+phone.secret)
	r, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	r.Body.Close()
	if r.StatusCode != 401 {
		t.Errorf("the API took a contacts password: %d", r.StatusCode)
	}
	if anon, _ := (&davClient{e: e, email: phone.email, secret: "otap_wrong", uid: phone.uid}).req("GET", person, ""); anon.StatusCode != 401 {
		t.Errorf("a wrong password: %d", anon.StatusCode)
	}
}

func TestContactsBothWays(t *testing.T) {
	e, _, phone := contactsSetup(t)
	_, token := phone.sync("")
	// Made on the phone.
	file := phone.book() + "PHONE-1.vcf"
	resp, _ := phone.must("PUT", file, phoneCard, 201, "Content-Type", "text/vcard; charset=utf-8", "If-None-Match", "*")
	if resp.Header.Get("ETag") != "" {
		t.Error("an ETag for a card that is not served as sent")
	}
	phone.must("PUT", file, phoneCard, 412, "If-None-Match", "*")
	list := e.people()
	if len(list) != 1 || list[0]["name"] != "Marta Ferri" || list[0]["about"] != "Atelier Ferri" {
		t.Fatalf("people %v", list)
	}
	id := list[0]["id"].(string)
	body, next := phone.sync(token)
	if !strings.Contains(body, "PHONE-1.vcf") || !strings.Contains(body, "X-PHONETIC-LAST-NAME:Ferri") {
		t.Fatalf("sync %s", body)
	}
	// Changed here, seen there.
	resp, out := e.do("PATCH", "/api/v1/people/"+id, map[string]any{"name": "Marta Ferri Rossi", "gifts": "A surprise", "remember": "Shy"})
	e.mustStatus(resp, 200, out)
	body, token = phone.sync(next)
	if !strings.Contains(body, "FN:Marta Ferri Rossi") || strings.Contains(body, "surprise") || strings.Contains(body, "Shy") {
		t.Fatalf("sync %s", body)
	}
	// What a card does not show is no change of it.
	resp, out = e.do("PATCH", "/api/v1/people/"+id, map[string]any{"pinned": true})
	e.mustStatus(resp, 200, out)
	if body, _ = phone.sync(token); strings.Contains(body, "<d:response>") {
		t.Fatalf("sync %s", body)
	}
	// A stale write is refused, a fresh one kept.
	got, card := phone.must("GET", file, "", 200)
	edited := strings.Replace(card, "+39 333 1234567", "+39 333 7654321", 1)
	phone.must("PUT", file, edited, 412, "If-Match", `"old"`)
	phone.must("PUT", file, edited, 204, "If-Match", got.Header.Get("ETag"))
	if p := e.people()[0]; p["ways"].([]any)[0].(map[string]any)["value"] != "+39 333 7654321" || p["gifts"] != "A surprise" || p["remember"] != "Shy" {
		t.Fatalf("person %v", p)
	}
	// Deleted on the phone: archived here, gone there; back when unarchived.
	_, token = phone.sync(token)
	phone.must("DELETE", file, "", 204)
	if p := e.people()[0]; p["archived"] != true || p["gifts"] != "A surprise" {
		t.Fatalf("person %v", p)
	}
	phone.must("GET", file, "", 404)
	if body, next = phone.sync(token); !strings.Contains(body, "PHONE-1.vcf</d:href><d:status>HTTP/1.1 404") {
		t.Fatalf("sync %s", body)
	}
	// Undone on the phone: the same person, not a second one.
	phone.must("PUT", file, edited, 201)
	if l := e.people(); len(l) != 1 || l[0]["archived"] != false {
		t.Fatalf("people %v", l)
	}
	resp, out = e.do("DELETE", "/api/v1/people/"+id, nil)
	if resp.StatusCode/100 != 2 {
		t.Fatalf("delete %d %v", resp.StatusCode, out)
	}
	if body, _ = phone.sync(next); !strings.Contains(body, "PHONE-1.vcf</d:href><d:status>HTTP/1.1 404") {
		t.Fatalf("sync %s", body)
	}
}

func TestContactsReportsAndRefusals(t *testing.T) {
	e, _, phone := contactsSetup(t)
	phone.must("PUT", phone.book()+"PHONE-1.vcf", phoneCard, 201)
	resp, out := e.do("POST", "/api/v1/people", map[string]any{"name": "Jonas Weber", "archived": true})
	e.mustStatus(resp, 201, out)
	hidden := phone.book() + out["id"].(string) + ".vcf"
	if _, body := phone.must("PROPFIND", phone.book(), propfindTags, 207, "Depth", "1"); strings.Count(body, ".vcf") != 1 {
		t.Fatalf("members %s", body)
	}
	get := `<card:addressbook-multiget ` + cardNS + `><d:prop><d:getetag/><card:address-data/></d:prop><d:href>` + phone.book() + `PHONE-1.vcf</d:href><d:href>` + hidden + `</d:href><d:href>/etc/passwd</d:href></card:addressbook-multiget>`
	if _, body := phone.must("REPORT", phone.book(), get, 207); !strings.Contains(body, "FN:Marta Ferri") || strings.Count(body, "HTTP/1.1 404") != 2 || strings.Contains(body, "Jonas") {
		t.Fatalf("multiget %s", body)
	}
	query := func(filter string) bool {
		_, body := phone.must("REPORT", phone.book(), `<card:addressbook-query `+cardNS+`><d:prop><d:getetag/></d:prop><card:filter>`+filter+`</card:filter></card:addressbook-query>`, 207)
		return strings.Contains(body, "PHONE-1.vcf")
	}
	for filter, want := range map[string]bool{
		``: true, `<card:prop-filter name="FN"/>`: true, `<card:prop-filter name="EMAIL"/>`: false,
		`<card:prop-filter name="EMAIL"><card:is-not-defined/></card:prop-filter>`:                                               true,
		`<card:prop-filter name="FN"><card:text-match match-type="starts-with">marta</card:text-match></card:prop-filter>`:       true,
		`<card:prop-filter name="FN"><card:text-match negate-condition="yes">marta</card:text-match></card:prop-filter>`:         false,
		`<card:prop-filter name="EMAIL"/><card:prop-filter name="TEL"><card:text-match>333</card:text-match></card:prop-filter>`: true,
		`<card:prop-filter name="TEL"><card:text-match match-type="equals">333</card:text-match></card:prop-filter>`:             false,
	} {
		if got := query(filter); got != want {
			t.Errorf("query %s: %v", filter, got)
		}
	}
	phone.must("REPORT", phone.book(), `<d:sync-collection `+cardNS+`><d:sync-token>nonsense</d:sync-token><d:prop><d:getetag/></d:prop></d:sync-collection>`, 403)
	phone.must("PUT", phone.book()+"g.vcf", "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Family\r\nX-ADDRESSBOOKSERVER-KIND:group\r\nEND:VCARD\r\n", 403)
	phone.must("PUT", phone.book()+"g.vcf", "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n", 415)
	phone.must("PUT", phone.book()+"other.vcf", phoneCard, 403) // the UID is taken
	phone.must("DELETE", phone.book(), "", 403)
	phone.must("MKCOL", "/dav/addressbooks/"+phone.uid+"/new/", "", 404)
	if names := e.people(); len(names) != 2 || slices.ContainsFunc(names, func(p map[string]any) bool { return p["name"] == "Family" }) {
		t.Fatalf("people %v", names)
	}
	resp, out = e.do("POST", "/api/v1/app-passwords", map[string]any{"name": "x", "contacts": true, "events": true})
	e.mustStatus(resp, 400, out)
}
