package httpapi

import (
	"encoding/xml"
	"strings"
	"testing"
)

// The Outlook add-in (OpenSpec change outlook-add-in).

func TestOutlookManifestForThisServer(t *testing.T) {
	e := newEnvWithBase(t, "https://todo.example.com", true)
	e.register("owner@example.com")
	var ids []string
	for range 2 {
		resp, body := e.raw("GET", "/outlook/manifest.xml", nil)
		if resp.StatusCode != 200 {
			t.Fatalf("status %d: %s", resp.StatusCode, body)
		}
		if ct := resp.Header.Get("Content-Type"); !strings.HasPrefix(ct, "application/xml") {
			t.Fatalf("content type %q", ct)
		}
		if cd := resp.Header.Get("Content-Disposition"); !strings.Contains(cd, "attachment") {
			t.Fatalf("content disposition %q", cd)
		}
		var m struct {
			ID string `xml:"Id"`
		}
		if err := xml.Unmarshal(body, &m); err != nil {
			t.Fatalf("not XML: %v", err)
		}
		ids = append(ids, m.ID)
		s := string(body)
		if strings.Contains(s, "{{") || strings.Count(s, "https://todo.example.com/outlook/") < 10 {
			t.Fatalf("manifest does not name this server everywhere:\n%s", s)
		}
		for _, u := range strings.Split(s, `"https://`)[1:] {
			if !strings.HasPrefix(u, "todo.example.com/") {
				t.Fatalf("manifest names another host: %q", u[:min(40, len(u))])
			}
		}
	}
	if ids[0] != ids[1] || len(ids[0]) != 36 {
		t.Fatalf("ids %q", ids)
	}
	if outlookAddinID("https://other.example.com") == ids[0] {
		t.Fatal("two origins share an id")
	}
}

func TestOutlookManifestSignedOut(t *testing.T) {
	e := newEnvWithBase(t, "https://todo.example.com", true)
	resp, body := e.raw("GET", "/outlook/manifest.xml", nil)
	if resp.StatusCode != 401 || strings.Contains(string(body), "OfficeApp") {
		t.Fatalf("status %d: %s", resp.StatusCode, body)
	}
}

func TestOutlookManifestNeedsHTTPS(t *testing.T) {
	e := newEnvWithBase(t, "", true)
	e.register("owner@example.com")
	resp, body := e.raw("GET", "/outlook/manifest.xml", nil)
	if resp.StatusCode != 409 || !strings.Contains(string(body), "outlook_needs_https") {
		t.Fatalf("status %d: %s", resp.StatusCode, body)
	}
}

func TestOutlookPagesFramedOnlyByOutlook(t *testing.T) {
	e := newEnvWithBase(t, "https://todo.example.com", true)
	for _, f := range []string{"command.html", "command.js", "done.html", "done.js", "open.html", "open.js", "icon-80.png"} {
		resp, body := e.raw("GET", "/outlook/"+f, nil)
		if resp.StatusCode != 200 || len(body) == 0 {
			t.Fatalf("%s: status %d", f, resp.StatusCode)
		}
		csp := resp.Header.Get("Content-Security-Policy")
		if !strings.Contains(csp, "frame-ancestors https://outlook.office.com ") || strings.Contains(csp, "frame-ancestors 'none'") || strings.Contains(csp, "*") {
			t.Fatalf("%s: csp %q", f, csp)
		}
		if resp.Header.Get("X-Frame-Options") != "" {
			t.Fatalf("%s: X-Frame-Options still set", f)
		}
	}
	for _, f := range []string{"manifest.xml.bak", "outlook.go", "..%2Frouter.go", "missing.png"} {
		if resp, _ := e.raw("GET", "/outlook/"+f, nil); resp.StatusCode != 404 && resp.StatusCode != 401 {
			t.Fatalf("%s: status %d", f, resp.StatusCode)
		}
	}
	// Every other page still refuses frames.
	resp, _ := e.raw("GET", "/healthz", nil)
	if resp.Header.Get("X-Frame-Options") != "DENY" {
		t.Fatalf("healthz X-Frame-Options %q", resp.Header.Get("X-Frame-Options"))
	}
}

func TestOutlookPagesNeverSendAnything(t *testing.T) {
	// The add-in's scripts make no request of their own and never touch
	// attachments; the text goes to the dialog by Outlook's messaging (D6).
	for _, f := range []string{"command.js", "open.js", "done.js"} {
		js, err := outlookFiles.ReadFile("outlook/" + f)
		if err != nil {
			t.Fatal(err)
		}
		for _, banned := range []string{"attachments", "fetch(", "XMLHttpRequest", "sendBeacon", "WebSocket", "localStorage"} {
			if strings.Contains(string(js), banned) {
				t.Fatalf("%s uses %q", f, banned)
			}
		}
	}
	js, _ := outlookFiles.ReadFile("outlook/command.js")
	if !strings.Contains(string(js), "/outlook/open.html?") || strings.Contains(string(js), "q.set('body'") {
		t.Fatal("command.js must hand the text over by messaging, never in the address")
	}
}
