package supporterd

import (
	"context"
	"crypto/ed25519"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"net/http"
	"net/http/httptest"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/supporter"
)

const (
	origin = "https://supporter.example"
	user   = "11111111-2222-4333-8444-555555555555"
	home   = "http://192.168.1.20:8080"
)

type sent struct{ to, subject, body string }

// world is the service with a fake GitHub, a fake Buy Me a Coffee and a clock.
type world struct {
	t   *testing.T
	svc *Service
	pub supporter.Verifier

	mu         sync.Mutex
	now        time.Time
	sponsor    string // createdAt, "" for none
	graphql    string // a whole answer instead
	id         int
	rows, subs string // JSON arrays
	down       bool
	withdrawn  int
	verifier   string
	mails      []sent
	mailErr    error
	asked      int
	ip         string // of the next requests
}

func newWorld(t *testing.T) *world {
	key := ed25519.NewKeyFromSeed(make([]byte, 32))
	pub, _ := key.Public().(ed25519.PublicKey)
	w := &world{t: t, now: time.Date(2027, 3, 1, 12, 0, 0, 0, time.UTC), id: 7, rows: "[]", subs: "[]", pub: supporter.Verifier{pub}}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /login/oauth/access_token", func(rw http.ResponseWriter, r *http.Request) {
		w.verifier = r.FormValue("code_verifier")
		if r.FormValue("code") != "good" || r.FormValue("client_secret") != "secret" {
			_, _ = io.WriteString(rw, `{"error":"bad_verification_code"}`)
			return
		}
		_, _ = io.WriteString(rw, `{"access_token":"gho_person"}`)
	})
	mux.HandleFunc("GET /user", func(rw http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer gho_person" {
			rw.WriteHeader(http.StatusUnauthorized)
			return
		}
		_, _ = fmt.Fprintf(rw, `{"node_id":"U_1","id":%d}`, w.id)
	})
	mux.HandleFunc("DELETE /applications/client/token", func(rw http.ResponseWriter, _ *http.Request) {
		w.withdrawn++
		rw.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("POST /graphql", func(rw http.ResponseWriter, r *http.Request) {
		w.mu.Lock()
		defer w.mu.Unlock()
		w.asked++
		switch {
		case w.down:
			rw.WriteHeader(http.StatusBadGateway)
		case w.graphql != "":
			_, _ = io.WriteString(rw, w.graphql)
		case r.Header.Get("Authorization") != "Bearer ghp_maintainer":
			rw.WriteHeader(http.StatusUnauthorized)
		case w.sponsor == "":
			_, _ = io.WriteString(rw, `{"data":{"node":{"sponsorshipForViewerAsSponsorable":null}}}`)
		default:
			_, _ = fmt.Fprintf(rw, `{"data":{"node":{"sponsorshipForViewerAsSponsorable":{"createdAt":%q}}}}`, w.sponsor)
		}
	})
	list := func(rows *string) http.HandlerFunc { // one row a page, as many pages as rows
		return func(rw http.ResponseWriter, r *http.Request) {
			w.mu.Lock()
			defer w.mu.Unlock()
			if w.down || r.Header.Get("Authorization") != "Bearer coffee" {
				rw.WriteHeader(http.StatusServiceUnavailable)
				return
			}
			var all []json.RawMessage
			if err := json.Unmarshal([]byte(*rows), &all); err != nil {
				t.Error(err)
			}
			if len(all) == 0 {
				rw.WriteHeader(http.StatusNotFound)
				return
			}
			var page int
			_, _ = fmt.Sscan(r.URL.Query().Get("page"), &page)
			_ = json.NewEncoder(rw).Encode(map[string]any{"data": all[page-1 : page], "last_page": len(all)})
		}
	}
	mux.HandleFunc("GET /supporters", list(&w.rows))
	mux.HandleFunc("GET /subscriptions", list(&w.subs))
	fake := httptest.NewServer(mux)
	t.Cleanup(fake.Close)
	gh := NewGitHub("client", "secret", "ghp_maintainer")
	gh.Site, gh.API = fake.URL, fake.URL
	coffee := NewCoffee("coffee")
	coffee.API, coffee.pause = fake.URL, 0
	w.svc = New(Options{Origin: origin, Key: key, Launch: time.Date(2027, 1, 15, 0, 0, 0, 0, time.UTC), Helpers: []string{"42"},
		GitHub: gh, Coffee: coffee, Now: func() time.Time { w.mu.Lock(); defer w.mu.Unlock(); return w.now },
		ClientIP: func(r *http.Request) string { return r.Header.Get("X-Test-IP") },
		Later:    func(_ time.Duration, f func()) { f() },
		Mail: func(_ context.Context, to, subject, body string) error {
			if w.mailErr != nil {
				return w.mailErr
			}
			w.mails = append(w.mails, sent{to, subject, body})
			return nil
		}})
	return w
}

func (w *world) pass(d time.Duration) { w.mu.Lock(); w.now = w.now.Add(d); w.mu.Unlock() }

type answer struct {
	code   int
	header http.Header
	body   string
	Key    string
	From   string
	Status string
	Error  string
	Late   bool
}

func (w *world) do(r *http.Request) answer {
	w.t.Helper()
	if r.Header.Get("X-Test-IP") == "" {
		r.Header.Set("X-Test-IP", w.ip)
	}
	rec := httptest.NewRecorder()
	w.svc.ServeHTTP(rec, r)
	a := answer{code: rec.Code, header: rec.Header(), body: rec.Body.String()}
	_ = json.Unmarshal(rec.Body.Bytes(), &a)
	return a
}

func (w *world) post(path string, body map[string]string, cookie string) answer {
	w.t.Helper()
	b, _ := json.Marshal(body)
	r := httptest.NewRequest(http.MethodPost, path, strings.NewReader(string(b)))
	r.Header.Set("Origin", origin)
	r.Header.Set("Content-Type", "application/json")
	if cookie != "" {
		r.Header.Set("Cookie", cookie)
	}
	return w.do(r)
}

func cookieOf(a answer) string { // the last one set: an old one is removed first
	all := a.header.Values("Set-Cookie")
	if len(all) == 0 {
		return ""
	}
	return strings.Split(all[len(all)-1], ";")[0]
}

// begin starts a sign-in and returns its cookie and the parameters GitHub got.
func (w *world) begin() (string, url.Values) {
	w.t.Helper()
	a := w.do(httptest.NewRequest(http.MethodGet, "/github", nil))
	u, err := url.Parse(a.header.Get("Location"))
	if err != nil || a.code != http.StatusSeeOther {
		w.t.Fatal(a.code, err)
	}
	return cookieOf(a), u.Query()
}

func (w *world) back(cookie, query string) answer {
	r := httptest.NewRequest(http.MethodGet, "/github/callback?"+query, nil)
	if cookie != "" {
		r.Header.Set("Cookie", cookie)
	}
	return w.do(r)
}

func (w *world) signIn() string {
	w.t.Helper()
	c, q := w.begin()
	a := w.back(c, "code=good&state="+q.Get("state"))
	if a.header.Get("Location") != "/?github" {
		w.t.Fatal("sign-in failed:", a.header.Get("Location"))
	}
	return cookieOf(a)
}

func (w *world) badge(key string) supporter.Badge {
	w.t.Helper()
	b, err := w.pub.Check(key, user)
	if err != nil {
		w.t.Fatalf("%q: %v", key, err)
	}
	return b
}

func account() map[string]string { return map[string]string{"account": supporter.AccountCode(user)} }

func TestGitHubSponsorGetsAKey(t *testing.T) {
	w := newWorld(t)
	w.sponsor = "2024-05-01T10:00:00Z"
	c := w.signIn()
	a := w.post("/api/check", account(), c)
	b := w.badge(a.Key)
	if b.Year != 2024 || b.Day != "2027-03-01" || fmt.Sprint(b.Stamps) != "[first]" {
		t.Fatalf("%+v", b)
	}
	if w.withdrawn != 1 {
		t.Error("the person's GitHub token was not withdrawn")
	}
	if a := w.post("/api/check", account(), c); a.code != http.StatusUnauthorized {
		t.Error("the sign-in is still remembered after the key:", a.code)
	}
	if len(w.svc.sessions) != 0 {
		t.Error("sessions left:", len(w.svc.sessions))
	}
}

// The page waits: the key comes once the person has sponsored.
func TestGitHubWaitsForTheSupport(t *testing.T) {
	w := newWorld(t)
	c := w.signIn()
	if a := w.post("/api/check", account(), c); a.Status != "waiting" || a.Key != "" {
		t.Fatal(a.body)
	}
	w.sponsor = "2027-03-01T12:00:05Z"
	if a := w.post("/api/check", account(), c); a.Status != "waiting" || w.asked != 1 {
		t.Fatal("GitHub was asked again within a moment", w.asked)
	}
	w.pass(10 * time.Second)
	a := w.post("/api/check", account(), c)
	if b := w.badge(a.Key); b.Year != 2027 || len(b.Stamps) != 0 {
		t.Fatalf("%+v", b)
	}
}

func TestHelperGetsTheHelperStamp(t *testing.T) {
	w := newWorld(t)
	w.id = 42
	a := w.post("/api/check", account(), w.signIn())
	if b := w.badge(a.Key); b.Year != 2027 || fmt.Sprint(b.Stamps) != "[helper]" {
		t.Fatalf("%+v", b)
	}
}

// A platform that did not answer is never "you have not supported".
func TestGitHubUnavailable(t *testing.T) {
	for name, set := range map[string]func(*world){
		"down":          func(w *world) { w.down = true },
		"refused query": func(w *world) { w.graphql = `{"data":{"node":null},"errors":[{"message":"rate limited"}]}` },
		"no node":       func(w *world) { w.graphql = `{"data":{"node":null}}` },
		"not JSON":      func(w *world) { w.graphql = `<html>` },
	} {
		w := newWorld(t)
		c := w.signIn()
		set(w)
		if a := w.post("/api/check", account(), c); a.code != http.StatusServiceUnavailable || a.Error != "unavailable" {
			t.Errorf("%s: %d %s", name, a.code, a.body)
		}
	}
}

func TestSignInUsesNoScopeAndPKCE(t *testing.T) {
	w := newWorld(t)
	c, q := w.begin()
	if q.Has("scope") || q.Get("code_challenge_method") != "S256" || q.Get("redirect_uri") != origin+"/github/callback" {
		t.Fatal(q)
	}
	w.back(c, "code=good&state="+q.Get("state"))
	if u, _ := url.Parse(w.svc.o.GitHub.authorizeURL("", "", w.verifier)); u.Query().Get("code_challenge") != q.Get("code_challenge") {
		t.Error("the verifier does not match the challenge")
	}
}

func TestSignInAttacks(t *testing.T) {
	w := newWorld(t)
	w.sponsor = "2024-05-01T10:00:00Z"
	c, q := w.begin()
	other, _ := w.begin()
	for name, a := range map[string]answer{
		"another browser's state": w.back(other, "code=good&state="+q.Get("state")),
		"no cookie":               w.back("", "code=good&state="+q.Get("state")),
		"made-up cookie":          w.back(startName+"=.x", "code=good&state="),
	} {
		if a.header.Get("Location") != "/?retry" || cookieOf(a) != startName+"=" {
			t.Errorf("%s: %s", name, a.header.Get("Location"))
		}
	}
	a := w.back(c, "code=good&state="+q.Get("state"))
	signed := cookieOf(a)
	if !strings.HasPrefix(signed, cookieName+"=") || !strings.HasPrefix(a.header.Get("Set-Cookie"), startName+"=; ") {
		t.Error("the sign-in's cookie was not used up:", a.header.Values("Set-Cookie"))
	}
	if a := w.post("/api/check", account(), cookieName+"="+strings.TrimPrefix(c, startName+"=")); a.code != http.StatusUnauthorized {
		t.Error("the sign-in's own cookie opens a session:", a.code)
	}
	if a := w.back(signed, "code=good&state="); a.header.Get("Location") != "/?retry" {
		t.Error("an empty state was accepted for a session that is signed in")
	}
	c, _ = w.begin()
	if a := w.post("/api/check", account(), c); a.code != http.StatusUnauthorized {
		t.Error("a sign-in under way counts as signed in:", a.code)
	}
	c = w.signIn()
	w.pass(sessionTTL)
	if a := w.post("/api/check", account(), c); a.code != http.StatusUnauthorized {
		t.Error("an old sign-in still counts:", a.code)
	}
}

func TestOnlyOwnPageCanAsk(t *testing.T) {
	w := newWorld(t)
	for _, path := range []string{"/api/check", "/api/email", "/api/link"} {
		for name, set := range map[string]func(http.Header){
			"no origin":      func(h http.Header) { h.Del("Origin") },
			"another origin": func(h http.Header) { h.Set("Origin", "https://evil.example") },
			"null origin":    func(h http.Header) { h.Set("Origin", "null") },
			"form post":      func(h http.Header) { h.Set("Content-Type", "text/plain") },
		} {
			r := httptest.NewRequest(http.MethodPost, path, strings.NewReader("{}"))
			r.Header.Set("Origin", origin)
			r.Header.Set("Content-Type", "application/json")
			set(r.Header)
			if a := w.do(r); a.code != http.StatusForbidden {
				t.Errorf("%s, %s: %d", path, name, a.code)
			}
		}
	}
}

// ---- by email ----

const coffeeRowAda = `{"payer_email":"Ada@Example.com","support_email":null,"support_created_on":"2027-02-10 09:00:00","is_refunded":null}`

func (w *world) ask(email string) answer {
	return w.post("/api/email", map[string]string{"email": email, "account": supporter.AccountCode(user), "from": home, "lang": "en"}, "")
}

var tokenRE = regexp.MustCompile(regexp.QuoteMeta(origin) + `/#link=([A-Za-z0-9_-]{43})\n`)

func (w *world) token() string {
	w.t.Helper()
	m := tokenRE.FindStringSubmatch(w.mails[len(w.mails)-1].body)
	if m == nil {
		w.t.Fatal("no link in the email")
	}
	return m[1]
}

func (w *world) open(token string) answer {
	return w.post("/api/link", map[string]string{"link": token}, "")
}

func TestCoffeeSupporterGetsALinkThatWorksOnce(t *testing.T) {
	w := newWorld(t)
	w.rows = `[{"payer_email":"x@example.com","support_created_on":"2026-01-01 00:00:00"},` + coffeeRowAda + `]`
	w.subs = `[{"payer_email":"ada@example.com","subscription_created_on":"2025-06-01 09:00:00"}]`
	if a := w.ask("ada@example.com"); a.code != http.StatusAccepted {
		t.Fatal(a.code, a.body)
	}
	w.svc.Work(t.Context())
	if len(w.mails) != 1 || w.mails[0].to != "ada@example.com" {
		t.Fatal(w.mails)
	}
	if strings.Contains(w.mails[0].body, "192.168") {
		t.Error("the email repeats an address that the request chose")
	}
	token := w.token()
	a := w.open(token)
	if b := w.badge(a.Key); b.Year != 2025 || fmt.Sprint(b.Stamps) != "[first]" || a.From != home {
		t.Fatalf("%+v %s", b, a.From)
	}
	if a := w.open(token); a.code != http.StatusGone || a.Key != "" {
		t.Error("the link worked twice")
	}
	w.pass(waitTTL)
	w.ask("else@example.com")
	if len(w.svc.waiting) != 1 || len(w.svc.links) != 0 {
		t.Error("something is still remembered")
	}
}

func TestLinkExpires(t *testing.T) {
	w := newWorld(t)
	w.rows = `[` + coffeeRowAda + `]`
	w.ask("ada@example.com")
	w.svc.Work(t.Context())
	w.pass(linkTTL)
	if a := w.open(w.token()); a.code != http.StatusGone {
		t.Error(a.code)
	}
	if a := w.open("guess"); a.code != http.StatusGone {
		t.Error(a.code)
	}
}

// The page says the same, at once, whoever the address belongs to.
func TestAnswerDoesNotRevealSupporters(t *testing.T) {
	w := newWorld(t)
	w.rows = `[` + coffeeRowAda + `]`
	yes, no := w.ask("ada@example.com"), w.ask("nobody@example.com")
	if yes.code != no.code || yes.body != no.body {
		t.Fatalf("%d %s, %d %s", yes.code, yes.body, no.code, no.body)
	}
	w.svc.Work(t.Context())
	if len(w.mails) != 1 {
		t.Fatal("an address that has not supported got an email")
	}
	for range mailsPerTo + 1 { // past the limit of one address: still the same
		w.pass(time.Minute)
		if a := w.ask("ada@example.com"); a.body != no.body || a.code != no.code {
			t.Fatal(a.code, a.body)
		}
		w.svc.Work(t.Context())
	}
	if len(w.mails) != mailsPerTo {
		t.Errorf("%d emails to one address in a day", len(w.mails))
	}
}

// A full waiting list says the same of an address that got its email and of one
// without a payment.
func TestFullListDoesNotRevealSupporters(t *testing.T) {
	w := newWorld(t)
	w.rows = `[` + coffeeRowAda + `]`
	w.ask("ada@example.com")
	w.ask("nobody@example.com")
	w.svc.Work(t.Context())
	if len(w.mails) != 1 || len(w.svc.waiting) != 2 {
		t.Fatal(len(w.mails), len(w.svc.waiting))
	}
	for i := range maxWaiting - 2 {
		w.svc.waiting[[2]string{fmt.Sprint(i)}] = &waiting{expires: w.now.Add(waitTTL)}
	}
	yes, no := w.ask("ada@example.com"), w.ask("nobody@example.com")
	if yes.code != http.StatusServiceUnavailable || yes.code != no.code || yes.body != no.body {
		t.Error(yes.code, yes.body, no.code, no.body)
	}
}

// The link goes to the address of the payment, as the platform has it.
func TestLinkGoesToThePayersAddress(t *testing.T) {
	w := newWorld(t)
	w.rows = `[` + strings.ReplaceAll(coffeeRowAda, "ada@example.com", "Ada@Example.com") + `]`
	for _, look := range []string{"ada@examp\u0131e.com", "ada@\u0130xample.com", "\u0430da@example.com"} {
		if a := w.ask(look); a.code != http.StatusBadRequest || a.Error != "invalid_email" {
			t.Errorf("%q: %d", look, a.code)
		}
	}
	w.ask("ADA@example.com")
	w.svc.Work(t.Context())
	if len(w.mails) != 1 || w.mails[0].to != "Ada@Example.com" {
		t.Fatal(w.mails)
	}
}

// An email server out of reach uses up nobody's emails.
func TestMailOutageCountsNothing(t *testing.T) {
	w := newWorld(t)
	w.rows = `[` + coffeeRowAda + `]`
	w.mailErr = fmt.Errorf("%w: connect", ErrNotSent)
	w.ask("ada@example.com")
	for range 20 {
		w.svc.Work(t.Context())
		w.pass(2 * time.Minute)
	}
	if n := len(w.svc.mails.uses) + len(w.svc.mailsTo.uses) + len(w.svc.mailsToMonth.uses) + len(w.svc.links); n != 0 {
		t.Error("something was counted or kept:", n)
	}
	w.mailErr = nil
	w.pass(10 * time.Minute)
	w.svc.Work(t.Context())
	if len(w.mails) != 1 {
		t.Fatal("no email after the outage")
	}
}

// The next reading does not wait for emails still to be sent, and one person's
// email does not wait for another's.
func TestMailsGoOutApart(t *testing.T) {
	w := newWorld(t)
	w.rows = `[` + coffeeRowAda + `]`
	var later []func()
	w.svc.o.Later = func(d time.Duration, f func()) {
		if d != mailSpread {
			t.Error(d)
		}
		later = append(later, f)
	}
	w.ask("ada@example.com")
	w.svc.Work(t.Context())
	if len(later) != 1 || len(w.mails) != 0 || w.svc.coffeeRead != w.now {
		t.Fatal(len(later), len(w.mails), w.svc.coffeeRead)
	}
	w.pass(2 * time.Minute)
	w.svc.Work(t.Context())
	if len(later) != 1 {
		t.Error("an email under way was made twice")
	}
	later[0]()
	if len(w.mails) != 1 {
		t.Error(w.mails)
	}
}

// Nobody can be sent more than ten emails in 30 days.
func TestMailsPerRecipientInAMonth(t *testing.T) {
	w := newWorld(t)
	w.rows = `[` + coffeeRowAda + `]`
	for range 29 * 4 {
		w.ask("ada@example.com")
		w.svc.Work(t.Context())
		w.pass(6 * time.Hour)
	}
	if len(w.mails) != mailsPerToMonth {
		t.Error(len(w.mails))
	}
}

func TestTestEmailCountsAsPaid(t *testing.T) {
	w := newWorld(t)
	w.ask("try@example.com")
	w.svc.Work(t.Context())
	if len(w.mails) != 0 {
		t.Fatal(w.mails)
	}
	w.svc.o.TestEmail = "Try@example.com"
	w.pass(2 * time.Minute)
	w.ask("other@example.com")
	w.svc.Work(t.Context())
	if len(w.mails) != 1 || w.mails[0].to != "Try@example.com" {
		t.Fatal(w.mails)
	}
	if b := w.badge(w.open(w.token()).Key); b.Year != 2027 {
		t.Error(b)
	}
}

// Past the month's emails the person keeps waiting and nothing is sent.
func TestMailsAMonth(t *testing.T) {
	w := newWorld(t)
	w.svc.mailsMonth.max = 1
	w.rows = `[` + coffeeRowAda + `]`
	w.ask("ada@example.com")
	w.svc.Work(t.Context())
	for range 29 {
		w.pass(day)
		w.ask("ada@example.com")
		w.svc.Work(t.Context())
	}
	if len(w.mails) != 1 {
		t.Fatal(len(w.mails))
	}
	w.pass(day)
	w.ask("ada@example.com")
	w.svc.Work(t.Context())
	if len(w.mails) != 2 {
		t.Error("still limited after 30 days")
	}
}

func TestCoffeeWaitsForThePayment(t *testing.T) {
	w := newWorld(t)
	w.ask("ada@example.com")
	w.svc.Work(t.Context())
	w.rows = `[` + coffeeRowAda + `]`
	w.svc.Work(t.Context())
	if len(w.mails) != 0 {
		t.Fatal("asked again before its turn")
	}
	w.pass(time.Minute)
	w.svc.Work(t.Context())
	if len(w.mails) != 1 {
		t.Fatal("the payment was not noticed")
	}
	w.ask("late@example.com")
	w.pass(waitTTL)
	w.svc.Work(t.Context())
	if len(w.svc.waiting) != 0 {
		t.Error("an address waits for longer than an hour")
	}
}

func TestCoffeeUnavailableKeepsTrying(t *testing.T) {
	w := newWorld(t)
	w.rows, w.down = `[`+coffeeRowAda+`]`, true
	w.ask("ada@example.com")
	w.svc.Work(t.Context())
	if a := w.ask("else@example.com"); !a.Late {
		t.Error("the page is not told that the platform does not answer")
	}
	w.down = false
	w.mailErr = errors.New("refused")
	w.pass(time.Minute)
	w.svc.Work(t.Context())
	w.mailErr = nil
	w.pass(2 * time.Minute)
	w.svc.Work(t.Context())
	if len(w.mails) != 1 {
		t.Fatal(w.mails)
	}
}

func TestRefundedCoffeeDoesNotCount(t *testing.T) {
	for _, v := range []string{`1`, `"1"`, `true`} {
		w := newWorld(t)
		w.rows = `[` + strings.Replace(coffeeRowAda, `"is_refunded":null`, `"is_refunded":`+v, 1) + `]`
		w.ask("ada@example.com")
		w.svc.Work(t.Context())
		if len(w.mails) != 0 {
			t.Errorf("is_refunded %s counted", v)
		}
	}
}

func TestEmailRefuses(t *testing.T) {
	w := newWorld(t)
	good := map[string]string{"email": "ada@example.com", "account": supporter.AccountCode(user), "from": home}
	for name, change := range map[string][2]string{
		"no address":      {"email", ""},
		"header in email": {"email", "ada@example.com\r\nBcc: x@example.com"},
		"named email":     {"email", "Ada <ada@example.com>"},
		"two emails":      {"email", "ada@example.com, x@example.com"},
		"short code":      {"account", "abc"},
		"script":          {"from", "javascript:alert(1)"},
		"credentials":     {"from", "https://user:pw@example.com"},
		"path":            {"from", "https://example.com/x"},
		"fragment":        {"from", "https://example.com#x"},
		"no scheme":       {"from", "//example.com"},
		"markup":          {"from", `https://a"><b>`},
	} {
		in := maps.Clone(good)
		in[change[0]] = change[1]
		if a := w.post("/api/email", in, ""); a.code != http.StatusBadRequest {
			t.Errorf("%s: %d", name, a.code)
		}
	}
}

func TestLimitsPerAddress(t *testing.T) {
	w := newWorld(t)
	for i := range requestsPerIP + 1 {
		a := w.ask(fmt.Sprintf("a%d@example.com", i))
		if want := i == requestsPerIP; (a.code == http.StatusTooManyRequests) != want {
			t.Fatal(i, a.code)
		}
	}
	for i := range failsPerIP + 1 { // an invented code
		c, q := w.begin()
		a := w.back(c, "code=junk&state="+q.Get("state"))
		if (a.header.Get("Location") == "/?busy") != (i == failsPerIP) {
			t.Fatal(i, a.header.Get("Location"))
		}
	}
	w.pass(time.Hour)
	if a := w.ask("again@example.com"); a.code != http.StatusAccepted {
		t.Error("still limited an hour later")
	}
}

// Two presses at the same moment: one key.
func TestLinkRace(t *testing.T) {
	w := newWorld(t)
	w.rows = `[` + coffeeRowAda + `]`
	w.ask("ada@example.com")
	w.svc.Work(t.Context())
	token := w.token()
	var wg sync.WaitGroup
	var mu sync.Mutex
	keys := 0
	for range 20 {
		wg.Go(func() {
			if a := w.open(token); a.Key != "" {
				mu.Lock()
				keys++
				mu.Unlock()
			}
		})
	}
	wg.Wait()
	if keys != 1 {
		t.Errorf("%d keys from one link", keys)
	}
}

func TestPageHeadersAndFiles(t *testing.T) {
	w := newWorld(t)
	for path, want := range map[string]int{"/": 200, "/page.js": 200, "/page.css": 200, "/healthz": 204, "/web/": 404, "/index.html": 404, "/api/check": 405} {
		a := w.do(httptest.NewRequest(http.MethodGet, path, nil))
		if a.code != want {
			t.Errorf("%s: %d", path, a.code)
		}
		if !strings.Contains(a.header.Get("Content-Security-Policy"), "default-src 'none'") || a.header.Get("Referrer-Policy") != "no-referrer" || a.header.Get("Cache-Control") != "no-store" {
			t.Errorf("%s: headers %v", path, a.header)
		}
	}
	js, css := w.do(httptest.NewRequest(http.MethodGet, "/page.js", nil)).body, w.do(httptest.NewRequest(http.MethodGet, "/page.css", nil)).body
	if strings.Contains(js, "innerHTML") || strings.Contains(js, "import(") || strings.Contains(css, "url(") {
		t.Error("the page writes markup from text or loads something else")
	}
}

func TestOffersOnlyThePlatformsItHas(t *testing.T) {
	w := newWorld(t)
	if a := w.do(httptest.NewRequest(http.MethodGet, "/", nil)); !strings.Contains(a.body, `data-ways="github coffee"`) {
		t.Error(a.body)
	}
	bare := New(Options{Origin: origin, Key: w.svc.o.Key})
	for path, want := range map[string]int{"/": 200, "/healthz": 204, "/github": 404, "/github/callback": 404} {
		rec := httptest.NewRecorder()
		bare.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != want || path == "/" && !strings.Contains(rec.Body.String(), `data-ways=""`) {
			t.Errorf("%s: %d %s", path, rec.Code, rec.Body)
		}
	}
}

func TestCountersNameNobody(t *testing.T) {
	w := newWorld(t)
	w.rows = `[` + coffeeRowAda + `]`
	w.ask("ada@example.com")
	w.svc.Work(t.Context())
	w.open(w.token())
	if got := w.svc.Counters(); got != "keys_email=1 mails=1" {
		t.Errorf("%q", got)
	}
	if got := w.svc.Counters(); got != "" {
		t.Errorf("%q", got)
	}
}
