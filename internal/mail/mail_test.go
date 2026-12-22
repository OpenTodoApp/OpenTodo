package mail

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"mime"
	"mime/quotedprintable"
	"net"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"
	"unsafe"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/config"
	"github.com/OpenTodoApp/opentodo/internal/mail/smtptest"
	"github.com/OpenTodoApp/opentodo/internal/settings"
	"github.com/OpenTodoApp/opentodo/internal/store/storetest"
)

func newService(t *testing.T, env config.SMTPConfig, tr Sender) (*Service, *sql.DB, string) {
	t.Helper()
	dir := t.TempDir()
	db, err := storetest.OpenDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return New(settings.New(db), dir, Options{Env: env, Audit: audit.New(db, nil), Transport: tr}), db, dir
}

func TestSaveAndConfig(t *testing.T) {
	s, db, dir := newService(t, config.SMTPConfig{}, nil)
	ctx := context.Background()
	if s.Enabled(ctx) {
		t.Fatal("enabled without configuration")
	}
	changes, err := s.Save(ctx, Update{Host: new("smtp.example.com"), Port: new(587), Security: new("starttls"),
		User: new("todo"), Password: new("hunter2"), From: new("OpenTodo <todo@example.com>")})
	if err != nil {
		t.Fatal(err)
	}
	keys := map[string]Change{}
	for _, c := range changes {
		keys[c.Key] = c
	}
	if len(keys) != 6 || keys[KeyPassword].To != "set" || keys[KeyPassword].From != "" {
		t.Fatalf("changes = %+v", changes)
	}
	c, _ := s.Config(ctx)
	if !c.Enabled() || c.Password != "hunter2" || c.ManagedBy["host"] != "settings" {
		t.Fatalf("config = %+v", c)
	}
	// The password never reaches the database; it lives under <data>/secrets.
	var n int
	db.QueryRow(`SELECT COUNT(*) FROM settings WHERE value LIKE '%hunter2%' OR key = ?`, KeyPassword).Scan(&n)
	if n != 0 {
		t.Fatal("password in the settings table")
	}
	if rel, _ := filepath.Rel(dir, s.SecretsPath()); !strings.HasPrefix(rel, settings.SecretsDir+string(filepath.Separator)) {
		t.Fatalf("secrets path %s", s.SecretsPath())
	}
	raw, _ := os.ReadFile(s.SecretsPath())
	if !strings.Contains(string(raw), "hunter2") {
		t.Fatal("password not in the secrets file")
	}
	// Removing the password is recorded as unset; then the username needs one.
	if _, err := s.Save(ctx, Update{Password: new("")}); err == nil {
		t.Fatal("username without password accepted")
	}
	changes, err = s.Save(ctx, Update{User: new(""), Password: new("")})
	if err != nil || len(changes) != 2 {
		t.Fatalf("unset = %+v %v", changes, err)
	}
	for _, ch := range changes {
		if ch.Key == KeyPassword && (ch.From != "set" || ch.To != "") {
			t.Fatalf("unset change = %+v", ch)
		}
	}
}

func TestSaveValidation(t *testing.T) {
	s, _, _ := newService(t, config.SMTPConfig{}, nil)
	ctx := context.Background()
	for _, tc := range []struct {
		u     Update
		field string
	}{
		{Update{Host: new("h"), From: new("a@b.c"), Port: new(70000)}, "port"},
		{Update{Host: new("h"), From: new("a@b.c"), Security: new("ssl")}, "security"},
		{Update{Host: new("h"), From: new("a@b.c, d@e.f")}, "from"},
		{Update{Host: new("h"), From: new("a@b.c"), User: new("u")}, "password"},
		{Update{Host: new("h"), From: new("a@b.c"), User: new("u"), Password: new("p"), Security: new("none")}, "security"},
		{Update{Host: new("h")}, "from"},
		{Update{Host: new("h:25"), From: new("a@b.c")}, "host"},
	} {
		_, err := s.Save(ctx, tc.u)
		var ie *InvalidError
		if !errors.As(err, &ie) || ie.Field != tc.field {
			t.Errorf("%+v: err = %v, want field %s", tc.u, err, tc.field)
		}
	}
	if c, _ := s.Config(ctx); c.Host != "" {
		t.Fatalf("stored after refusals: %+v", c)
	}
}

func TestEnvironmentWinsAndLocks(t *testing.T) {
	env := config.SMTPConfig{Host: "relay.internal", Port: 25, Security: "none", From: "todo@example.com"}
	s, _, _ := newService(t, env, nil)
	ctx := context.Background()
	c, _ := s.Config(ctx)
	if !c.Enabled() || c.ManagedBy["host"] != "env" || c.ManagedBy["from"] != "env" || c.ManagedBy["username"] != "settings" {
		t.Fatalf("config = %+v", c)
	}
	_, err := s.Save(ctx, Update{Host: new("other.example.com")})
	var me *ManagedError
	if !errors.As(err, &me) || me.Variable != "OPENTODO_SMTP_HOST" {
		t.Fatalf("err = %v", err)
	}
	// Sending the env value back unchanged is not a change.
	if ch, err := s.Save(ctx, Update{Host: new("relay.internal"), From: new("todo@example.com")}); err != nil || len(ch) != 0 {
		t.Fatalf("unchanged = %+v %v", ch, err)
	}
}

func TestTransportStages(t *testing.T) {
	ctx := context.Background()
	msg := []byte("Subject: hi\r\n\r\nbody\r\n")
	cfg := func(srv *smtptest.Server, sec, user, pass string) Config {
		return Config{Host: srv.Host, Port: srv.Port, Security: sec, User: user, Password: pass, From: "OpenTodo <todo@example.com>"}
	}
	t.Run("starttls with PLAIN", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{User: "u", Pass: "p"})
		tr := &Transport{RootCAs: srv.RootCAs()}
		if err := tr.Send(ctx, cfg(srv, "starttls", "u", "p"), "bob@example.com", msg); err != nil {
			t.Fatal(err)
		}
		m := srv.Messages()
		if len(m) != 1 || m[0].From != "todo@example.com" || m[0].To[0] != "bob@example.com" || !m[0].TLS || m[0].AuthUser != "u" {
			t.Fatalf("got %+v", m)
		}
	})
	t.Run("implicit tls with LOGIN only", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{ImplicitTLS: true, AuthMechs: []string{"LOGIN"}, User: "u", Pass: "p"})
		tr := &Transport{RootCAs: srv.RootCAs()}
		if err := tr.Send(ctx, cfg(srv, "tls", "u", "p"), "bob@example.com", msg); err != nil {
			t.Fatal(err)
		}
		if m := srv.Messages(); len(m) != 1 || m[0].AuthUser != "u" {
			t.Fatalf("got %+v", m)
		}
	})
	t.Run("no STARTTLS means no credentials", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{NoSTARTTLS: true})
		tr := &Transport{RootCAs: srv.RootCAs()}
		err := tr.Send(ctx, cfg(srv, "starttls", "u", "p"), "bob@example.com", msg)
		var se *SendError
		if !errors.As(err, &se) || se.Stage != StageTLS || !strings.Contains(se.Reply, "STARTTLS") {
			t.Fatalf("err = %v", err)
		}
		if srv.AuthWithoutTLS() != 0 || len(srv.Messages()) != 0 {
			t.Fatal("credentials or message sent without TLS")
		}
	})
	t.Run("untrusted certificate", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{})
		err := (&Transport{}).Send(ctx, cfg(srv, "starttls", "", ""), "bob@example.com", msg)
		var se *SendError
		if !errors.As(err, &se) || se.Stage != StageTLS {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("wrong password", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{User: "u", Pass: "p"})
		err := (&Transport{RootCAs: srv.RootCAs()}).Send(ctx, cfg(srv, "starttls", "u", "wrong"), "bob@example.com", msg)
		var se *SendError
		if !errors.As(err, &se) || se.Stage != StageAuth || !strings.HasPrefix(se.Reply, "535") {
			t.Fatalf("err = %v", err)
		}
		if len(srv.Messages()) != 0 {
			t.Fatal("message sent after a failed sign-in")
		}
	})
	t.Run("plaintext relay without credentials", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{NoSTARTTLS: true, NoAuth: true})
		if err := (&Transport{}).Send(ctx, cfg(srv, "none", "", ""), "bob@example.com", msg); err != nil {
			t.Fatal(err)
		}
		if m := srv.Messages(); len(m) != 1 || m[0].TLS {
			t.Fatalf("got %+v", m)
		}
	})
	t.Run("plaintext with credentials refused", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{NoSTARTTLS: true})
		err := (&Transport{}).Send(ctx, cfg(srv, "none", "u", "p"), "bob@example.com", msg)
		var se *SendError
		if !errors.As(err, &se) || srv.AuthWithoutTLS() != 0 {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("connection refused", func(t *testing.T) {
		ln, _ := net.Listen("tcp", "127.0.0.1:0")
		port := ln.Addr().(*net.TCPAddr).Port
		ln.Close()
		err := (&Transport{}).Send(ctx, Config{Host: "127.0.0.1", Port: port, Security: "starttls", From: "a@b.c"}, "x@y.z", msg)
		var se *SendError
		if !errors.As(err, &se) || se.Stage != StageConnect {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("silent server times out at connect", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{Silent: true})
		start := time.Now()
		err := (&Transport{Timeout: 300 * time.Millisecond}).Send(ctx, cfg(srv, "starttls", "", ""), "x@y.z", msg)
		var se *SendError
		if !errors.As(err, &se) || se.Stage != StageConnect || se.Reply != "timed out" {
			t.Fatalf("err = %v", err)
		}
		if time.Since(start) > 2*time.Second {
			t.Fatalf("took %v", time.Since(start))
		}
	})
}

func TestLangFrom(t *testing.T) {
	for h, want := range map[string]string{"de-CH, fr;q=0.8": "de", "ja": "en", "": "en", "ja, it;q=0.5": "it",
		"fr;q=0.3, pt-BR;q=0.9": "pt", "es;q=0, en": "en", "EN-gb": "en",
		"zh-CN": "zh", "zh-Hans": "zh", "zh": "zh", "zh-SG": "zh",
		"zh-TW": "en", "zh-HK": "en", "zh-Hant": "en", "zh-TW, zh-CN;q=0.8": "zh",
		"tr": "tr", "tr-TR": "tr", "uk": "uk", "uk-UA": "uk",
		// Regions, scripts and variants of a shipped language.
		"fr-CA": "fr", "pt-PT": "pt", "es-419": "es", "de-CH-1996": "de", "ja, de-AT;q=0.2": "de",
		"zh-MO": "en", "zh-Hant-CN": "en", "zh-Hans-TW": "zh", "zh-Latn": "en", "zh-yue": "en",
		// Only the same language counts: Catalan, Galician and Afrikaans are not Spanish or Dutch.
		"ca": "en", "ca, es;q=0.5": "es", "gl": "en", "af": "en",
		// Wildcards and unknown tags match nothing; the next preference does.
		"*": "en", "*, de": "de", "de;q=0, *": "en", "fr, *;q=0.5": "fr", "xx": "en", "x-klingon, de": "de",
		// Equal q values keep header order; a q above 1 is still the first choice.
		"de;q=0.1, en;q=0.1": "de", "it;q=1.5, de": "it",
		// q in any case (RFC 9110); other parameters, before or after q, are ignored.
		"de;Q=0.5, fr;q=0.6": "fr", "de; q = 0.5 , fr;q=0.6": "fr", "de;level=1": "de",
		"de;q=0.5;level=1, fr;q=0.4": "de", "fr;q=0.9;level=1,de;q=0.5": "fr", "fr;q=0.5;level=1, de": "de",
		// Malformed entries cost only themselves; a q that is not a number counts
		// as 1, and a tag is read by its primary subtag, as the web app does.
		"  ,  , it": "it", "!!, it": "it", ";q=0.5, it": "it", "de;q=abc, fr": "de", "de-,fr": "de", "de--DE, it": "de",
		// A long header still honours its entries.
		strings.Repeat("ja-JP-x-a, ", 400) + "de": "de", strings.Repeat("x-a-", 600) + "b, de": "de",
		// Underscores read as hyphens.
		"de_DE": "de", "zh_CN": "zh", "zh_TW": "en",
		// Chinese by script and region, the web app's isSimplifiedChineseTag
		// (localization spec): other Chinese languages and other zh tags are not zh.
		"cmn": "en", "cmn-Hans": "en", "zh-guoyu": "en", "zha": "en", "zhx": "en", "zh-min-nan": "en",
		"zh-Latn-CN": "en", "zh-cmn-Hans": "zh", "ZH-cmn-hans": "zh", "zh-cmn-Hant": "en", "zh-cmn": "en",
		"zh-u-nu-hanidec": "en", "zh-CN-u-nu-hanidec": "zh", "zh-US": "en",
		// Only two-letter codes name a language, as in the web app.
		"deu": "en", "ger": "en", "fre": "en", "deutsch": "en", "und-DE": "en", "pl-Cyrl": "pl"} {
		got := LangFrom(h)
		if got != want {
			t.Errorf("LangFrom(%q) = %s, want %s", h, got, want)
		}
		// The listed entry itself, never a string cut from the header.
		if i := slices.Index(Languages, got); i < 0 || unsafe.StringData(got) != unsafe.StringData(Languages[i]) {
			t.Errorf("LangFrom(%q) returned header text, not the Languages entry", h)
		}
	}
}

func TestTemplatesEveryKindAndLanguage(t *testing.T) {
	link := "https://todo.example.com/reset/otr_SECRET"
	for _, lang := range Languages {
		for _, kind := range Kinds {
			for _, existing := range []bool{false, true} {
				if existing && kind != KindVerifySignup {
					continue
				}
				m := Message{Kind: kind, To: "bob@example.com", Lang: lang, Origin: "https://todo.example.com",
					Vars: Vars{Link: link, Expiry: 24 * time.Hour, Inviter: "Alice", Role: "editor", Existing: existing,
						Routine: &RoutineVars{Name: "Friday digest", Subject: "This week", Text: "14 tasks done"},
						Request: &RequestVars{Title: "Printer shows error E04", Text: "Please restart it."}}}
				subj, body, err := Render(m, m.Origin)
				if err != nil {
					t.Fatalf("%s %s: %v", kind, lang, err)
				}
				if subj == "" || strings.Contains(subj, "{{") || strings.Contains(body, "{{") || !strings.Contains(body, "https://todo.example.com") {
					t.Fatalf("%s %s: %q / %q", kind, lang, subj, body)
				}
				withLink := kind != KindTest && kind != KindEmailChangeNotice && !existing
				if strings.Contains(body, "\n"+link+"\n") != withLink {
					t.Fatalf("%s %s: link on its own line = %v", kind, lang, !withLink)
				}
				// A request page's link does not expire (desk-forms D6); its
				// messages say so instead.
				lasting := kind == KindRequestReceived || kind == KindRequestReply || kind == KindRequestResolved
				if withLink && kind != KindDigest && kind != KindRoutine && !lasting && !strings.Contains(body, "24 ") {
					t.Fatalf("%s %s: no expiry: %q", kind, lang, body)
				}
				if kind == KindInvitation && !strings.Contains(body, "Alice") {
					t.Fatalf("%s %s: no inviter", kind, lang)
				}
			}
		}
	}
	// The German reset is in German and the link is unchanged.
	_, body, _ := Render(Message{Kind: KindPasswordReset, To: "a@b.c", Lang: LangFrom("de-CH, fr;q=0.8"), Vars: Vars{Link: link, Expiry: 24 * time.Hour}}, "https://todo.example.com")
	if !strings.Contains(body, "Passwort") || !strings.Contains(body, link) || !strings.Contains(body, "24 Stunden") {
		t.Fatalf("german reset: %q", body)
	}
	_, zhBody, _ := Render(Message{Kind: KindPasswordReset, To: "a@b.c", Lang: LangFrom("zh-CN"), Vars: Vars{Link: link, Expiry: 24 * time.Hour}}, "https://todo.example.com")
	if !strings.Contains(zhBody, "密码") || !strings.Contains(zhBody, link) || strings.Contains(zhBody, "password") {
		t.Fatalf("simplified chinese reset: %q", zhBody)
	}
	_, twBody, _ := Render(Message{Kind: KindPasswordReset, To: "a@b.c", Lang: LangFrom("zh-TW"), Vars: Vars{Link: link, Expiry: 24 * time.Hour}}, "https://todo.example.com")
	if !strings.Contains(twBody, "password") || !strings.Contains(twBody, link) {
		t.Fatalf("traditional chinese reset: %q", twBody)
	}
	if got := formatExpiry(7*24*time.Hour, "en"); got != "7 days" {
		t.Fatalf("7 days = %q", got)
	}
}

// The values a template can see are only the ones the design allows: no field
// of a transactional message could carry a task, project, label or comment.
// Only the weekly digest (stats-and-review) carries content, and only it may use
// the digest placeholders.
func TestTemplateVariablesCarryNoContent(t *testing.T) {
	var got []string
	ty := reflect.TypeFor[templateData]()
	for field := range ty.Fields() {
		got = append(got, field.Name)
	}
	if strings.Join(got, ",") != "Origin,Email,Link,Expiry,Inviter,Role,digest" {
		t.Fatalf("template variables changed: %v", got)
	}
	for _, k := range Kinds {
		request := k == KindRequestReceived || k == KindRequestReply || k == KindRequestResolved
		if carriesContent[k] != (k == KindDigest || k == KindRoutine || request) {
			t.Fatalf("%s carries content = %v", k, carriesContent[k])
		}
	}
	for name, text := range templates {
		if strings.HasPrefix(name, "digest.") {
			continue
		}
		for _, f := range digestPlaceholders {
			if strings.Contains(text, "{{."+f+"}}") {
				t.Fatalf("%s uses the digest placeholder %s", name, f)
			}
		}
	}
}

func TestAssemble(t *testing.T) {
	data, err := Assemble("OpenTodo <todo@example.com>", "bob@example.com", "Setze dein Passwort zurück", "Zeile mit Umlaut ä\nhttps://x.example/reset/otr_abc\n", "https://todo.example.com", time.Unix(0, 0))
	if err != nil {
		t.Fatal(err)
	}
	head, body, _ := strings.Cut(string(data), "\r\n\r\n")
	for _, h := range []string{"Auto-Submitted: auto-generated", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: quoted-printable", "@todo.example.com>", "MIME-Version: 1.0"} {
		if !strings.Contains(head, h) {
			t.Fatalf("missing %q in %s", h, head)
		}
	}
	dec := new(mime.WordDecoder)
	for l := range strings.SplitSeq(head, "\r\n") {
		if v, ok := strings.CutPrefix(l, "Subject: "); ok {
			if s, _ := dec.DecodeHeader(v); s != "Setze dein Passwort zurück" {
				t.Fatalf("subject %q", s)
			}
		}
	}
	plain, _ := io.ReadAll(quotedprintable.NewReader(strings.NewReader(body)))
	if !strings.Contains(string(plain), "Umlaut ä\r\nhttps://x.example/reset/otr_abc") {
		t.Fatalf("body %q", plain)
	}
	for _, bad := range []string{"bob@example.com\r\nBcc: eve@example.com", "x\nBcc: y"} {
		if _, err := Assemble("a@b.c", bad, "s", "b", "", time.Now()); !errors.Is(err, ErrHeader) {
			t.Fatalf("injection accepted: %v", err)
		}
		if _, err := Assemble("a@b.c", "b@c.d", bad, "b", "", time.Now()); !errors.Is(err, ErrHeader) {
			t.Fatalf("subject injection accepted: %v", err)
		}
	}
}

type fakeSender struct {
	err  error
	sent []string
}

func (f *fakeSender) Send(_ context.Context, _ Config, to string, data []byte) error {
	if f.err != nil {
		return f.err
	}
	f.sent = append(f.sent, to)
	return nil
}

type fakeE2EE map[string]bool

func (f fakeE2EE) Enabled(_ context.Context, id string) (bool, error) { return f[id], nil }

func auditRows(t *testing.T, db *sql.DB) []string {
	rows, err := db.Query(`SELECT name || ' ' || outcome || ' ' || details FROM audit_events ORDER BY rowid`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var s string
		rows.Scan(&s)
		out = append(out, s)
	}
	return out
}

func TestSendLimitsAuditAndEncryption(t *testing.T) {
	fs := &fakeSender{}
	s, db, _ := newService(t, config.SMTPConfig{}, fs)
	ctx := context.Background()
	m := Message{Kind: KindPasswordReset, To: "bob@example.com", Origin: "https://todo.example.com", Vars: Vars{Link: "https://todo.example.com/reset/otr_SECRET", Expiry: time.Hour}}
	if err := s.Send(ctx, m); !errors.Is(err, ErrDisabled) {
		t.Fatalf("unconfigured = %v", err)
	}
	if _, err := s.Save(ctx, Update{Host: new("smtp.example.com"), From: new("todo@example.com")}); err != nil {
		t.Fatal(err)
	}
	for range 5 {
		if err := s.Send(ctx, m); err != nil {
			t.Fatal(err)
		}
	}
	if err := s.Send(ctx, m); !errors.Is(err, ErrRateLimited) || len(fs.sent) != 5 {
		t.Fatalf("sixth = %v, sent %d", err, len(fs.sent))
	}
	// Another kind to the same address has its own window.
	if err := s.Send(ctx, Message{Kind: KindVerifySignup, To: "BOB@example.com", Vars: Vars{Link: "x", Expiry: time.Hour}}); err != nil {
		t.Fatal(err)
	}
	fs.err = &SendError{Stage: StageAuth, Reply: "535 no"}
	if err := s.Send(ctx, Message{Kind: KindInvitation, To: "carol@example.com", Vars: Vars{Link: "x", Expiry: time.Hour, Inviter: "A"}}); err == nil {
		t.Fatal("failure not returned")
	}
	rows := auditRows(t, db)
	joined := strings.Join(rows, "\n")
	if strings.Contains(joined, "otr_SECRET") {
		t.Fatal("the link reached the audit log")
	}
	if !strings.Contains(rows[5], "email.failed failure") || !strings.Contains(rows[5], `"reason":"rate_limited"`) || !strings.Contains(rows[7], `"reason":"auth"`) {
		t.Fatalf("audit = %v", rows)
	}
	// A content-bearing kind is refused for an encrypted account.
	carriesContent["digest_test"] = true
	defer delete(carriesContent, "digest_test")
	s.e2ee = fakeE2EE{"u1": true}
	fs.err = nil
	if err := s.Send(ctx, Message{Kind: "digest_test", To: "e@example.com", UserID: "u1"}); !errors.Is(err, ErrEncrypted) || len(fs.sent) != 6 {
		t.Fatalf("encrypted = %v", err)
	}
	if rows := auditRows(t, db); !strings.Contains(rows[len(rows)-1], "encrypted_account") {
		t.Fatalf("audit = %v", rows)
	}
}

func TestServerWideLimit(t *testing.T) {
	now := time.Unix(1_000_000, 0)
	l := NewLimiter(func() time.Time { return now })
	for i := range ServerLimit {
		if !l.Allow(KindInvitation, strings.Repeat("a", i+1)+"@example.com") {
			t.Fatalf("refused at %d", i)
		}
	}
	if l.Allow(KindInvitation, "new@example.com") {
		t.Fatal("101st allowed")
	}
	now = now.Add(LimitWindow + time.Second)
	if !l.Allow(KindInvitation, "new@example.com") {
		t.Fatal("window did not slide")
	}
}

func digestSample() *DigestVars {
	return &DigestVars{
		WeekStart: "2026-10-12", WeekEnd: "2026-10-18", Completed: 12, Created: 9, Late: 2, Slipped: 3,
		Overdue:    []DigestItem{{Title: "Renew passport", Due: "2026-10-20", Project: ""}, {Title: "File taxes\nnow", Due: "2026-10-21", Project: "Taxes"}},
		Ahead:      []DigestItem{{Title: "Dentist", Due: "2026-10-23", Project: "Health"}},
		AheadMore:  3,
		Idle:       []string{"Garage"},
		LastReview: "2026-10-16",
	}
}

// TestDigestGolden (stats-and-review, task 4.2): the digest in each language,
// compared with testdata/digest.<lang>.golden (UPDATE_GOLDEN=1 rewrites them).
func TestDigestGolden(t *testing.T) {
	for _, lang := range Languages {
		m := Message{Kind: KindDigest, To: "ana@example.com", Lang: lang, Origin: "https://todo.example.com",
			Vars: Vars{Link: "https://todo.example.com/review", Digest: digestSample()}}
		subj, body, err := Render(m, m.Origin)
		if err != nil {
			t.Fatal(err)
		}
		got := subj + "\n\n" + body
		path := "testdata/digest." + lang + ".golden"
		if os.Getenv("UPDATE_GOLDEN") != "" {
			if err := os.MkdirAll("testdata", 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(path, []byte(got), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		want, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		if got != string(want) {
			t.Fatalf("%s digest differs from %s:\n%s", lang, path, got)
		}
		if strings.Contains(subj, "Renew") || !strings.Contains(subj, "12") {
			t.Fatalf("%s subject = %q", lang, subj)
		}
	}
	_, body, _ := Render(Message{Kind: KindDigest, Lang: "de", Vars: Vars{Digest: &DigestVars{WeekStart: "2026-10-23", WeekEnd: "2026-10-23"}}}, "")
	if !strings.Contains(body, "Fr. 23. Okt.") || !strings.Contains(body, "Nichts.") || !strings.Contains(body, "noch nie") {
		t.Fatalf("german empty digest: %q", body)
	}
}

// TestDigestWordsForLateTasks (page-rhythm, email-digest "Digest words for tasks that
// are late"): the section of open tasks due before the send day is "Still open from
// earlier" in every language, and no rendering uses "overdue" or its translation.
// The measurements keep their words ("Completed late" and its translations).
func TestDigestWordsForLateTasks(t *testing.T) {
	heading := map[string]string{
		"en": "Still open from earlier", "de": "Noch offen von früher", "fr": "Encore ouvertes d'avant",
		"es": "Siguen abiertas de antes", "it": "Ancora aperte da prima", "pt": "Ainda abertas de antes",
		"zh": "更早仍未完成", "nl": "Nog open van eerder", "tr": "Önceden açık kalanlar", "pl": "Nadal otwarte z wcześniej",
		"uk": "Все ще відкрито з давнішого",
	}
	// The old headings, matched as whole lines where the word also names a measurement.
	old := map[string]*regexp.Regexp{
		"en": regexp.MustCompile(`(?i)overdue`), "de": regexp.MustCompile(`(?i)überfällig`), "fr": regexp.MustCompile(`(?m)^En retard$`),
		"es": regexp.MustCompile(`(?i)vencid`), "it": regexp.MustCompile(`(?m)^In ritardo$`), "pt": regexp.MustCompile(`(?m)^Atrasadas$`),
		"zh": regexp.MustCompile(`逾期`), "nl": regexp.MustCompile(`(?i)achterstallig|verlopen|(?m)^Te laat$`),
		"tr": regexp.MustCompile(`(?i)gecikmi|vadesi geçmiş`),
		"pl": regexp.MustCompile(`(?i)zaległ|przetermin`),
		"uk": regexp.MustCompile(`(?m)^Простроченіpackage mail

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"mime"
	"mime/quotedprintable"
	"net"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"
	"unsafe"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/config"
	"github.com/OpenTodoApp/opentodo/internal/mail/smtptest"
	"github.com/OpenTodoApp/opentodo/internal/settings"
	"github.com/OpenTodoApp/opentodo/internal/store/storetest"
)

func newService(t *testing.T, env config.SMTPConfig, tr Sender) (*Service, *sql.DB, string) {
	t.Helper()
	dir := t.TempDir()
	db, err := storetest.OpenDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return New(settings.New(db), dir, Options{Env: env, Audit: audit.New(db, nil), Transport: tr}), db, dir
}

func TestSaveAndConfig(t *testing.T) {
	s, db, dir := newService(t, config.SMTPConfig{}, nil)
	ctx := context.Background()
	if s.Enabled(ctx) {
		t.Fatal("enabled without configuration")
	}
	changes, err := s.Save(ctx, Update{Host: new("smtp.example.com"), Port: new(587), Security: new("starttls"),
		User: new("todo"), Password: new("hunter2"), From: new("OpenTodo <todo@example.com>")})
	if err != nil {
		t.Fatal(err)
	}
	keys := map[string]Change{}
	for _, c := range changes {
		keys[c.Key] = c
	}
	if len(keys) != 6 || keys[KeyPassword].To != "set" || keys[KeyPassword].From != "" {
		t.Fatalf("changes = %+v", changes)
	}
	c, _ := s.Config(ctx)
	if !c.Enabled() || c.Password != "hunter2" || c.ManagedBy["host"] != "settings" {
		t.Fatalf("config = %+v", c)
	}
	// The password never reaches the database; it lives under <data>/secrets.
	var n int
	db.QueryRow(`SELECT COUNT(*) FROM settings WHERE value LIKE '%hunter2%' OR key = ?`, KeyPassword).Scan(&n)
	if n != 0 {
		t.Fatal("password in the settings table")
	}
	if rel, _ := filepath.Rel(dir, s.SecretsPath()); !strings.HasPrefix(rel, settings.SecretsDir+string(filepath.Separator)) {
		t.Fatalf("secrets path %s", s.SecretsPath())
	}
	raw, _ := os.ReadFile(s.SecretsPath())
	if !strings.Contains(string(raw), "hunter2") {
		t.Fatal("password not in the secrets file")
	}
	// Removing the password is recorded as unset; then the username needs one.
	if _, err := s.Save(ctx, Update{Password: new("")}); err == nil {
		t.Fatal("username without password accepted")
	}
	changes, err = s.Save(ctx, Update{User: new(""), Password: new("")})
	if err != nil || len(changes) != 2 {
		t.Fatalf("unset = %+v %v", changes, err)
	}
	for _, ch := range changes {
		if ch.Key == KeyPassword && (ch.From != "set" || ch.To != "") {
			t.Fatalf("unset change = %+v", ch)
		}
	}
}

func TestSaveValidation(t *testing.T) {
	s, _, _ := newService(t, config.SMTPConfig{}, nil)
	ctx := context.Background()
	for _, tc := range []struct {
		u     Update
		field string
	}{
		{Update{Host: new("h"), From: new("a@b.c"), Port: new(70000)}, "port"},
		{Update{Host: new("h"), From: new("a@b.c"), Security: new("ssl")}, "security"},
		{Update{Host: new("h"), From: new("a@b.c, d@e.f")}, "from"},
		{Update{Host: new("h"), From: new("a@b.c"), User: new("u")}, "password"},
		{Update{Host: new("h"), From: new("a@b.c"), User: new("u"), Password: new("p"), Security: new("none")}, "security"},
		{Update{Host: new("h")}, "from"},
		{Update{Host: new("h:25"), From: new("a@b.c")}, "host"},
	} {
		_, err := s.Save(ctx, tc.u)
		var ie *InvalidError
		if !errors.As(err, &ie) || ie.Field != tc.field {
			t.Errorf("%+v: err = %v, want field %s", tc.u, err, tc.field)
		}
	}
	if c, _ := s.Config(ctx); c.Host != "" {
		t.Fatalf("stored after refusals: %+v", c)
	}
}

func TestEnvironmentWinsAndLocks(t *testing.T) {
	env := config.SMTPConfig{Host: "relay.internal", Port: 25, Security: "none", From: "todo@example.com"}
	s, _, _ := newService(t, env, nil)
	ctx := context.Background()
	c, _ := s.Config(ctx)
	if !c.Enabled() || c.ManagedBy["host"] != "env" || c.ManagedBy["from"] != "env" || c.ManagedBy["username"] != "settings" {
		t.Fatalf("config = %+v", c)
	}
	_, err := s.Save(ctx, Update{Host: new("other.example.com")})
	var me *ManagedError
	if !errors.As(err, &me) || me.Variable != "OPENTODO_SMTP_HOST" {
		t.Fatalf("err = %v", err)
	}
	// Sending the env value back unchanged is not a change.
	if ch, err := s.Save(ctx, Update{Host: new("relay.internal"), From: new("todo@example.com")}); err != nil || len(ch) != 0 {
		t.Fatalf("unchanged = %+v %v", ch, err)
	}
}

func TestTransportStages(t *testing.T) {
	ctx := context.Background()
	msg := []byte("Subject: hi\r\n\r\nbody\r\n")
	cfg := func(srv *smtptest.Server, sec, user, pass string) Config {
		return Config{Host: srv.Host, Port: srv.Port, Security: sec, User: user, Password: pass, From: "OpenTodo <todo@example.com>"}
	}
	t.Run("starttls with PLAIN", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{User: "u", Pass: "p"})
		tr := &Transport{RootCAs: srv.RootCAs()}
		if err := tr.Send(ctx, cfg(srv, "starttls", "u", "p"), "bob@example.com", msg); err != nil {
			t.Fatal(err)
		}
		m := srv.Messages()
		if len(m) != 1 || m[0].From != "todo@example.com" || m[0].To[0] != "bob@example.com" || !m[0].TLS || m[0].AuthUser != "u" {
			t.Fatalf("got %+v", m)
		}
	})
	t.Run("implicit tls with LOGIN only", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{ImplicitTLS: true, AuthMechs: []string{"LOGIN"}, User: "u", Pass: "p"})
		tr := &Transport{RootCAs: srv.RootCAs()}
		if err := tr.Send(ctx, cfg(srv, "tls", "u", "p"), "bob@example.com", msg); err != nil {
			t.Fatal(err)
		}
		if m := srv.Messages(); len(m) != 1 || m[0].AuthUser != "u" {
			t.Fatalf("got %+v", m)
		}
	})
	t.Run("no STARTTLS means no credentials", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{NoSTARTTLS: true})
		tr := &Transport{RootCAs: srv.RootCAs()}
		err := tr.Send(ctx, cfg(srv, "starttls", "u", "p"), "bob@example.com", msg)
		var se *SendError
		if !errors.As(err, &se) || se.Stage != StageTLS || !strings.Contains(se.Reply, "STARTTLS") {
			t.Fatalf("err = %v", err)
		}
		if srv.AuthWithoutTLS() != 0 || len(srv.Messages()) != 0 {
			t.Fatal("credentials or message sent without TLS")
		}
	})
	t.Run("untrusted certificate", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{})
		err := (&Transport{}).Send(ctx, cfg(srv, "starttls", "", ""), "bob@example.com", msg)
		var se *SendError
		if !errors.As(err, &se) || se.Stage != StageTLS {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("wrong password", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{User: "u", Pass: "p"})
		err := (&Transport{RootCAs: srv.RootCAs()}).Send(ctx, cfg(srv, "starttls", "u", "wrong"), "bob@example.com", msg)
		var se *SendError
		if !errors.As(err, &se) || se.Stage != StageAuth || !strings.HasPrefix(se.Reply, "535") {
			t.Fatalf("err = %v", err)
		}
		if len(srv.Messages()) != 0 {
			t.Fatal("message sent after a failed sign-in")
		}
	})
	t.Run("plaintext relay without credentials", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{NoSTARTTLS: true, NoAuth: true})
		if err := (&Transport{}).Send(ctx, cfg(srv, "none", "", ""), "bob@example.com", msg); err != nil {
			t.Fatal(err)
		}
		if m := srv.Messages(); len(m) != 1 || m[0].TLS {
			t.Fatalf("got %+v", m)
		}
	})
	t.Run("plaintext with credentials refused", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{NoSTARTTLS: true})
		err := (&Transport{}).Send(ctx, cfg(srv, "none", "u", "p"), "bob@example.com", msg)
		var se *SendError
		if !errors.As(err, &se) || srv.AuthWithoutTLS() != 0 {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("connection refused", func(t *testing.T) {
		ln, _ := net.Listen("tcp", "127.0.0.1:0")
		port := ln.Addr().(*net.TCPAddr).Port
		ln.Close()
		err := (&Transport{}).Send(ctx, Config{Host: "127.0.0.1", Port: port, Security: "starttls", From: "a@b.c"}, "x@y.z", msg)
		var se *SendError
		if !errors.As(err, &se) || se.Stage != StageConnect {
			t.Fatalf("err = %v", err)
		}
	})
	t.Run("silent server times out at connect", func(t *testing.T) {
		srv := smtptest.New(t, smtptest.Options{Silent: true})
		start := time.Now()
		err := (&Transport{Timeout: 300 * time.Millisecond}).Send(ctx, cfg(srv, "starttls", "", ""), "x@y.z", msg)
		var se *SendError
		if !errors.As(err, &se) || se.Stage != StageConnect || se.Reply != "timed out" {
			t.Fatalf("err = %v", err)
		}
		if time.Since(start) > 2*time.Second {
			t.Fatalf("took %v", time.Since(start))
		}
	})
}

func TestLangFrom(t *testing.T) {
	for h, want := range map[string]string{"de-CH, fr;q=0.8": "de", "ja": "en", "": "en", "ja, it;q=0.5": "it",
		"fr;q=0.3, pt-BR;q=0.9": "pt", "es;q=0, en": "en", "EN-gb": "en",
		"zh-CN": "zh", "zh-Hans": "zh", "zh": "zh", "zh-SG": "zh",
		"zh-TW": "en", "zh-HK": "en", "zh-Hant": "en", "zh-TW, zh-CN;q=0.8": "zh",
		"tr": "tr", "tr-TR": "tr", "uk": "uk", "uk-UA": "uk",
		// Regions, scripts and variants of a shipped language.
		"fr-CA": "fr", "pt-PT": "pt", "es-419": "es", "de-CH-1996": "de", "ja, de-AT;q=0.2": "de",
		"zh-MO": "en", "zh-Hant-CN": "en", "zh-Hans-TW": "zh", "zh-Latn": "en", "zh-yue": "en",
		// Only the same language counts: Catalan, Galician and Afrikaans are not Spanish or Dutch.
		"ca": "en", "ca, es;q=0.5": "es", "gl": "en", "af": "en",
		// Wildcards and unknown tags match nothing; the next preference does.
		"*": "en", "*, de": "de", "de;q=0, *": "en", "fr, *;q=0.5": "fr", "xx": "en", "x-klingon, de": "de",
		// Equal q values keep header order; a q above 1 is still the first choice.
		"de;q=0.1, en;q=0.1": "de", "it;q=1.5, de": "it",
		// q in any case (RFC 9110); other parameters, before or after q, are ignored.
		"de;Q=0.5, fr;q=0.6": "fr", "de; q = 0.5 , fr;q=0.6": "fr", "de;level=1": "de",
		"de;q=0.5;level=1, fr;q=0.4": "de", "fr;q=0.9;level=1,de;q=0.5": "fr", "fr;q=0.5;level=1, de": "de",
		// Malformed entries cost only themselves; a q that is not a number counts
		// as 1, and a tag is read by its primary subtag, as the web app does.
		"  ,  , it": "it", "!!, it": "it", ";q=0.5, it": "it", "de;q=abc, fr": "de", "de-,fr": "de", "de--DE, it": "de",
		// A long header still honours its entries.
		strings.Repeat("ja-JP-x-a, ", 400) + "de": "de", strings.Repeat("x-a-", 600) + "b, de": "de",
		// Underscores read as hyphens.
		"de_DE": "de", "zh_CN": "zh", "zh_TW": "en",
		// Chinese by script and region, the web app's isSimplifiedChineseTag
		// (localization spec): other Chinese languages and other zh tags are not zh.
		"cmn": "en", "cmn-Hans": "en", "zh-guoyu": "en", "zha": "en", "zhx": "en", "zh-min-nan": "en",
		"zh-Latn-CN": "en", "zh-cmn-Hans": "zh", "ZH-cmn-hans": "zh", "zh-cmn-Hant": "en", "zh-cmn": "en",
		"zh-u-nu-hanidec": "en", "zh-CN-u-nu-hanidec": "zh", "zh-US": "en",
		// Only two-letter codes name a language, as in the web app.
		"deu": "en", "ger": "en", "fre": "en", "deutsch": "en", "und-DE": "en", "pl-Cyrl": "pl"} {
		got := LangFrom(h)
		if got != want {
			t.Errorf("LangFrom(%q) = %s, want %s", h, got, want)
		}
		// The listed entry itself, never a string cut from the header.
		if i := slices.Index(Languages, got); i < 0 || unsafe.StringData(got) != unsafe.StringData(Languages[i]) {
			t.Errorf("LangFrom(%q) returned header text, not the Languages entry", h)
		}
	}
}

func TestTemplatesEveryKindAndLanguage(t *testing.T) {
	link := "https://todo.example.com/reset/otr_SECRET"
	for _, lang := range Languages {
		for _, kind := range Kinds {
			for _, existing := range []bool{false, true} {
				if existing && kind != KindVerifySignup {
					continue
				}
				m := Message{Kind: kind, To: "bob@example.com", Lang: lang, Origin: "https://todo.example.com",
					Vars: Vars{Link: link, Expiry: 24 * time.Hour, Inviter: "Alice", Role: "editor", Existing: existing,
						Routine: &RoutineVars{Name: "Friday digest", Subject: "This week", Text: "14 tasks done"},
						Request: &RequestVars{Title: "Printer shows error E04", Text: "Please restart it."}}}
				subj, body, err := Render(m, m.Origin)
				if err != nil {
					t.Fatalf("%s %s: %v", kind, lang, err)
				}
				if subj == "" || strings.Contains(subj, "{{") || strings.Contains(body, "{{") || !strings.Contains(body, "https://todo.example.com") {
					t.Fatalf("%s %s: %q / %q", kind, lang, subj, body)
				}
				withLink := kind != KindTest && kind != KindEmailChangeNotice && !existing
				if strings.Contains(body, "\n"+link+"\n") != withLink {
					t.Fatalf("%s %s: link on its own line = %v", kind, lang, !withLink)
				}
				// A request page's link does not expire (desk-forms D6); its
				// messages say so instead.
				lasting := kind == KindRequestReceived || kind == KindRequestReply || kind == KindRequestResolved
				if withLink && kind != KindDigest && kind != KindRoutine && !lasting && !strings.Contains(body, "24 ") {
					t.Fatalf("%s %s: no expiry: %q", kind, lang, body)
				}
				if kind == KindInvitation && !strings.Contains(body, "Alice") {
					t.Fatalf("%s %s: no inviter", kind, lang)
				}
			}
		}
	}
	// The German reset is in German and the link is unchanged.
	_, body, _ := Render(Message{Kind: KindPasswordReset, To: "a@b.c", Lang: LangFrom("de-CH, fr;q=0.8"), Vars: Vars{Link: link, Expiry: 24 * time.Hour}}, "https://todo.example.com")
	if !strings.Contains(body, "Passwort") || !strings.Contains(body, link) || !strings.Contains(body, "24 Stunden") {
		t.Fatalf("german reset: %q", body)
	}
	_, zhBody, _ := Render(Message{Kind: KindPasswordReset, To: "a@b.c", Lang: LangFrom("zh-CN"), Vars: Vars{Link: link, Expiry: 24 * time.Hour}}, "https://todo.example.com")
	if !strings.Contains(zhBody, "密码") || !strings.Contains(zhBody, link) || strings.Contains(zhBody, "password") {
		t.Fatalf("simplified chinese reset: %q", zhBody)
	}
	_, twBody, _ := Render(Message{Kind: KindPasswordReset, To: "a@b.c", Lang: LangFrom("zh-TW"), Vars: Vars{Link: link, Expiry: 24 * time.Hour}}, "https://todo.example.com")
	if !strings.Contains(twBody, "password") || !strings.Contains(twBody, link) {
		t.Fatalf("traditional chinese reset: %q", twBody)
	}
	if got := formatExpiry(7*24*time.Hour, "en"); got != "7 days" {
		t.Fatalf("7 days = %q", got)
	}
}

// The values a template can see are only the ones the design allows: no field
// of a transactional message could carry a task, project, label or comment.
// Only the weekly digest (stats-and-review) carries content, and only it may use
// the digest placeholders.
func TestTemplateVariablesCarryNoContent(t *testing.T) {
	var got []string
	ty := reflect.TypeFor[templateData]()
	for field := range ty.Fields() {
		got = append(got, field.Name)
	}
	if strings.Join(got, ",") != "Origin,Email,Link,Expiry,Inviter,Role,digest" {
		t.Fatalf("template variables changed: %v", got)
	}
	for _, k := range Kinds {
		request := k == KindRequestReceived || k == KindRequestReply || k == KindRequestResolved
		if carriesContent[k] != (k == KindDigest || k == KindRoutine || request) {
			t.Fatalf("%s carries content = %v", k, carriesContent[k])
		}
	}
	for name, text := range templates {
		if strings.HasPrefix(name, "digest.") {
			continue
		}
		for _, f := range digestPlaceholders {
			if strings.Contains(text, "{{."+f+"}}") {
				t.Fatalf("%s uses the digest placeholder %s", name, f)
			}
		}
	}
}

func TestAssemble(t *testing.T) {
	data, err := Assemble("OpenTodo <todo@example.com>", "bob@example.com", "Setze dein Passwort zurück", "Zeile mit Umlaut ä\nhttps://x.example/reset/otr_abc\n", "https://todo.example.com", time.Unix(0, 0))
	if err != nil {
		t.Fatal(err)
	}
	head, body, _ := strings.Cut(string(data), "\r\n\r\n")
	for _, h := range []string{"Auto-Submitted: auto-generated", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: quoted-printable", "@todo.example.com>", "MIME-Version: 1.0"} {
		if !strings.Contains(head, h) {
			t.Fatalf("missing %q in %s", h, head)
		}
	}
	dec := new(mime.WordDecoder)
	for l := range strings.SplitSeq(head, "\r\n") {
		if v, ok := strings.CutPrefix(l, "Subject: "); ok {
			if s, _ := dec.DecodeHeader(v); s != "Setze dein Passwort zurück" {
				t.Fatalf("subject %q", s)
			}
		}
	}
	plain, _ := io.ReadAll(quotedprintable.NewReader(strings.NewReader(body)))
	if !strings.Contains(string(plain), "Umlaut ä\r\nhttps://x.example/reset/otr_abc") {
		t.Fatalf("body %q", plain)
	}
	for _, bad := range []string{"bob@example.com\r\nBcc: eve@example.com", "x\nBcc: y"} {
		if _, err := Assemble("a@b.c", bad, "s", "b", "", time.Now()); !errors.Is(err, ErrHeader) {
			t.Fatalf("injection accepted: %v", err)
		}
		if _, err := Assemble("a@b.c", "b@c.d", bad, "b", "", time.Now()); !errors.Is(err, ErrHeader) {
			t.Fatalf("subject injection accepted: %v", err)
		}
	}
}

type fakeSender struct {
	err  error
	sent []string
}

func (f *fakeSender) Send(_ context.Context, _ Config, to string, data []byte) error {
	if f.err != nil {
		return f.err
	}
	f.sent = append(f.sent, to)
	return nil
}

type fakeE2EE map[string]bool

func (f fakeE2EE) Enabled(_ context.Context, id string) (bool, error) { return f[id], nil }

func auditRows(t *testing.T, db *sql.DB) []string {
	rows, err := db.Query(`SELECT name || ' ' || outcome || ' ' || details FROM audit_events ORDER BY rowid`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var s string
		rows.Scan(&s)
		out = append(out, s)
	}
	return out
}

func TestSendLimitsAuditAndEncryption(t *testing.T) {
	fs := &fakeSender{}
	s, db, _ := newService(t, config.SMTPConfig{}, fs)
	ctx := context.Background()
	m := Message{Kind: KindPasswordReset, To: "bob@example.com", Origin: "https://todo.example.com", Vars: Vars{Link: "https://todo.example.com/reset/otr_SECRET", Expiry: time.Hour}}
	if err := s.Send(ctx, m); !errors.Is(err, ErrDisabled) {
		t.Fatalf("unconfigured = %v", err)
	}
	if _, err := s.Save(ctx, Update{Host: new("smtp.example.com"), From: new("todo@example.com")}); err != nil {
		t.Fatal(err)
	}
	for range 5 {
		if err := s.Send(ctx, m); err != nil {
			t.Fatal(err)
		}
	}
	if err := s.Send(ctx, m); !errors.Is(err, ErrRateLimited) || len(fs.sent) != 5 {
		t.Fatalf("sixth = %v, sent %d", err, len(fs.sent))
	}
	// Another kind to the same address has its own window.
	if err := s.Send(ctx, Message{Kind: KindVerifySignup, To: "BOB@example.com", Vars: Vars{Link: "x", Expiry: time.Hour}}); err != nil {
		t.Fatal(err)
	}
	fs.err = &SendError{Stage: StageAuth, Reply: "535 no"}
	if err := s.Send(ctx, Message{Kind: KindInvitation, To: "carol@example.com", Vars: Vars{Link: "x", Expiry: time.Hour, Inviter: "A"}}); err == nil {
		t.Fatal("failure not returned")
	}
	rows := auditRows(t, db)
	joined := strings.Join(rows, "\n")
	if strings.Contains(joined, "otr_SECRET") {
		t.Fatal("the link reached the audit log")
	}
	if !strings.Contains(rows[5], "email.failed failure") || !strings.Contains(rows[5], `"reason":"rate_limited"`) || !strings.Contains(rows[7], `"reason":"auth"`) {
		t.Fatalf("audit = %v", rows)
	}
	// A content-bearing kind is refused for an encrypted account.
	carriesContent["digest_test"] = true
	defer delete(carriesContent, "digest_test")
	s.e2ee = fakeE2EE{"u1": true}
	fs.err = nil
	if err := s.Send(ctx, Message{Kind: "digest_test", To: "e@example.com", UserID: "u1"}); !errors.Is(err, ErrEncrypted) || len(fs.sent) != 6 {
		t.Fatalf("encrypted = %v", err)
	}
	if rows := auditRows(t, db); !strings.Contains(rows[len(rows)-1], "encrypted_account") {
		t.Fatalf("audit = %v", rows)
	}
}

func TestServerWideLimit(t *testing.T) {
	now := time.Unix(1_000_000, 0)
	l := NewLimiter(func() time.Time { return now })
	for i := range ServerLimit {
		if !l.Allow(KindInvitation, strings.Repeat("a", i+1)+"@example.com") {
			t.Fatalf("refused at %d", i)
		}
	}
	if l.Allow(KindInvitation, "new@example.com") {
		t.Fatal("101st allowed")
	}
	now = now.Add(LimitWindow + time.Second)
	if !l.Allow(KindInvitation, "new@example.com") {
		t.Fatal("window did not slide")
	}
}

func digestSample() *DigestVars {
	return &DigestVars{
		WeekStart: "2026-10-12", WeekEnd: "2026-10-18", Completed: 12, Created: 9, Late: 2, Slipped: 3,
		Overdue:    []DigestItem{{Title: "Renew passport", Due: "2026-10-20", Project: ""}, {Title: "File taxes\nnow", Due: "2026-10-21", Project: "Taxes"}},
		Ahead:      []DigestItem{{Title: "Dentist", Due: "2026-10-23", Project: "Health"}},
		AheadMore:  3,
		Idle:       []string{"Garage"},
		LastReview: "2026-10-16",
	}
}

// TestDigestGolden (stats-and-review, task 4.2): the digest in each language,
// compared with testdata/digest.<lang>.golden (UPDATE_GOLDEN=1 rewrites them).
func TestDigestGolden(t *testing.T) {
	for _, lang := range Languages {
		m := Message{Kind: KindDigest, To: "ana@example.com", Lang: lang, Origin: "https://todo.example.com",
			Vars: Vars{Link: "https://todo.example.com/review", Digest: digestSample()}}
		subj, body, err := Render(m, m.Origin)
		if err != nil {
			t.Fatal(err)
		}
		got := subj + "\n\n" + body
		path := "testdata/digest." + lang + ".golden"
		if os.Getenv("UPDATE_GOLDEN") != "" {
			if err := os.MkdirAll("testdata", 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.WriteFile(path, []byte(got), 0o644); err != nil {
				t.Fatal(err)
			}
		}
		want, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		if got != string(want) {
			t.Fatalf("%s digest differs from %s:\n%s", lang, path, got)
		}
		if strings.Contains(subj, "Renew") || !strings.Contains(subj, "12") {
			t.Fatalf("%s subject = %q", lang, subj)
		}
	}
	_, body, _ := Render(Message{Kind: KindDigest, Lang: "de", Vars: Vars{Digest: &DigestVars{WeekStart: "2026-10-23", WeekEnd: "2026-10-23"}}}, "")
	if !strings.Contains(body, "Fr. 23. Okt.") || !strings.Contains(body, "Nichts.") || !strings.Contains(body, "noch nie") {
		t.Fatalf("german empty digest: %q", body)
	}
}

// TestDigestWordsForLateTasks (page-rhythm, email-digest "Digest words for tasks that
// are late"): the section of open tasks due before the send day is "Still open from
// earlier" in every language, and no rendering uses "overdue" or its translation.
// The measurements keep their words ("Completed late" and its translations).
func TestDigestWordsForLateTasks(t *testing.T) {
	heading := map[string]string{
		"en": "Still open from earlier", "de": "Noch offen von früher", "fr": "Encore ouvertes d'avant",
		"es": "Siguen abiertas de antes", "it": "Ancora aperte da prima", "pt": "Ainda abertas de antes",
		"zh": "更早仍未完成", "nl": "Nog open van eerder", "tr": "Önceden açık kalanlar", "pl": "Nadal otwarte z wcześniej",
		"uk": "Все ще відкрито з давнішого",
	}
	// The old headings, matched as whole lines where the word also names a measurement.
	old := map[string]*regexp.Regexp{
		"en": regexp.MustCompile(`(?i)overdue`), "de": regexp.MustCompile(`(?i)überfällig`), "fr": regexp.MustCompile(`(?m)^En retard$`),
		"es": regexp.MustCompile(`(?i)vencid`), "it": regexp.MustCompile(`(?m)^In ritardo$`), "pt": regexp.MustCompile(`(?m)^Atrasadas$`),
		"zh": regexp.MustCompile(`逾期`), "nl": regexp.MustCompile(`(?i)achterstallig|verlopen|(?m)^Te laat$`),
		"tr": regexp.MustCompile(`(?i)gecikmi|vadesi geçmiş`),
		),
	}
	for _, lang := range Languages {
		m := Message{Kind: KindDigest, To: "ana@example.com", Lang: lang, Origin: "https://todo.example.com",
			Vars: Vars{Link: "https://todo.example.com/review", Digest: digestSample()}}
		subj, body, err := Render(m, m.Origin)
		if err != nil {
			t.Fatal(err)
		}
		if !strings.Contains(body, "\n"+heading[lang]+"\n") {
			t.Fatalf("%s digest has no %q section:\n%s", lang, heading[lang], body)
		}
		if old[lang].MatchString(subj + "\n" + body) {
			t.Fatalf("%s digest still says %v:\n%s", lang, old[lang], body)
		}
	}
}

func TestDigestIsPacedButLimitedPerRecipient(t *testing.T) {
	now := time.Unix(1_000_000, 0)
	l := NewLimiter(func() time.Time { return now })
	for i := range ServerLimit {
		if !l.Allow(KindInvitation, strings.Repeat("a", i+1)+"@example.com") {
			t.Fatalf("refused at %d", i)
		}
	}
	// The transactional window is full; digests do not wait for it.
	if !l.Allow(KindDigest, "ana@example.com") || l.Full(KindDigest, "bob@example.com") {
		t.Fatal("a digest waited for the server-wide window")
	}
	for i := 1; i < PerRecipientLimit; i++ {
		l.Allow(KindDigest, "ana@example.com")
	}
	if l.Allow(KindDigest, "ana@example.com") {
		t.Fatal("the per-recipient limit does not apply to digests")
	}
}

// TestRequestKindsHaveTheirOwnWindows (desk-forms D8): what strangers cause
// through request forms counts in its own server-wide window and per desk
// owner, never in the window of password resets and invitations.
func TestRequestKindsHaveTheirOwnWindows(t *testing.T) {
	now := time.Unix(1_000_000, 0)
	l := NewLimiter(func() time.Time { return now })
	addr := func(i int) string { return "v" + strconv.Itoa(i) + "@example.com" }
	// One owner's forms stop at RequestOwnerLimit; another owner's go on.
	for i := range RequestOwnerLimit {
		if !l.allow(KindRequestConfirm, addr(i), "owner-a") {
			t.Fatalf("owner a refused at %d", i)
		}
	}
	if l.allow(KindRequestReceived, addr(1000), "owner-a") {
		t.Fatal("one owner's forms passed their cap")
	}
	n := RequestOwnerLimit
	for owner := 0; n < RequestServerLimit; owner++ {
		for i := 0; i < RequestOwnerLimit && n < RequestServerLimit; i++ {
			if !l.allow(KindRequestConfirm, addr(n), "owner-"+strconv.Itoa(owner)) {
				t.Fatalf("refused at %d", n)
			}
			n++
		}
	}
	if l.allow(KindRequestConfirm, addr(2000), "owner-new") {
		t.Fatal("request messages passed their server-wide window")
	}
	// Security mail is never starved by them, and has its whole window.
	for i := range ServerLimit {
		if !l.Allow(KindPasswordReset, addr(3000+i)) {
			t.Fatalf("a password reset was refused at %d after request messages", i)
		}
	}
	// Nor are the team's replies and resolutions: strangers filled only the
	// visitors' windows.
	for i := range RequestOwnerLimit {
		kind := KindRequestReply
		if i%2 == 1 {
			kind = KindRequestResolved
		}
		if !l.allow(kind, addr(5000+i), "owner-a") {
			t.Fatalf("the team's message %d was refused after strangers' confirmations", i)
		}
	}
	if l.allow(KindRequestReply, addr(6000), "owner-a") {
		t.Fatal("the team's messages passed the owner's cap")
	}
	if !l.allow(KindRequestReply, addr(6002), "owner-other") {
		t.Fatal("one owner's team messages used up another owner's")
	}
	now = now.Add(LimitWindow + time.Second)
	if !l.allow(KindRequestReply, addr(4000), "owner-a") {
		t.Fatal("the request windows did not slide")
	}
}

// routines-engine "Routine email": the step's subject on one line and its text,
// the routine's name, the run's link and how to turn it off.
func TestRoutineMessage(t *testing.T) {
	m := Message{Kind: KindRoutine, To: "bob@example.com", Lang: "en", Origin: "https://todo.example.com",
		Vars: Vars{Link: "https://todo.example.com/routines?run=r1", Routine: &RoutineVars{Name: "Friday digest", Subject: "This week:\n14 done", Text: "This week: 14 tasks done"}}}
	subj, body, err := Render(m, m.Origin)
	if err != nil {
		t.Fatal(err)
	}
	if subj != "This week: 14 done" || !strings.Contains(body, "This week: 14 tasks done") || !strings.Contains(body, `"Friday digest"`) ||
		!strings.Contains(body, "turn the routine off") || !strings.Contains(body, "run=r1") {
		t.Fatalf("%q / %q", subj, body)
	}
}

// routines-shared-email: an Email project members message carries the stop
// link on its own line in every language, and never the turn-off line of
// Email me.
func TestRoutineMembersMessage(t *testing.T) {
	stop := "https://todo.example.com/routine-emails/ots_SECRET"
	for _, lang := range Languages {
		m := Message{Kind: KindRoutine, To: "bob@example.com", Lang: lang, Origin: "https://todo.example.com",
			Vars: Vars{Link: "https://todo.example.com/routines/r?run=r1", Routine: &RoutineVars{Name: "Weekly chores", Subject: "This week", Text: "3 tasks", Stop: stop}}}
		subj, body, err := Render(m, m.Origin)
		if err != nil {
			t.Fatal(err)
		}
		if subj != "This week" || strings.Contains(body, "{{") || !strings.Contains(body, "\n"+stop+"\n") || !strings.Contains(body, "run=r1") ||
			!strings.Contains(body, "Weekly chores") || !strings.Contains(body, "bob@example.com") {
			t.Fatalf("%s: %q / %q", lang, subj, body)
		}
		own, _, _ := Render(Message{Kind: KindRoutine, To: "bob@example.com", Lang: lang, Origin: m.Origin, Vars: Vars{Link: m.Vars.Link,
			Routine: &RoutineVars{Name: "Weekly chores", Subject: "This week", Text: "3 tasks"}}}, m.Origin)
		_, ownBody, _ := Render(Message{Kind: KindRoutine, To: "bob@example.com", Lang: lang, Origin: m.Origin, Vars: Vars{Link: m.Vars.Link,
			Routine: &RoutineVars{Name: "Weekly chores", Subject: "This week", Text: "3 tasks"}}}, m.Origin)
		if own != "This week" || ownBody == body || strings.Contains(ownBody, stop) {
			t.Fatalf("%s: Email me rendered as the members' variant", lang)
		}
	}
}

type fakeUnconfirmed map[string]bool

func (f fakeUnconfirmed) Unconfirmed(_ context.Context, userID, address string) (bool, error) {
	return f[userID] || f[strings.ToLower(address)], nil
}

// TestSendRefusesUnconfirmedAddress (sso-missing-email-verified): no mail goes to
// an address single sign-on took unconfirmed, matched by account or by address,
// except the confirmation of an address itself.
func TestSendRefusesUnconfirmedAddress(t *testing.T) {
	fs := &fakeSender{}
	s, db, _ := newService(t, config.SMTPConfig{}, fs)
	ctx := context.Background()
	if _, err := s.Save(ctx, Update{Host: new("smtp.example.com"), From: new("todo@example.com")}); err != nil {
		t.Fatal(err)
	}
	s.recipients = fakeUnconfirmed{"u-squat": true, "alice@corp.example": true}
	for _, m := range []Message{
		{Kind: KindDigest, To: "alice@corp.example", UserID: "u-squat"},
		{Kind: KindPasswordReset, To: "Alice@Corp.example", Vars: Vars{Link: "x", Expiry: time.Hour}},
		{Kind: KindMemberInvitation, To: "alice@corp.example", UserID: "u-squat", Vars: Vars{Link: "x", Inviter: "A"}},
		{Kind: KindEmailChangeNotice, To: "alice@corp.example", UserID: "u-squat"},
	} {
		if err := s.Send(ctx, m); !errors.Is(err, ErrUnconfirmed) {
			t.Fatalf("%s: %v", m.Kind, err)
		}
	}
	if len(fs.sent) != 0 {
		t.Fatalf("sent %v", fs.sent)
	}
	if rows := auditRows(t, db); !strings.Contains(rows[len(rows)-1], "address_unconfirmed") {
		t.Fatalf("audit = %v", rows)
	}
	// Confirming an address, and other people, still get mail.
	for _, m := range []Message{
		{Kind: KindEmailChange, To: "alice@corp.example", UserID: "u-squat", Vars: Vars{Link: "x", Expiry: time.Hour}},
		{Kind: KindVerifySignup, To: "alice@corp.example", Vars: Vars{Link: "x", Expiry: time.Hour}},
		{Kind: KindPasswordReset, To: "bob@example.com", UserID: "u-bob", Vars: Vars{Link: "x", Expiry: time.Hour}},
	} {
		if err := s.Send(ctx, m); err != nil {
			t.Fatalf("%s: %v", m.Kind, err)
		}
	}
	if len(fs.sent) != 3 {
		t.Fatalf("sent %v", fs.sent)
	}
}

func TestAcceptLanguage(t *testing.T) {
	got := AcceptLanguage("fr;q=0.1, de-CH, es;q=0, it;Q=0.5;level=1, en_GB;q=0.5, , *;q=0.05")
	if want := "de-ch it en_gb fr *"; strings.Join(got, " ") != want {
		t.Fatalf("AcceptLanguage = %v, want %s", got, want)
	}
}

// TestRequestMessages: the request kinds (desk-forms D8) carry only the
// request's title, the public reply's text and the page link; the
// confirmation carries no content at all, and a title can't break the
// subject into a second header line.
func TestRequestMessages(t *testing.T) {
	link := "https://todo.example.com/t/SECRET/request"
	vars := Vars{Link: link, Expiry: 24 * time.Hour, Request: &RequestVars{Title: "Printer\r\nBcc: evil@example.com", Text: "Restart it, please."}}
	for _, lang := range Languages {
		subj, body, err := Render(Message{Kind: KindRequestReply, To: "mara@example.ch", Lang: lang, Vars: vars}, "https://todo.example.com")
		if err != nil {
			t.Fatal(err)
		}
		if strings.ContainsAny(subj, "\r\n") || !strings.Contains(subj, "Printer Bcc:") {
			t.Fatalf("%s subject = %q", lang, subj)
		}
		if !strings.Contains(body, "Restart it, please.") || !strings.Contains(body, "\n"+link+"\n") {
			t.Fatalf("%s body = %q", lang, body)
		}
		// The confirmation carries nothing a visitor typed, not even the
		// address it goes to.
		subj, body, _ = Render(Message{Kind: KindRequestConfirm, To: "mara@example.ch", Lang: lang, Vars: vars}, "https://todo.example.com")
		if strings.Contains(subj+body, "Printer") || strings.Contains(body, "Restart") || strings.Contains(subj+body, "mara@example.ch") ||
			!strings.Contains(body, "\n"+link+"\n") {
			t.Fatalf("%s confirmation carries content: %q %q", lang, subj, body)
		}
		// The received message's subject is generic: a stranger's title stays
		// out of the victim's inbox list (desk-forms D8).
		subj, body, _ = Render(Message{Kind: KindRequestReceived, To: "mara@example.ch", Lang: lang, Vars: vars}, "https://todo.example.com")
		if strings.Contains(subj, "Printer") || subj == "" || !strings.Contains(body, link) {
			t.Fatalf("%s received = %q %q", lang, subj, body)
		}
	}
}
