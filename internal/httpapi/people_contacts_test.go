package httpapi

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/calsync/calsynctest"
)

const contactsPath = "/api/v1/people/contacts"

// people-address-book D1 to D3 over HTTP.
func TestPeopleContacts(t *testing.T) {
	e, _ := calsyncEnv(t)
	book := calsynctest.NewContacts("BEGIN:VCARD\r\nFN:Ada Lovelace\r\nEMAIL:ada@example.org\r\nEND:VCARD\r\n", "BEGIN:VCARD\r\nFN:Bo\r\nEND:VCARD\r\n")
	t.Cleanup(book.Close)
	typed := map[string]any{"server_url": book.URL, "username": "me", "password": "app-pass"}
	refused := func(c *env, body any, status int, code string, headers ...string) {
		t.Helper()
		asked := len(book.Methods())
		resp, out := c.do("POST", contactsPath, body, headers...)
		if resp.StatusCode != status || errCode(out) != code {
			t.Fatalf("%v = %d %v, want %d %s", body, resp.StatusCode, out, status, code)
		}
		if code != "contacts_refused" && len(book.Methods()) != asked {
			t.Fatalf("%s: the server was asked", code)
		}
	}
	refused(e, typed, 404, "calendar_sync_disabled")
	calsyncOn(t, e)
	refused(newClientAt(e, "10.9.9.12"), typed, 401, "unauthorized")
	refused(e, typed, 400, "private_target")
	allowPrivateTargets(t, e)
	refused(e, map[string]any{"server_url": book.URL, "username": "me"}, 400, "invalid_input")
	refused(e, map[string]any{"connection_id": "nobody's"}, 404, "not_found")
	refused(e, map[string]any{"server_url": book.URL, "username": "me", "password": "wrong"}, 400, "contacts_refused")

	resp, out := e.do("POST", contactsPath, typed)
	e.mustStatus(resp, 200, out)
	raw, _ := json.Marshal(out["contacts"])
	if len(out["contacts"].([]any)) != 2 || !strings.Contains(string(raw), `"value":"ada@example.org"`) || resp.Header.Get("Cache-Control") != "no-store" {
		t.Fatalf("contacts = %s", raw)
	}
	// Nothing of it is kept: no person, no connection, no name in the audit log.
	var people, conns, events int
	e.db.QueryRow(`SELECT COUNT(*) FROM ops WHERE entity = 'person'`).Scan(&people)
	e.db.QueryRow(`SELECT COUNT(*) FROM calsync_connections`).Scan(&conns)
	e.db.QueryRow(`SELECT COUNT(*) FROM audit_events WHERE name = 'contacts.read' AND details LIKE '%"2"%' AND details NOT LIKE '%Ada%'`).Scan(&events)
	if people != 0 || conns != 0 || events != 1 {
		t.Fatalf("kept %d people, %d connections, %d events", people, conns, events)
	}

	// A connected account: for a session, not for a token, and nobody else's.
	cal := calsynctest.New()
	t.Cleanup(cal.Close)
	resp, out = e.do("POST", "/api/v1/calendar-sync/connections", map[string]any{"server_url": cal.URL, "username": "me", "password": "app-pass"})
	e.mustStatus(resp, 201, out)
	id := connOf(out)["id"].(string)
	stored := map[string]any{"connection_id": id}
	refused(e, stored, 400, "no_address_book")
	if _, err := e.db.Exec(`UPDATE calsync_connections SET server_url = ? WHERE id = ?`, book.URL, id); err != nil {
		t.Fatal(err)
	}
	c := e.bearerClient()
	refused(c, stored, 403, "session_required", bearer(e.token("full"))...)
	refused(c, typed, 403, "insufficient_scope", bearer(e.token("read"))...)
	refused(c, typed, 403, "insufficient_scope", bearer(e.token("agent"))...)
	resp, out = c.do("POST", contactsPath, typed, bearer(e.token("full"))...)
	c.mustStatus(resp, 200, out)
	resp, out = e.do("POST", contactsPath, stored)
	e.mustStatus(resp, 200, out)
	if len(out["contacts"].([]any)) != 2 {
		t.Fatalf("stored = %v", out)
	}
	m, _ := e.member("m@example.com", "198.51.100.33")
	refused(m, stored, 404, "not_found")

	// An old session confirms first.
	e.staleSessions()
	refused(e, typed, 403, "reauth_required")
}
