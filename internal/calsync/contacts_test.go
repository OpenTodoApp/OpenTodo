package calsync

import (
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/calsync/calsynctest"
)

func vcard(name, extra string) string {
	return "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:" + name + "\r\n" + extra + "END:VCARD\r\n"
}

// people-address-book D3: the address book is found and read, never written.
func TestContacts(t *testing.T) {
	h := newHarness(t)
	var cards []string
	for i := range 230 {
		cards = append(cards, vcard(fmt.Sprintf("Person %d", i), "EMAIL:p@example.org\r\n"))
	}
	cards = append(cards, vcard("Family", "X-ADDRESSBOOKSERVER-KIND:group\r\n"))
	srv := calsynctest.NewContacts(cards...)
	defer srv.Close()
	got, err := h.w.Contacts(h.ctx, srv.URL, "me", "app-pass")
	if err != nil || len(got) != 230 || got[229].Name != "Person 229" || got[0].Ways[0].Value != "p@example.org" {
		t.Fatalf("%d contacts, %v", len(got), err)
	}
	for _, m := range srv.Methods() {
		if m != "PROPFIND" && m != "REPORT" {
			t.Fatalf("asked with %s", m)
		}
	}
	// A typed path is asked first.
	if got, err := h.w.Contacts(h.ctx, srv.URL+"/dav/", "me", "app-pass"); err != nil || len(got) != 230 {
		t.Fatalf("typed path: %d contacts, %v", len(got), err)
	}
}

func TestContactsRefused(t *testing.T) {
	h := newHarness(t)
	srv := calsynctest.NewContacts(vcard("Ada", ""))
	defer srv.Close()
	if _, err := h.w.Contacts(h.ctx, srv.URL, "me", "wrong"); reasonOf(err) != ReasonUnauthorized {
		t.Fatalf("wrong password: %v", err)
	}
	srv.NoBook = true
	if _, err := h.w.Contacts(h.ctx, srv.URL, "me", "app-pass"); reasonOf(err) != ReasonNoAddressBook {
		t.Fatalf("no address book: %v", err)
	}
	// A calendar server without contacts.
	if _, err := h.w.Contacts(h.ctx, h.srv.URL, "me", "app-pass"); reasonOf(err) != ReasonNoAddressBook {
		t.Fatalf("calendars only: %v", err)
	}
}

// Photos make an answer too large: the batch shrinks, one card too large is left out.
func TestContactsWithPhotos(t *testing.T) {
	h := newHarness(t)
	photo := func(n int) string { return "PHOTO;ENCODING=b:" + strings.Repeat("A", n) + "\r\n" }
	cards := []string{vcard("Huge", photo(MaxBody))}
	for i := range 6 {
		cards = append(cards, vcard(fmt.Sprint(i), photo(MaxBody/3)))
	}
	srv := calsynctest.NewContacts(cards...)
	defer srv.Close()
	got, err := h.w.Contacts(h.ctx, srv.URL, "me", "app-pass")
	if err != nil || len(got) != 6 {
		t.Fatalf("%d contacts, %v", len(got), err)
	}
}

// What one read holds is bounded in bytes too, not only in contacts.
func TestContactsTooMuchText(t *testing.T) {
	h := newHarness(t)
	note := "NOTE:" + strings.Repeat("A", 10_000) + "\r\n"
	cards := make([]string, maxContactsText/10_000+1)
	for i := range cards {
		cards[i] = vcard("Ada", note)
	}
	srv := calsynctest.NewContacts(cards...)
	defer srv.Close()
	if _, err := h.w.Contacts(h.ctx, srv.URL, "me", "app-pass"); reasonOf(err) != ReasonTooManyContacts {
		t.Fatalf("%v", err)
	}
}

func TestContactsStart(t *testing.T) {
	for in, want := range map[string]string{
		"https://caldav.icloud.com/": "https://contacts.icloud.com/", "https://me.com": "https://contacts.icloud.com/",
		"https://caldav.fastmail.com/x": "https://carddav.fastmail.com/", "https://noticloud.com/": "https://noticloud.com/",
	} {
		if got := contactsStart(in); got != want {
			t.Errorf("%s: %s, want %s", in, got, want)
		}
	}
	got := contactsCandidates("https://caldav.example.org:8443/dav")
	want := []string{"https://caldav.example.org:8443/dav", "https://caldav.example.org:8443/.well-known/carddav", "https://carddav.example.org:8443/.well-known/carddav"}
	if !slices.Equal(got, want) {
		t.Fatalf("%v", got)
	}
}
