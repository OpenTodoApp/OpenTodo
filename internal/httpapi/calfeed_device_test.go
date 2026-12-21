package httpapi

import (
	"testing"
)

// Calendars from a device over HTTP (OpenSpec change device-calendars, tasks 2.1–2.4).

func deviceUpload(hash string, occ ...map[string]any) map[string]any {
	if occ == nil {
		occ = []map[string]any{}
	}
	return map[string]any{"deviceId": "phone-1", "from": "2026-09-15", "to": "2027-01-13", "hash": hash, "occurrences": occ}
}

func deviceMeeting(uid, summary string) map[string]any {
	m := map[string]any{"uid": uid, "instance": "2026-10-19T14:00Z",
		"start": map[string]any{"date": "2026-10-19", "time": "10:00", "tz": "America/New_York"},
		"end":   map[string]any{"date": "2026-10-19", "time": "10:30", "tz": "America/New_York"}}
	if summary != "" {
		m["summary"] = summary
	}
	return m
}

func TestDeviceCalendarUpload(t *testing.T) {
	e := ownerEnv(t)
	// Off: the upload route answers 404 like the rest of calendar feeds.
	resp, out := e.do("PUT", "/api/v1/calendar-feeds/subscriptions/x/occurrences", deviceUpload("h"))
	if resp.StatusCode != 404 || errCode(out) != "feeds_disabled" {
		t.Fatalf("off = %d %v", resp.StatusCode, out)
	}
	feedsOn(t, e)
	body := map[string]any{"device": map[string]any{"id": "phone-1", "name": "iPhone", "calendarId": "work"}, "name": "Work", "color": "blue"}
	resp, out = e.do("POST", "/api/v1/calendar-feeds/subscriptions", body)
	e.mustStatus(resp, 201, out)
	sub := out["subscription"].(map[string]any)
	id := sub["id"].(string)
	if sub["source"] != "device" || sub["deviceName"] != "iPhone" || sub["url"] != "" || sub["lastFetchAt"] != nil {
		t.Fatalf("created = %v", sub)
	}
	// The same calendar from the same device is the same subscription.
	resp, out = e.do("POST", "/api/v1/calendar-feeds/subscriptions", body)
	e.mustStatus(resp, 200, out)
	if out["subscription"].(map[string]any)["id"] != id {
		t.Fatal("a second subscription for the same calendar")
	}
	// Malformed sources.
	for _, bad := range []map[string]any{
		{"device": map[string]any{"id": "phone-1", "name": "iPhone"}},
		{"url": "https://cal.example/a.ics", "device": map[string]any{"id": "p", "calendarId": "c"}},
		{"name": "nothing"},
	} {
		if resp, out := e.do("POST", "/api/v1/calendar-feeds/subscriptions", bad); resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Fatalf("%v = %d %v", bad, resp.StatusCode, out)
		}
	}

	path := "/api/v1/calendar-feeds/subscriptions/" + id + "/occurrences"
	resp, out = e.do("PUT", path, deviceUpload("h1", deviceMeeting("m1", "1:1 with Dana"), deviceMeeting("m2", "Standup")))
	e.mustStatus(resp, 200, out)
	resp, out = e.do("GET", "/api/v1/calendar-feeds/events?from=2026-10-19&to=2026-10-19", nil)
	e.mustStatus(resp, 200, out)
	if n := len(out["events"].([]any)); n != 2 {
		t.Fatalf("events = %d", n)
	}
	ev := out["events"].([]any)[0].(map[string]any)
	if ev["rev"] != nil || ev["access"] != nil {
		t.Fatalf("a device event is editable: %v", ev)
	}
	var info map[string]any
	for _, s := range out["subscriptions"].([]any) {
		if s.(map[string]any)["id"] == id {
			info = s.(map[string]any)
		}
	}
	if info["source"] != "device" || info["deviceName"] != "iPhone" || info["lastSuccessAt"] == nil {
		t.Fatalf("subscription entry = %v", info)
	}
	// A deleted meeting is gone after the next upload.
	resp, out = e.do("PUT", path, deviceUpload("h2", deviceMeeting("m2", "Standup")))
	e.mustStatus(resp, 200, out)
	_, out = e.do("GET", "/api/v1/calendar-feeds/events?from=2026-10-19&to=2026-10-19", nil)
	if n := len(out["events"].([]any)); n != 1 {
		t.Fatalf("after delete = %d", n)
	}

	// Errors: window, another device, a URL subscription's field, unknown stop reason.
	wide := deviceUpload("h3")
	wide["to"] = "2027-06-01"
	if resp, out := e.do("PUT", path, wide); resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("wide = %d %v", resp.StatusCode, out)
	}
	other := deviceUpload("h3")
	other["deviceId"] = "laptop"
	if resp, out := e.do("PUT", path, other); resp.StatusCode != 409 || errCode(out) != "conflict" {
		t.Fatalf("other device = %d %v", resp.StatusCode, out)
	}
	if resp, out := e.do("PATCH", "/api/v1/calendar-feeds/subscriptions/"+id, map[string]any{"url": "https://cal.example/a.ics"}); resp.StatusCode != 400 {
		t.Fatalf("url on device = %d %v", resp.StatusCode, out)
	}
	if resp, out := e.do("PATCH", "/api/v1/calendar-feeds/subscriptions/"+id, map[string]any{"stoppedReason": "bored"}); resp.StatusCode != 400 {
		t.Fatalf("stop reason = %d %v", resp.StatusCode, out)
	}

	// Busy only: titles refused, stop reason set and cleared by an upload.
	resp, out = e.do("PATCH", "/api/v1/calendar-feeds/subscriptions/"+id, map[string]any{"busyOnly": true, "stoppedReason": "device_access"})
	e.mustStatus(resp, 200, out)
	if s := out["subscription"].(map[string]any); s["busyOnly"] != true || s["stoppedReason"] != "device_access" {
		t.Fatalf("patched = %v", s)
	}
	if resp, out := e.do("PUT", path, deviceUpload("h4", deviceMeeting("m2", "Standup"))); resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("titles on busy only = %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("PUT", path, deviceUpload("h4", deviceMeeting("m2", "")))
	e.mustStatus(resp, 200, out)
	_, out = e.do("GET", "/api/v1/calendar-feeds/subscriptions", nil)
	if s := out["subscriptions"].([]any)[0].(map[string]any); s["stoppedReason"] != "" {
		t.Fatalf("stop kept after upload: %v", s)
	}

	// Another account, a read token, no credentials.
	m, _ := e.member("m@example.com", "198.51.100.30")
	if resp, _ := m.do("PUT", path, deviceUpload("h5")); resp.StatusCode != 404 {
		t.Fatalf("foreign = %d", resp.StatusCode)
	}
	read := e.token("read")
	c := e.bearerClient()
	if resp, out := c.do("PUT", path, deviceUpload("h5"), bearer(read)...); resp.StatusCode != 403 || errCode(out) != "insufficient_scope" {
		t.Fatalf("read token = %d %v", resp.StatusCode, out)
	}
	anon := newClientAt(e, "10.9.9.11")
	if resp, _ := anon.do("PUT", path, deviceUpload("h5")); resp.StatusCode != 401 {
		t.Fatalf("anonymous = %d", resp.StatusCode)
	}

	// Disabled: no uploads, no events.
	resp, out = e.do("PATCH", "/api/v1/calendar-feeds/subscriptions/"+id, map[string]any{"enabled": false})
	e.mustStatus(resp, 200, out)
	if resp, out := e.do("PUT", path, deviceUpload("h6")); resp.StatusCode != 409 {
		t.Fatalf("disabled = %d %v", resp.StatusCode, out)
	}
}

// A device calendar shared with a workspace: members read its events and its
// device's name, never its device ids or hash, and cannot upload to it.
func TestDeviceCalendarShared(t *testing.T) {
	sc := newSharedCalendar(t)
	body := map[string]any{"device": map[string]any{"id": "phone-1", "name": "iPhone", "calendarId": "work"}, "name": "Work", "workspaceId": sc.family}
	sub := sc.alice.expect("POST", subsPath, body, 201, "")["subscription"].(map[string]any)
	id := sub["id"].(string)
	if sub["workspaceId"] != sc.family || sub["deviceId"] != "phone-1" {
		t.Fatalf("created = %v", sub)
	}
	path := subsPath + "/" + id + "/occurrences"
	sc.alice.expect("PUT", path, deviceUpload("h1", deviceMeeting("m1", "Standup")), 200, "")

	list := sc.reads(sc.bob, "School,Work", 3) // two School events and the Standup
	got := list["subscriptions"].([]any)[1].(map[string]any)
	if got["mine"] != false || got["source"] != "device" || got["deviceName"] != "iPhone" ||
		got["deviceId"] != nil || got["deviceCalendarId"] != nil || got["uploadHash"] != nil {
		t.Fatalf("bob sees %v", got)
	}
	sc.bob.expect("PUT", path, deviceUpload("h2"), 403, "forbidden")
	sc.bob.expect("PATCH", subsPath+"/"+id, map[string]any{"busyOnly": true}, 403, "forbidden")
}
