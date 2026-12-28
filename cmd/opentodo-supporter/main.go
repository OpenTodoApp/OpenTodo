// Command opentodo-supporter runs badges.open-todo.app (OpenSpec change
// supporting-member): the page where a person who has supported OpenTodo gets
// the key of their badge. Running it: docs/supporter-service.md.
//
//	opentodo-supporter          serves the page
//	opentodo-supporter key      makes a key by hand, for whoever writes:
//	                            -account CODE [-year 2026] [-stamps helper,first]
//	opentodo-supporter public   prints the public key of the signing key
//
// Its configuration is its own environment, never the OpenTodo server's:
//
//	SUPPORTER_SIGNING_KEY          32 random bytes in base64 (openssl rand -base64 32)
//	SUPPORTER_ORIGIN               its own address (default https://badges.open-todo.app)
//	SUPPORTER_LAUNCH_DAY           YYYY-MM-DD; support before it earns the first-day stamp
//	                               (unset while the badge has not launched: everyone is early)
//	SUPPORTER_HELPERS              GitHub account numbers, comma-separated, of those who help
//	                               without paying (optional)
//
// A platform with none of its variables is not offered on the page:
//
//	SUPPORTER_GITHUB_CLIENT_ID     the GitHub OAuth app
//	SUPPORTER_GITHUB_CLIENT_SECRET its secret
//	SUPPORTER_GITHUB_TOKEN         the maintainer's classic token with read:user
//	SUPPORTER_COFFEE_TOKEN         the maintainer's Buy Me a Coffee token, read-only
//	SUPPORTER_SMTP_HOST, _PORT, _USER, _PASSWORD, _FROM
//	                               the outgoing email; port 465 is TLS from the
//	                               start, any other needs STARTTLS (default 587)
//	SUPPORTER_REPLY_TO             where an answer to an email goes (optional)
//	SUPPORTER_MAILS_A_MONTH        how many emails it may send in 30 days (default 280)
//	SUPPORTER_TEST_EMAIL           an address that counts as having paid, to try the way (optional)
//	SUPPORTER_ADDR                 the listen address (default :8080)
//	SUPPORTER_CLIENT_IP_HEADER     a header the proxy in front sets to the caller's address
//	SUPPORTER_TRUSTED_PROXIES      addresses or ranges whose header is believed
//
// It logs nothing per request: once an hour it writes one line of counters.
package main

import (
	"context"
	"crypto/ed25519"
	"encoding/base64"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"slices"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/clientip"
	"github.com/OpenTodoApp/opentodo/internal/config"
	"github.com/OpenTodoApp/opentodo/internal/mail"
	"github.com/OpenTodoApp/opentodo/internal/supporter"
	"github.com/OpenTodoApp/opentodo/internal/supporterd"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, os.Args[1:], os.Getenv, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "opentodo-supporter:", err)
		stop()
		os.Exit(1) //nolint:gocritic // stop has run
	}
}

func run(ctx context.Context, args []string, getenv func(string) string, out io.Writer) error {
	env := func(name string) string { return strings.TrimSpace(getenv("SUPPORTER_" + name)) }
	seed, err := base64.StdEncoding.Strict().DecodeString(env("SIGNING_KEY"))
	if err != nil || len(seed) != ed25519.SeedSize {
		return errors.New("SUPPORTER_SIGNING_KEY must be 32 bytes in base64: openssl rand -base64 32")
	}
	key := ed25519.NewKeyFromSeed(seed)
	switch {
	case len(args) == 0:
		return serve(ctx, env, key, out)
	case args[0] == "public" && len(args) == 1:
		_, err := fmt.Fprintln(out, supporterd.PublicKey(key))
		return err
	case args[0] == "key":
		return makeKey(args[1:], key, out)
	}
	return errors.New("unknown command: use none, key or public")
}

// makeKey signs one key by hand.
func makeKey(args []string, key ed25519.PrivateKey, out io.Writer) error {
	now := time.Now().UTC()
	fs := flag.NewFlagSet("key", flag.ContinueOnError)
	fs.SetOutput(out)
	account := fs.String("account", "", "the account code from the person's email")
	year := fs.Int("year", now.Year(), "the first year of support")
	stamps := fs.String("stamps", "", "special stamps, comma-separated: "+supporter.StampHelper+", "+supporter.StampFirstDay)
	if err := fs.Parse(args); err != nil {
		return err
	}
	if !supporter.ValidAccountCode(*account) {
		return errors.New("-account must be the 43 characters of the account code")
	}
	b := supporter.Badge{Account: *account, Year: *year, Day: now.Format(time.DateOnly), Stamps: list(*stamps)}
	for _, s := range b.Stamps {
		if !slices.Contains([]string{supporter.StampHelper, supporter.StampFirstDay}, s) {
			return fmt.Errorf("unknown stamp %q", s)
		}
	}
	k, err := supporter.Sign(key, b)
	if err != nil {
		return err
	}
	_, err = fmt.Fprintln(out, k)
	return err
}

func list(s string) []string {
	var out []string
	for v := range strings.SplitSeq(s, ",") {
		if v = strings.TrimSpace(v); v != "" {
			out = append(out, v)
		}
	}
	return out
}

// options reads the service's configuration. A platform with none of its
// variables is not offered; one with only some of them is a mistake.
func options(env func(string) string, key ed25519.PrivateKey) (supporterd.Options, func(context.Context) error, error) {
	o := supporterd.Options{Key: key, Origin: env("ORIGIN"), Helpers: list(env("HELPERS"))}
	if o.Origin == "" {
		o.Origin = "https://badges.open-todo.app"
	}
	if !strings.HasPrefix(o.Origin, "https://") || strings.Count(o.Origin, "/") != 2 {
		return o, nil, errors.New("SUPPORTER_ORIGIN must be an https address without a path")
	}
	var checkMail func(context.Context) error
	var err error
	if day := env("LAUNCH_DAY"); day != "" {
		if o.Launch, err = time.Parse(time.DateOnly, day); err != nil {
			return o, nil, errors.New("SUPPORTER_LAUNCH_DAY must be YYYY-MM-DD")
		}
	}
	trusted, err := clientip.ParseTrusted(env("TRUSTED_PROXIES"))
	if err != nil {
		return o, nil, fmt.Errorf("SUPPORTER_TRUSTED_PROXIES: %w", err)
	}
	o.ClientIP = clientip.From(env("CLIENT_IP_HEADER"), trusted)
	switch ok, err := together(env, "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "GITHUB_TOKEN"); {
	case err != nil:
		return o, nil, err
	case ok:
		o.GitHub = supporterd.NewGitHub(env("GITHUB_CLIENT_ID"), env("GITHUB_CLIENT_SECRET"), env("GITHUB_TOKEN"))
	}
	switch ok, err := together(env, "COFFEE_TOKEN", "SMTP_HOST", "SMTP_FROM"); {
	case err != nil:
		return o, nil, err
	case ok:
		o.Coffee = supporterd.NewCoffee(env("COFFEE_TOKEN"))
		o.TestEmail = env("TEST_EMAIL")
		if o.Mail, checkMail, err = mailer(env, o.Origin); err != nil {
			return o, nil, err
		}
		if n := env("MAILS_A_MONTH"); n != "" {
			if o.MailsAMonth, err = strconv.Atoi(n); err != nil || o.MailsAMonth < 1 {
				return o, nil, errors.New("SUPPORTER_MAILS_A_MONTH must be a number above zero")
			}
		}
	}
	return o, checkMail, nil
}

// together reports whether all of a group's variables are set; some without the
// others is an error.
func together(env func(string) string, names ...string) (bool, error) {
	var missing []string
	for _, n := range names {
		if env(n) == "" {
			missing = append(missing, "SUPPORTER_"+n)
		}
	}
	if len(missing) == 0 || len(missing) == len(names) {
		return len(missing) == 0, nil
	}
	return false, fmt.Errorf("set %s too", strings.Join(missing, ", "))
}

// mailer sends through the configured SMTP server.
func mailer(env func(string) string, origin string) (send func(ctx context.Context, to, subject, body string) error, check func(context.Context) error, err error) {
	smtp := mail.Config{Host: env("SMTP_HOST"), Port: 587, User: env("SMTP_USER"), Password: env("SMTP_PASSWORD"), From: env("SMTP_FROM"), Security: config.SMTPSecurityStartTLS}
	if p := env("SMTP_PORT"); p != "" {
		if smtp.Port, err = strconv.Atoi(p); err != nil {
			return nil, nil, errors.New("SUPPORTER_SMTP_PORT must be a number")
		}
	}
	if smtp.Port == 465 {
		smtp.Security = config.SMTPSecurityTLS
	}
	if _, err = mail.Envelope(smtp.From); err != nil {
		return nil, nil, errors.New("SUPPORTER_SMTP_FROM is not an email address")
	}
	var replyTo string
	if a := env("REPLY_TO"); a != "" {
		if replyTo, err = mail.Envelope(a); err != nil {
			return nil, nil, errors.New("SUPPORTER_REPLY_TO is not an email address")
		}
		replyTo = "Reply-To: " + replyTo + "\r\n"
	}
	transport := &mail.Transport{LocalName: strings.TrimPrefix(origin, "https://")}
	check = func(ctx context.Context) error { return transport.Check(ctx, smtp) }
	return func(ctx context.Context, to, subject, body string) error {
		data, err := mail.Assemble(smtp.From, to, subject, body, origin, time.Now())
		if err != nil {
			return err
		}
		err = transport.Send(ctx, smtp, to, append([]byte(replyTo), data...))
		var se *mail.SendError
		if errors.As(err, &se) && se.Stage != mail.StageSend {
			return fmt.Errorf("%w: %w", supporterd.ErrNotSent, err)
		}
		return err
	}, check, nil
}

func serve(ctx context.Context, env func(string) string, key ed25519.PrivateKey, out io.Writer) error {
	o, checkMail, err := options(env, key)
	if err != nil {
		return err
	}
	svc := supporterd.New(o)
	addr := env("ADDR")
	if addr == "" {
		addr = ":8080"
	}
	srv := &http.Server{Addr: addr, Handler: svc, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second,
		WriteTimeout: time.Minute, IdleTimeout: 90 * time.Second, MaxHeaderBytes: 16 << 10,
		// net/http's own messages name the remote address.
		ErrorLog: log.New(io.Discard, "", 0)}
	go svc.Run(ctx)
	errc := make(chan error, 1)
	go func() { errc <- srv.ListenAndServe() }()
	_, _ = fmt.Fprintln(out, "supporter service started, public key", supporterd.PublicKey(key))
	mailState := make(chan string, 1)
	if checkMail != nil {
		go func() { // the mail server's reply names nobody: nothing was sent
			if err := checkMail(ctx); err != nil {
				mailState <- "email does not work: " + err.Error()
				return
			}
			mailState <- "email works"
		}()
	}
	hour := time.NewTicker(time.Hour)
	defer hour.Stop()
	for {
		select {
		case state := <-mailState:
			_, _ = fmt.Fprintln(out, state)
		case <-hour.C:
			_, _ = fmt.Fprintln(out, "counters", svc.Counters())
		case err := <-errc:
			return err
		case <-ctx.Done():
			shutdown, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
			defer cancel()
			_, _ = fmt.Fprintln(out, "counters", svc.Counters())
			return srv.Shutdown(shutdown)
		}
	}
}
