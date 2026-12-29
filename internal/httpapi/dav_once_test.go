package httpapi

import (
	"strings"
	"testing"
)

// A request of at most 1 MB must not make an answer many times its size: a
// report names each task or card once, and each of its properties once,
// however often the client repeats them.
func TestDavAnswersEachResourceOnce(t *testing.T) {
	e, calendars, phone := contactsSetup(t)
	resp, task := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Water", "description": strings.Repeat("d", 20_000)})
	e.mustStatus(resp, 201, task)
	resp, person := e.do("POST", "/api/v1/people", map[string]any{"name": "Marta Ferri"})
	e.mustStatus(resp, 201, person)

	const times = 200
	for _, c := range []struct {
		name, report, data, dir, file string
		client                        *davClient
	}{
		{"calendar", "calendar", `<c:calendar-data xmlns:c="urn:ietf:params:xml:ns:caldav"/>`, calendars.cal("inbox"), task["id"].(string) + ".ics", calendars},
		{"contacts", "addressbook", `<c:address-data xmlns:c="urn:ietf:params:xml:ns:carddav"/>`, phone.book(), person["id"].(string) + ".vcf", phone},
	} {
		ns := map[string]string{"calendar": "caldav", "addressbook": "carddav"}[c.report]
		ask := func(props, hrefs string) string {
			_, body := c.client.must("REPORT", c.dir, `<r:`+c.report+`-multiget xmlns:d="DAV:" xmlns:r="urn:ietf:params:xml:ns:`+ns+`"><d:prop><d:getetag/>`+props+`</d:prop>`+hrefs+`</r:`+c.report+`-multiget>`, 207, "Depth", "1")
			return body
		}
		href := "<d:href>" + c.dir + c.file + "</d:href>"
		// The same address written another way is the same resource.
		escaped := "<d:href>" + c.dir + strings.Replace(c.file, ".", "%2E", 1) + "</d:href>"
		missing := "<d:href>" + c.dir + "nobody</d:href>"
		once := ask(c.data, href+missing)
		if !strings.Contains(once, "BEGIN:V") || !strings.Contains(once, "404") {
			t.Fatalf("%s: %s", c.name, once)
		}
		if again := ask(strings.Repeat(c.data, times), strings.Repeat(href+escaped, times)+missing); again != once {
			t.Errorf("%s: asked %d times over, the answer grew from %d to %d bytes", c.name, times, len(once), len(again))
		}
	}
}
