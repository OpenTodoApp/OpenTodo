package cli

import (
	"cmp"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/persons"
)

// contactsTimeout is over what the server gives an address book (people-address-book D3).
const contactsTimeout = 70 * time.Second

// contactRow is a contact with whether they are among the saved people, and
// what the contact says that the person there does not (people-update).
type contactRow struct {
	persons.Contact
	Saved bool `json:"saved"`
	// ByName says they are known by their name alone, so it may be another person.
	ByName  bool             `json:"by_name"`
	Changes []persons.Change `json:"changes"`
	person  personRow
}

// matches tells whether a text is part of a name or a way to reach somebody.
func (c contactRow) matches(text string) bool {
	in := []string{c.Name, c.Nickname, c.About, c.person.Name}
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

// update is the edit that takes the changes over, from what the person is by
// now to next: only the fields the changes are in.
func (c contactRow) update(next persons.Contact) map[string]any {
	body := map[string]any{}
	for _, x := range c.Changes {
		switch x.Field {
		case "name":
			body["name"] = next.Name
		case "nickname":
			body["nickname"] = next.Nickname
		case "about":
			body["about"] = next.About
		case "remember":
			body["remember"] = next.Remember
		case "birthday":
			body["dates"] = next.Dates
		default:
			body["ways"] = next.Ways
		}
	}
	return body
}

// changed says the changes in a line: "mobile: +39 333…, was +39 340…".
func (c contactRow) changed() string {
	var out []string
	for _, x := range c.Changes {
		said := cmp.Or(x.Label, x.Field) + ": " + strings.Join(strings.Fields(x.To), " ")
		if x.From != "" {
			said += ", was " + strings.Join(strings.Fields(x.From), " ")
		}
		out = append(out, said)
	}
	return strings.Join(out, "; ")
}

// contact is a saved person as their card would say them.
func (p personRow) contact() persons.Contact {
	c := persons.Contact{Name: p.Name, Nickname: p.Nickname, About: p.About, Remember: p.Remember}
	_ = json.Unmarshal(p.Ways, &c.Ways)
	_ = json.Unmarshal(p.Dates, &c.Dates)
	return c
}

// peopleContacts lists the contacts of an address book, or adds those that
// match, or takes over what changed for those already there. The password goes to the server for this one read and is kept nowhere.
func peopleContacts(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people contacts", g)
	address := fs.String("address", "", "the CardDAV address, a host name or your email address, such as contacts.icloud.com")
	user := fs.String("user", "", "the username, for iCloud your Apple Account's email address")
	add := fs.Bool("add", false, "add the contacts that match to People, without those already there")
	update := fs.Bool("update", false, "take over what changed for those already in People")
	all := fs.Bool("all", false, "with --add or --update and no text: everybody")
	pos, err := a.parse(g, fs, "people contacts", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	text, write := strings.TrimSpace(strings.Join(pos, " ")), *add || *update
	switch {
	case *address == "" || *user == "":
		return usageErr("usage: ot people contacts [text] --address A --user U [--add] [--update]")
	case write && text == "" && !*all:
		return usageErr("--add and --update need a text that says who, or --all for everybody")
	case *all && (!write || text != ""):
		return usageErr("--all goes with --add or --update and without a text")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	if write && s.encrypted {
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
	found, left := []contactRow{}, 0
	for _, c := range rows {
		if *all && *update && c.ByName && len(c.Changes) > 0 {
			left++
			continue
		}
		if c.matches(text) && (!write || *add && !c.Saved || *update && len(c.Changes) > 0) {
			found = append(found, c)
		}
	}
	if write {
		// Two contacts can be of one person: the second goes on from the first.
		now := map[string]persons.Contact{}
		for _, c := range found {
			method, path, body, did := http.MethodPost, "/people", any(c.Contact), "added"
			if c.Saved {
				id := c.person.ID
				if _, ok := now[id]; !ok {
					now[id] = c.person.contact()
				}
				now[id] = now[id].With(c.Changes)
				method, path, body, did = http.MethodPatch, "/people/"+url.PathEscape(id), c.update(now[id]), "updated"
			}
			a.target(c.Name, c.person.ID, c.Name, did)
			if _, _, err := s.c.do(ctx, method, path, body, nil); err != nil {
				return err
			}
		}
		if a.dryRun() {
			return nil
		}
	}
	if left > 0 {
		fmt.Fprintf(a.Stderr, "Left as they are: %d known by name alone. Give their name to update them.\n", left)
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
		case write && !c.Saved:
			note = "added"
		case write:
			note = "updated: " + c.changed()
		case len(c.Changes) > 0:
			note = "changed: " + c.changed()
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
	have, found := make([]persons.Contact, len(people)), make([]persons.Contact, len(out.Contacts))
	for i, p := range people {
		have[i] = p.contact()
	}
	for i, c := range out.Contacts {
		found[i] = c.Contact
	}
	for i, h := range persons.ContactsHere(have, found) {
		out.Contacts[i].Changes = []persons.Change{}
		if h.At >= 0 {
			c := &out.Contacts[i]
			c.Saved, c.ByName, c.Changes, c.person = true, h.ByName, h.Changes, people[h.At]
		}
	}
	return out.Contacts, nil
}
