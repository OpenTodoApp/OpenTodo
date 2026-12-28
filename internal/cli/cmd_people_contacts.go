package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/persons"
)

// contactsTimeout is over what the server gives an address book (people-address-book D3).
const contactsTimeout = 70 * time.Second

// contactRow is a contact with whether they are among the saved people.
type contactRow struct {
	persons.Contact
	Saved bool `json:"saved"`
}

// matches tells whether a text is part of a name or a way to reach somebody.
func (c contactRow) matches(text string) bool {
	in := []string{c.Name, c.Nickname, c.About}
	for _, w := range c.Ways {
		in = append(in, w.Value)
	}
	for _, s := range in {
		if strings.Contains(strings.ToLower(s), strings.ToLower(text)) {
			return true
		}
	}
	return false
}

// peopleContacts lists the contacts of an address book, or adds those that
// match. The password goes to the server for this one read and is kept nowhere.
func peopleContacts(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people contacts", g)
	address := fs.String("address", "", "the CardDAV address, a host name or your email address, such as contacts.icloud.com")
	user := fs.String("user", "", "the username, for iCloud your Apple Account's email address")
	add := fs.Bool("add", false, "add the contacts that match to People, without those already there")
	all := fs.Bool("all", false, "with --add and no text: add everybody")
	pos, err := a.parse(g, fs, "people contacts", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	text := strings.TrimSpace(strings.Join(pos, " "))
	switch {
	case *address == "" || *user == "":
		return usageErr("usage: ot people contacts [text] --address A --user U [--add]")
	case *add && text == "" && !*all:
		return usageErr("--add needs a text that says who, or --all for everybody")
	case *all && (!*add || text != ""):
		return usageErr("--all goes with --add and without a text")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	if *add && s.encrypted {
		return &exitError{code: ExitNotPermitted, jsonCode: "encryption_enabled", msg: "this account uses end-to-end encryption: import contacts in the app. Nothing was sent."}
	}
	password, err := a.ReadPassword("App password: ")
	if err != nil {
		return err
	}
	rows, err := s.contacts(ctx, *address, *user, password)
	if err != nil {
		return err
	}
	found := []contactRow{}
	for _, c := range rows {
		if c.matches(text) && !(*add && c.Saved) {
			found = append(found, c)
		}
	}
	if *add {
		for _, c := range found {
			a.target(c.Name, "", c.Name, "added")
			if _, _, err := s.c.do(ctx, http.MethodPost, "/people", c.Contact, nil); err != nil {
				return err
			}
		}
		if a.dryRun() {
			return nil
		}
	}
	if g.json {
		return a.printJSON(found)
	}
	if len(found) == 0 {
		fmt.Fprintln(a.Stdout, "Nobody matches.")
		return nil
	}
	tbl := newTable("NAME", "PHONE OR EMAIL", "")
	for _, c := range found {
		way, note := "", ""
		for _, w := range c.Ways {
			if way == "" && (w.Kind == "phone" || w.Kind == "email") {
				way = w.Value
			}
		}
		switch {
		case *add:
			note = "added"
		case c.Saved:
			note = "already in People"
		}
		tbl.add(plain(c.Name), plain(way), plain(note))
	}
	tbl.render(a.Stdout, a.color())
	return nil
}

// contacts reads an address book. It is a read, though a POST, so read-only
// mode and a dry run let it through; the server refuses `read` and `agent` tokens.
func (s *noteSession) contacts(ctx context.Context, server, user, password string) ([]contactRow, error) {
	c, hc := *s.c, *s.c.http
	hc.Timeout = contactsTimeout
	c.gate, c.http = nil, &hc
	raw, _, err := c.do(ctx, http.MethodPost, "/people/contacts", map[string]string{"server_url": server, "username": user, "password": password}, nil)
	if err != nil {
		return nil, err
	}
	var out struct {
		Contacts []contactRow `json:"contacts"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, fmt.Errorf("decode contacts: %w", err)
	}
	people, err := s.people(ctx)
	if err != nil {
		return nil, err
	}
	have := make([]persons.Contact, len(people))
	for i, p := range people {
		have[i].Name = p.Name
		_ = json.Unmarshal(p.Ways, &have[i].Ways)
	}
	saved := persons.AlreadySaved(have)
	for i := range out.Contacts {
		out.Contacts[i].Saved = saved(out.Contacts[i].Contact)
	}
	return out.Contacts, nil
}
