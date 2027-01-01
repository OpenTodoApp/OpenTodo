package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/persons"
)

// The days you were in touch with a person (OpenSpec change people-history).

type historyLine struct {
	ID   string `json:"id"`
	On   string `json:"on"`
	How  string `json:"how"`
	What string `json:"what"`
}

var howWords = map[string]string{"met": "in person", "call": "phone call"}

func (l historyLine) words() string {
	how := l.How
	if said, ok := howWords[how]; ok {
		how = said
	}
	return strings.Join(slices.DeleteFunc([]string{l.On, how, l.What}, func(w string) bool { return w == "" }), "  ")
}

// personHistory reads the days in touch, the newest first. What an encrypted
// account says of them is read in the app.
func (s *noteSession) personHistory(ctx context.Context, p personRow) ([]historyLine, error) {
	raw, _, err := s.c.do(ctx, http.MethodGet, "/people/"+url.PathEscape(p.ID)+"/history", nil, nil)
	if err != nil {
		return nil, err
	}
	page := struct {
		History []historyLine `json:"history"`
	}{History: []historyLine{}}
	if err := json.Unmarshal(raw, &page); err != nil {
		return nil, fmt.Errorf("decode history: %w", err)
	}
	for i := range page.History {
		l := &page.History[i]
		if e2ee.IsCiphertext(l.How) {
			l.How = ""
		}
		if e2ee.IsCiphertext(l.What) {
			l.What = encryptedText
		}
	}
	return page.History, nil
}

// peopleHeard notes a day in touch, and with --how and --about what it was.
func peopleHeard(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people heard", g)
	on := fs.String("on", "", "the day: YYYY-MM-DD, today, yesterday or a weekday")
	how := fs.String("how", "", "met, call or message")
	about := fs.String("about", "", "what it was about, in one line")
	pos, err := a.parse(g, fs, "people heard", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) == 0 {
		return usageErr("usage: ot people heard <id|name> [--on day] [--how met|call|message] [--about text]")
	}
	day, err := dayOf(*on, a.Now())
	if err != nil {
		return err
	}
	if day.After(a.Now()) {
		return usageErr("invalid --on %q: that day has not come yet", *on)
	}
	way, what := strings.ToLower(strings.TrimSpace(*how)), strings.TrimSpace(*about)
	if way != "" && !slices.Contains(persons.Hows, way) {
		return usageErr("invalid --how %q: use met, call or message", *how)
	}
	if strings.ContainsAny(what, "\r\n") || utf8.RuneCountInString(what) > persons.MaxWhat {
		return usageErr("invalid --about: use one line of at most %d characters", persons.MaxWhat)
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	if s.encrypted && (way != "" || what != "") {
		return &exitError{code: ExitNotPermitted, jsonCode: "encryption_enabled", msg: "this account uses end-to-end encryption: say how and what about in the app. Nothing was sent."}
	}
	ref := strings.Join(pos, " ")
	p, err := s.resolvePerson(ctx, ref)
	if err != nil {
		return err
	}
	a.target(ref, p.ID, p.Name, "edited")
	line := historyLine{On: day.Format(time.DateOnly), How: way, What: what}
	body := map[string]any{"on": line.On}
	if way != "" {
		body["how"] = way
	}
	if what != "" {
		body["what"] = what
	}
	at := "/people/" + url.PathEscape(p.ID)
	if _, _, err = s.c.do(ctx, http.MethodPost, at+"/history", body, nil); err != nil || a.dryRun() {
		return err
	}
	if g.json {
		raw, _, err := s.c.do(ctx, http.MethodGet, at, nil, nil)
		if err != nil {
			return err
		}
		return a.printJSON(s.personFrom(raw).Raw)
	}
	fmt.Fprintf(a.Stdout, "%s  %s  in touch on %s\n", shortID(p.ID), p.Name, line.words())
	return nil
}
