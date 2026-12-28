// Package supporterd is the service behind badges.open-todo.app (OpenSpec
// change supporting-member, design D9): it finds out whether a person has
// supported OpenTodo and signs a key for their account. The project runs it;
// no OpenTodo server ever contacts it.
//
// It keeps no list of supporters. What it needs for a moment (a sign-in, an
// address waiting for its payment, a link not opened yet) is in memory only,
// bounded in number and time, and it logs nothing that names a person.
package supporterd

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"math/big"
	"mime"
	"net/http"
	"net/mail"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/supporter"
)

const (
	// sessionTTL is how long a GitHub sign-in is remembered while the page
	// waits for the person to sponsor.
	sessionTTL = time.Hour
	// waitTTL is how long an address waits for its payment to show up.
	waitTTL = time.Hour
	// linkTTL is how long an emailed link works.
	linkTTL = 30 * time.Minute

	maxSessions = 10_000
	maxWaiting  = 20_000
	maxLinks    = 1_000

	// Per hour: sign-ins that failed and address requests per network.
	failsPerIP    = 10
	requestsPerIP = 6
	// Emails per recipient and in all in a day; how many in 30 days is an
	// option, MailsAMonth, because the sender's plan decides it.
	mailsPerTo      = 3
	mailsPerToMonth = 10
	mailsInAll      = 100
	day             = 24 * time.Hour
	// mailSpread is over how long the emails of one reading go out, each at a
	// moment of its own, so that nobody learns from theirs how many others went.
	mailSpread = 40 * time.Second
	// Per hour, so that nobody can use up what the platforms allow us: looks at
	// GitHub for one person (the page asks 60 times in 20 minutes), looks in all
	// (GitHub allows the token 5,000) and sign-ins that failed, in all.
	looksPerPerson = 80
	looksInAll     = 4_000
	failsInAll     = 5_000
	// checkEvery is the least time between two looks at GitHub for one person.
	checkEvery = 5 * time.Second
	// readEvery is the least time between two readings of Buy Me a Coffee.
	readEvery = time.Minute

	// Of any kind: requests per network in a minute and at the same moment,
	// requests answered at the same moment, and how many of those may be
	// waiting for GitHub.
	perIPMinute = 120
	perIPOnce   = 10
	atOnce      = 200
	askingOnce  = 40

	cookieName = "__Host-supporter"
	// startName holds a sign-in under way, its state and verifier: kept by the
	// browser, so that starting many of them takes nothing here.
	startName = "__Host-supporter-start"
	// bodyTime is how long a request's body may take.
	bodyTime = 2 * time.Second
	maxBody  = 4 << 10
)

// Supported is what a platform knows: when the person first supported. A zero
// time means they have not.
type Supported struct {
	Since time.Time
	// Email is the address the platform has: a link goes there, never to the
	// one that was typed.
	Email string
}

// errUnavailable is a platform that could not be asked: never "not a supporter".
var errUnavailable = errors.New("the platform did not answer")

// ErrNotSent is wrapped by an error of Mail that came before the mail server
// took the message: such an attempt does not count.
var ErrNotSent = errors.New("not sent")

// Options are the service's parts. A platform left out is not offered; Now and
// ClientIP have defaults.
type Options struct {
	// Origin is the service's own address, https://badges.open-todo.app.
	Origin string
	Key    ed25519.PrivateKey
	// Launch is the day the badge exists for everyone: who supported before it
	// gets the first-day stamp. Zero while the badge has not launched: everyone is early.
	Launch time.Time
	// Helpers are the GitHub account numbers of those who help without paying:
	// a login can pass to someone else.
	Helpers []string
	GitHub  *GitHub
	Coffee  *Coffee
	// TestEmail counts as having paid today: to try the way without a payment.
	TestEmail string
	// Mail sends one plain-text message; Coffee needs it.
	Mail func(ctx context.Context, to, subject, body string) error
	// MailsAMonth is how many it may send in 30 days; 280 when zero. The
	// count starts again with the process: the sender's own cap is the hard one.
	MailsAMonth int
	// Later runs f at a random moment within d; a test runs it at once.
	Later    func(d time.Duration, f func())
	Now      func() time.Time
	ClientIP func(*http.Request) string
}

type session struct {
	person  *Person
	expires time.Time
	checked time.Time
}

type waiting struct {
	account, from, lang string
	done                bool // answered: it stays until it expires, so that nothing tells it from an address without a payment
	expires, next       time.Time
	tries               int
}

type link struct {
	badge   supporter.Badge
	from    string
	expires time.Time
}

// Service serves the page and signs keys.
type Service struct {
	o       Options
	helpers map[string]bool
	mux     *http.ServeMux
	wake    chan struct{}
	stats   counters
	salt    string // of this process: the limits never hold an address as written

	fails, failsAll, requests, mails, mailsMonth, mailsTo, mailsToMonth, looks, looksAll, all *limit

	busy, asking chan struct{} // one place for each request under way

	mu         sync.Mutex
	inside     map[string]int // requests under way per network
	sessions   map[string]*session
	waiting    map[[2]string]*waiting // email, account
	links      map[[sha256.Size]byte]link
	coffeeLate bool
	coffeeRead time.Time
}

//go:embed web
var assets embed.FS

// New returns the service; Run must run beside it.
func New(o Options) *Service {
	if o.Now == nil {
		o.Now = time.Now
	}
	if o.ClientIP == nil {
		o.ClientIP = func(r *http.Request) string { return r.RemoteAddr }
	}
	if o.Later == nil {
		o.Later = func(d time.Duration, f func()) {
			n, err := rand.Int(rand.Reader, big.NewInt(int64(d)))
			if err != nil {
				n = big.NewInt(int64(d)) // the latest moment tells nothing either
			}
			time.AfterFunc(time.Duration(n.Int64()), f)
		}
	}
	if o.MailsAMonth <= 0 {
		o.MailsAMonth = 280
	}
	s := &Service{o: o, helpers: map[string]bool{}, mux: http.NewServeMux(), wake: make(chan struct{}, 1), salt: ids.Secret(16),
		inside: map[string]int{}, fails: newLimit(failsPerIP, time.Hour), requests: newLimit(requestsPerIP, time.Hour),
		mails: newLimit(mailsInAll, day), mailsMonth: newLimit(o.MailsAMonth, 30*day), mailsTo: newLimit(mailsPerTo, day), mailsToMonth: newLimit(mailsPerToMonth, 30*day), looks: newLimit(looksPerPerson, time.Hour),
		looksAll: newLimit(looksInAll, time.Hour), failsAll: newLimit(failsInAll, time.Hour), all: newLimit(perIPMinute, time.Minute),
		busy: make(chan struct{}, atOnce), asking: make(chan struct{}, askingOnce),
		sessions: map[string]*session{}, waiting: map[[2]string]*waiting{}, links: map[[sha256.Size]byte]link{}}
	for _, h := range o.Helpers {
		s.helpers[h] = true
	}
	web, err := fs.Sub(assets, "web")
	if err != nil {
		panic(err) // embedded
	}
	files := http.FileServerFS(web)
	for _, p := range []string{"GET /page.js", "GET /page.css"} {
		s.mux.Handle(p, files)
	}
	page, err := fs.ReadFile(web, "index.html")
	if err != nil {
		panic(err) // embedded
	}
	var ways []string
	if o.GitHub != nil {
		ways = append(ways, "github")
	}
	if o.Coffee != nil {
		ways = append(ways, "coffee")
	}
	page = bytes.Replace(page, []byte(`data-ways=""`), []byte(`data-ways="`+strings.Join(ways, " ")+`"`), 1)
	s.mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write(page)
	})
	if o.GitHub != nil {
		s.mux.HandleFunc("GET /github", s.startGitHub)
		s.mux.HandleFunc("GET /github/callback", s.finishGitHub)
		s.mux.HandleFunc("POST /api/check", s.ownPage(s.check))
	}
	if o.Coffee != nil {
		s.mux.HandleFunc("POST /api/email", s.ownPage(s.email))
	}
	s.mux.HandleFunc("POST /api/link", s.ownPage(s.openLink))
	return s
}

// ServeHTTP implements http.Handler.
func (s *Service) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Cross-Origin-Opener-Policy", "same-origin")
	h.Set("Cross-Origin-Resource-Policy", "same-origin")
	h.Set("Permissions-Policy", "camera=(), geolocation=(), microphone=()")
	h.Set("Strict-Transport-Security", "max-age=31536000")
	h.Set("Cache-Control", "no-store")
	if r.URL.Path == "/healthz" { // answered however busy the rest is
		w.WriteHeader(http.StatusNoContent)
		return
	}
	from := s.networks(r)
	widest := from[len(from)-1].String()
	arrived := s.arrive(widest)
	if arrived {
		defer s.depart(widest)
	}
	if !arrived || !s.allow(s.all, from...) {
		s.stats.add("limited")
		h.Set("Retry-After", "60")
		fail(w, http.StatusTooManyRequests, "busy")
		return
	}
	// The whole body comes in before the request takes a place, so that slow
	// ones hold nobody else up.
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		ctl := http.NewResponseController(w)
		_ = ctl.SetReadDeadline(time.Now().Add(bodyTime))
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBody))
		if err != nil {
			h.Set("Connection", "close")
			fail(w, http.StatusBadRequest, "invalid_input")
			return
		}
		_ = ctl.SetReadDeadline(time.Time{})
		r.Body = io.NopCloser(bytes.NewReader(body))
	}
	if !enter(s.busy) {
		s.stats.add("overloaded")
		h.Set("Retry-After", "10")
		fail(w, http.StatusServiceUnavailable, "unavailable")
		return
	}
	defer leave(s.busy)
	s.mux.ServeHTTP(w, r)
}

// ownPage admits only JSON sent by the service's own page: another site can
// neither read the answers nor make a visitor's browser ask.
func (s *Service) ownPage(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ct, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if r.Header.Get("Origin") != s.o.Origin || err != nil || ct != "application/json" {
			fail(w, http.StatusForbidden, "bad_origin")
			return
		}
		next(w, r)
	}
}

func reply(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, status int, code string) {
	reply(w, status, map[string]string{"error": code})
}

// sweep forgets what has expired. The caller holds mu.
func (s *Service) sweep(now time.Time) {
	for k, v := range s.sessions {
		if !now.Before(v.expires) {
			delete(s.sessions, k)
		}
	}
	for k, v := range s.waiting {
		if !now.Before(v.expires) {
			delete(s.waiting, k)
		}
	}
	for k, v := range s.links {
		if !now.Before(v.expires) {
			delete(s.links, k)
		}
	}
}

// ---- GitHub ----

func (s *Service) startGitHub(w http.ResponseWriter, r *http.Request) {
	state, verifier := ids.Secret(32), ids.Secret(32)
	setCookie(w, startName, state+"."+verifier, sessionTTL)
	http.Redirect(w, r, s.o.GitHub.authorizeURL(s.o.Origin+"/github/callback", state, verifier), http.StatusSeeOther)
}

// setCookie sets a cookie that only this host can set or read; no value removes it.
func setCookie(w http.ResponseWriter, name, value string, keep time.Duration) {
	c := &http.Cookie{Name: name, Value: value, Path: "/", MaxAge: int(keep.Seconds()), Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode}
	if value == "" {
		c.MaxAge = -1
	}
	http.SetCookie(w, c)
}

func (s *Service) finishGitHub(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	c, err := r.Cookie(startName)
	setCookie(w, startName, "", 0) // used up whatever comes next
	var state, verifier string
	if err == nil {
		state, verifier, _ = strings.Cut(c.Value, ".")
	}
	if state == "" || subtle.ConstantTimeCompare([]byte(q.Get("state")), []byte(state)) != 1 {
		http.Redirect(w, r, "/?retry", http.StatusSeeOther)
		return
	}
	if q.Get("error") != "" || q.Get("code") == "" { // the person said no
		http.Redirect(w, r, "/", http.StatusSeeOther)
		return
	}
	// Only failures count, and are counted before asking so that a burst cannot
	// pass together: an invented code costs a question to GitHub, and
	// whoever sends many must not shut out those with a real one.
	from := s.networks(r)
	if !s.allow(s.fails, from...) || !s.allow(s.failsAll, whole("")) || !enter(s.asking) {
		s.stats.add("github_limited")
		http.Redirect(w, r, "/?busy", http.StatusSeeOther)
		return
	}
	defer leave(s.asking)
	p, err := s.o.GitHub.identify(r.Context(), q.Get("code"), s.o.Origin+"/github/callback", verifier)
	if err != nil {
		s.stats.add("github_signin_failed")
		http.Redirect(w, r, "/?retry", http.StatusSeeOther)
		return
	}
	s.refund(s.fails, from...)
	s.refund(s.failsAll, whole(""))
	id, now := ids.Secret(32), s.o.Now()
	s.mu.Lock()
	s.sweep(now)
	full := len(s.sessions) >= maxSessions
	if !full {
		s.sessions[id] = &session{person: p, expires: now.Add(sessionTTL)}
	}
	s.mu.Unlock()
	if full {
		http.Redirect(w, r, "/?busy", http.StatusSeeOther)
		return
	}
	setCookie(w, cookieName, id, sessionTTL)
	http.Redirect(w, r, "/?github", http.StatusSeeOther)
}

// check answers the page that waits after a GitHub sign-in: the key, or
// "waiting" while GitHub knows of no support yet.
func (s *Service) check(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Account string `json:"account"`
	}
	if json.NewDecoder(r.Body).Decode(&in) != nil || !supporter.ValidAccountCode(in.Account) {
		fail(w, http.StatusBadRequest, "invalid_input")
		return
	}
	c, err := r.Cookie(cookieName)
	if err != nil {
		fail(w, http.StatusUnauthorized, "signed_out")
		return
	}
	now := s.o.Now()
	s.mu.Lock()
	se := s.sessions[c.Value]
	var p *Person
	soon := false
	if se != nil && now.Before(se.expires) && se.person != nil {
		p = se.person
		if soon = now.Sub(se.checked) < checkEvery; !soon {
			se.checked = now
		}
	}
	s.mu.Unlock()
	if p == nil {
		fail(w, http.StatusUnauthorized, "signed_out")
		return
	}
	if soon {
		reply(w, http.StatusOK, map[string]string{"status": "waiting"})
		return
	}
	if !s.allow(s.looks, whole(p.NodeID)) || !s.allow(s.looksAll, whole("")) || !enter(s.asking) {
		s.stats.add("github_limited")
		fail(w, http.StatusServiceUnavailable, "unavailable")
		return
	}
	defer leave(s.asking)
	helper := s.helpers[strconv.FormatInt(p.ID, 10)]
	sup, err := s.o.GitHub.supported(r.Context(), p.NodeID)
	if err != nil {
		s.stats.add("github_unavailable")
		fail(w, http.StatusServiceUnavailable, "unavailable")
		return
	}
	if sup.Since.IsZero() && !helper {
		reply(w, http.StatusOK, map[string]string{"status": "waiting"})
		return
	}
	key, err := supporter.Sign(s.o.Key, s.badge(in.Account, sup, helper))
	if err != nil {
		s.stats.add("sign_failed")
		fail(w, http.StatusInternalServerError, "internal")
		return
	}
	s.mu.Lock()
	delete(s.sessions, c.Value) // nothing more to remember
	s.mu.Unlock()
	s.stats.add("keys_github")
	reply(w, http.StatusOK, map[string]string{"status": "ready", "key": key})
}

// badge is the badge of a person who supported, or helps, for one account.
func (s *Service) badge(account string, sup Supported, helper bool) supporter.Badge {
	now := s.o.Now().UTC()
	b := supporter.Badge{Account: account, Year: now.Year(), Day: now.Format(time.DateOnly)}
	if !sup.Since.IsZero() {
		b.Year = min(sup.Since.UTC().Year(), now.Year())
		if s.o.Launch.IsZero() || sup.Since.Before(s.o.Launch) {
			b.Stamps = append(b.Stamps, supporter.StampFirstDay)
		}
	}
	if helper {
		b.Stamps = append(b.Stamps, supporter.StampHelper)
	}
	return b
}

// ---- Buy Me a Coffee ----

// email takes the address a person pays with. The answer is the same for every
// address and comes before anyone is asked about it.
func (s *Service) email(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email   string `json:"email"`
		Account string `json:"account"`
		From    string `json:"from"`
		Lang    string `json:"lang"`
	}
	if json.NewDecoder(r.Body).Decode(&in) != nil || !supporter.ValidAccountCode(in.Account) || !validOrigin(in.From) {
		fail(w, http.StatusBadRequest, "invalid_input")
		return
	}
	in.Email = strings.TrimSpace(in.Email)
	if a, err := mail.ParseAddress(in.Email); err != nil || a.Address != in.Email || len(in.Email) > 254 || !ascii(in.Email) {
		fail(w, http.StatusBadRequest, "invalid_email")
		return
	}
	if !s.allow(s.requests, s.networks(r)...) {
		fail(w, http.StatusTooManyRequests, "busy")
		return
	}
	now := s.o.Now()
	k := [2]string{foldEmail(in.Email), in.Account}
	s.mu.Lock()
	s.sweep(now)
	full := len(s.waiting) >= maxWaiting // whatever the address, known here or not
	if !full {
		s.waiting[k] = &waiting{account: in.Account, from: in.From, lang: in.Lang, expires: now.Add(waitTTL), next: now}
	}
	late := s.coffeeLate
	s.mu.Unlock()
	if full {
		fail(w, http.StatusServiceUnavailable, "busy")
		return
	}
	select {
	case s.wake <- struct{}{}:
	default:
	}
	reply(w, http.StatusAccepted, map[string]bool{"late": late})
}

// ascii reports whether s has only plain characters. Others can look or fold
// like them and lead to another domain.
func ascii(s string) bool {
	return !strings.ContainsFunc(s, func(r rune) bool { return r > 126 || r < 33 })
}

// foldEmail is the form in which two addresses are compared.
func foldEmail(s string) string { return strings.ToLower(strings.TrimSpace(s)) }

// validOrigin reports whether s is just the origin of an http or https address.
func validOrigin(s string) bool {
	u, err := url.Parse(s)
	return err == nil && len(s) <= 300 && (u.Scheme == "http" || u.Scheme == "https") && u.Hostname() != "" && s == u.Scheme+"://"+u.Host && !strings.ContainsAny(s, " \"'<>\\")
}

// Run looks for the payments of the waiting addresses until ctx ends.
func (s *Service) Run(ctx context.Context) {
	t := time.NewTicker(15 * time.Second)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-s.wake:
		case <-t.C:
		}
		s.Work(ctx)
	}
}

// Work looks once for the payments of the addresses whose turn has come. One
// reading of the platform serves them all.
func (s *Service) Work(ctx context.Context) {
	now := s.o.Now()
	due := map[string][]*waiting{}
	s.mu.Lock()
	s.sweep(now)
	if now.Sub(s.coffeeRead) < readEvery {
		s.mu.Unlock()
		return
	}
	for k, v := range s.waiting {
		if !v.done && !now.Before(v.next) {
			// 1, 2, 4, 8 and then every 10 minutes.
			v.next = now.Add(min(time.Minute<<min(v.tries, 4), 10*time.Minute))
			v.tries++
			due[k[0]] = append(due[k[0]], v)
		}
	}
	s.mu.Unlock()
	if len(due) == 0 {
		return
	}
	wanted := map[string]bool{}
	for e := range due {
		wanted[e] = true
	}
	found, err := s.o.Coffee.supported(ctx, wanted)
	s.mu.Lock()
	s.coffeeRead = s.o.Now() // from its end, because it can be long
	s.coffeeLate = err != nil
	s.mu.Unlock()
	if err != nil {
		s.stats.add("coffee_unavailable")
		return
	}
	if e := foldEmail(s.o.TestEmail); e != "" && wanted[e] {
		if _, paid := found[e]; !paid {
			found[e] = Supported{Since: now, Email: s.o.TestEmail}
		}
	}
	for e, list := range due {
		sup, ok := found[e]
		if !ok {
			continue
		}
		for _, v := range list {
			s.sendLink(ctx, e, v, sup)
		}
	}
}

// sendLink gives one waiting address its link. Past a limit, or when the email
// server is out of reach, it is tried again at its next turn, for as long as it
// waits.
func (s *Service) sendLink(ctx context.Context, key string, v *waiting, sup Supported) {
	limits := []struct {
		l *limit
		c caller
	}{{s.mailsTo, whole(key)}, {s.mailsToMonth, whole(key)}, {s.mails, whole("")}, {s.mailsMonth, whole("")}}
	back := func(n int) {
		for _, x := range limits[:n] {
			s.refund(x.l, x.c)
		}
	}
	for i, x := range limits {
		if !s.allow(x.l, x.c) {
			back(i)
			s.stats.add("mail_limited")
			return
		}
	}
	token := ids.Secret(32)
	hash := sha256.Sum256([]byte(token))
	s.mu.Lock()
	full := len(s.links) >= maxLinks
	if !full {
		s.links[hash] = link{badge: s.badge(v.account, sup, false), from: v.from, expires: s.o.Now().Add(mailSpread + linkTTL)}
		v.done = true
	}
	s.mu.Unlock()
	if full {
		back(len(limits))
		return
	}
	subject, body := letter(v.lang, s.o.Origin+"/#link="+token)
	s.o.Later(mailSpread, func() {
		s.mu.Lock()
		if l, ok := s.links[hash]; ok { // its half hour starts now
			l.expires = s.o.Now().Add(linkTTL)
			s.links[hash] = l
		}
		s.mu.Unlock()
		err := s.o.Mail(ctx, sup.Email, subject, body)
		if err == nil {
			s.stats.add("mails")
			return
		}
		s.stats.add("mail_failed")
		if errors.Is(err, ErrNotSent) {
			back(len(limits))
		}
		s.mu.Lock()
		delete(s.links, hash)
		v.done = false
		s.mu.Unlock()
	})
}

// letter is the email with the link. It names no address that the request
// carried: whoever typed the email chose that text, not its owner.
func letter(lang, link string) (subject, body string) {
	if lang == "it" {
		return "Il tuo badge di OpenTodo", "Ciao,\n\ngrazie per aver sostenuto OpenTodo. Il tuo badge ti aspetta qui:\n\n" + link +
			"\n\nIl link funziona una volta sola, per 30 minuti. Se non l'hai chiesto tu, ignora questa email: senza il link nessuno ottiene niente.\n"
	}
	return "Your OpenTodo badge", "Hello,\n\nthank you for supporting OpenTodo. Your badge is waiting here:\n\n" + link +
		"\n\nThe link works once, for 30 minutes. If you did not ask for it, ignore this email: without the link nobody gets anything.\n"
}

// openLink exchanges an emailed link for the key, once, when the person
// presses the button; opening the page alone spends nothing.
func (s *Service) openLink(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Link string `json:"link"`
	}
	if json.NewDecoder(r.Body).Decode(&in) != nil {
		fail(w, http.StatusBadRequest, "invalid_input")
		return
	}
	// No limit of its own: a link has 256 random bits, and a shared count is
	// something a flood could fill.
	hash := sha256.Sum256([]byte(in.Link))
	s.mu.Lock()
	l, ok := s.links[hash]
	delete(s.links, hash)
	s.mu.Unlock()
	if !ok || !s.o.Now().Before(l.expires) {
		fail(w, http.StatusGone, "link_used")
		return
	}
	key, err := supporter.Sign(s.o.Key, l.badge)
	if err != nil {
		s.stats.add("sign_failed")
		fail(w, http.StatusInternalServerError, "internal")
		return
	}
	s.stats.add("keys_email")
	reply(w, http.StatusOK, map[string]string{"key": key, "from": l.from})
}

// PublicKey is the key that belongs in internal/supporter/public-keys.json.
func PublicKey(k ed25519.PrivateKey) string {
	pub, _ := k.Public().(ed25519.PublicKey)
	return base64.RawURLEncoding.EncodeToString(pub)
}

// Counters returns the counts since the last call, without anything personal.
func (s *Service) Counters() string { return s.stats.flush() }
