package httpapi

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/calsync"
	ob "github.com/OpenTodoApp/opentodo/internal/outbound"
	"github.com/OpenTodoApp/opentodo/internal/persons"
)

// handlePeopleContacts reads an address book for the person who asked (OpenSpec
// change people-address-book): nothing of it is kept, and a password typed for
// it neither.
func (s *Server) handlePeopleContacts(w http.ResponseWriter, r *http.Request) {
	ctx, uid := r.Context(), userFrom(r.Context()).ID
	var in struct {
		ConnectionID string `json:"connection_id,omitempty"`
		ServerURL    string `json:"server_url,omitempty"`
		Username     string `json:"username,omitempty"`
		Password     string `json:"password,omitempty"`
	}
	if err := readJSON(r, &in); err != nil {
		badBodyWith(w, err, "invalid_input", `body must be {"connection_id": "..."} or {"server_url": "...", "username": "...", "password": "..."}`)
		return
	}
	start, read := "", func() ([]persons.Contact, error) {
		return s.calsync.Contacts(ctx, in.ServerURL, in.Username, in.Password)
	}
	if in.ConnectionID != "" {
		// Its password was given for calendars: a token must not turn it into the address book.
		if sessionFrom(ctx) == nil {
			writeError(w, http.StatusForbidden, "session_required", "a connected account's contacts need a signed-in browser session, not an API token; give server_url, username and password instead")
			return
		}
		c, err := s.calsync.Store.Get(ctx, uid, in.ConnectionID)
		if errors.Is(err, calsync.ErrNotFound) {
			writeError(w, http.StatusNotFound, "not_found", "calendar connection not found")
			return
		}
		if err != nil {
			s.internal(w, err)
			return
		}
		if c.Provider != calsync.ProviderCalDAV {
			writeFieldError(w, "connection_id", "contacts are read from CalDAV accounts, not from Google or Microsoft")
			return
		}
		start, read = c.ServerURL, func() ([]persons.Contact, error) { return s.calsync.ConnectionContacts(ctx, c) }
	} else {
		in.ServerURL, in.Username = strings.TrimSpace(in.ServerURL), strings.TrimSpace(in.Username)
		switch {
		case in.ServerURL == "" || len(in.ServerURL) > ob.MaxURLLength:
			writeFieldError(w, "server_url", "enter the server's address, a host name or your email address")
			return
		case in.Username == "" || len(in.Username) > maxCalsyncUser:
			writeFieldError(w, "username", "enter the username")
			return
		case in.Password == "" || len(in.Password) > maxCalsyncSecret:
			writeFieldError(w, "password", "enter an app password")
			return
		}
		var err error
		if start, err = calsync.StartURL(in.ServerURL); err != nil {
			s.contactsError(w, err)
			return
		}
	}
	if s.privateHost(ctx, start) {
		s.contactsError(w, &calsync.Error{Reason: calsync.ReasonPrivateTarget})
		return
	}
	if !s.calsyncLimiter.allow(uid) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many checks of your accounts; try again later")
		return
	}
	// The read may take most of the server's 60 s WriteTimeout.
	_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(calsync.ContactsTimeout + 30*time.Second))
	contacts, err := read()
	if err != nil {
		s.contactsError(w, err)
		return
	}
	s.audit.Record(ctx, audit.ContactsRead(uid, in.ConnectionID, len(contacts)))
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, map[string]any{"contacts": contacts})
}

func (s *Server) contactsError(w http.ResponseWriter, err error) {
	if ce, ok := errors.AsType[*calsync.Error](err); ok {
		switch ce.Reason {
		case calsync.ReasonUnauthorized, calsync.ReasonSecretMissing:
			writeError(w, http.StatusBadRequest, "contacts_refused", "the server refused the username or the app password")
			return
		case calsync.ReasonNoAddressBook:
			writeError(w, http.StatusBadRequest, "no_address_book", "this account has no address book")
			return
		case calsync.ReasonTooManyContacts:
			writeError(w, http.StatusBadRequest, "too_many_contacts", "this address book has more than 5,000 contacts")
			return
		case calsync.ReasonPrivateTarget:
		default:
			writeError(w, http.StatusBadGateway, "contacts_unreachable", ce.Reason) // the reason code, e.g. timeout or http_500
			return
		}
	}
	s.remoteError(w, err)
}
