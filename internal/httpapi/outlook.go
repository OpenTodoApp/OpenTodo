package httpapi

import (
	"bytes"
	"crypto/sha256"
	"embed"
	"fmt"
	"net/http"
	"net/url"
	"path"
	"strings"
	"text/template"
)

// The Outlook add-in (OpenSpec change outlook-add-in): every server offers its
// own add-in, a manifest made for its origin and three small public pages that
// Outlook loads. The pages are static and read nothing from the store; the
// add-in only opens the capture screen (/share), where the person saves.

//go:embed outlook
var outlookFiles embed.FS

var outlookManifest = template.Must(template.ParseFS(outlookFiles, "outlook/manifest.xml"))

// outlookCDN is where Outlook requires office.js to come from (D5).
const outlookCDN = "https://officeapis.public.onecdn.static.microsoft"

// outlookFrameAncestors are the Outlook on the web origins that frame the
// add-in's command page (D5); the desktop apps load it in their own web view.
var outlookFrameAncestors = []string{
	"https://outlook.office.com",
	"https://outlook.office365.com",
	"https://outlook.live.com",
	"https://outlook.cloud.microsoft",
}

// outlookCSP is the policy of the add-in's pages only; every other page keeps
// the app's policy with frame-ancestors 'none'.
var outlookCSP = "default-src 'none'; script-src 'self' " + outlookCDN + "; connect-src 'self' " + outlookCDN +
	"; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors " +
	strings.Join(outlookFrameAncestors, " ")

// outlookPublic names the files the public route serves; anything else is a 404.
var outlookPublic = map[string]string{
	"command.html": "text/html; charset=utf-8",
	"command.js":   "text/javascript; charset=utf-8",
	"done.html":    "text/html; charset=utf-8",
	"done.js":      "text/javascript; charset=utf-8",
	"open.html":    "text/html; charset=utf-8",
	"open.js":      "text/javascript; charset=utf-8",
	"icon-16.png":  "image/png",
	"icon-25.png":  "image/png",
	"icon-32.png":  "image/png",
	"icon-48.png":  "image/png",
	"icon-64.png":  "image/png",
	"icon-80.png":  "image/png",
	"icon-128.png": "image/png",
}

func (s *Server) registerOutlookRoutes(mux *routes) {
	mux.handle("GET /outlook/manifest.xml", signedIn, s.handleOutlookManifest)
	mux.handle("GET /outlook/{file}", public("Outlook loads the add-in's pages and icons without the server's cookies; they are static and carry no data"), s.handleOutlookFile)
}

// outlookAddinID is the manifest's id: the same for every download from one
// origin, so a new download replaces the installed add-in (D1).
func outlookAddinID(origin string) string {
	h := sha256.Sum256([]byte("opentodo-outlook-add-in\x00" + origin))
	h[6] = h[6]&0x0f | 0x50
	h[8] = h[8]&0x3f | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", h[0:4], h[4:6], h[6:8], h[8:10], h[10:16])
}

// handleOutlookManifest writes the add-in's manifest for this server's origin.
// Outlook only loads add-ins over https.
func (s *Server) handleOutlookManifest(w http.ResponseWriter, r *http.Request) {
	origin := s.publicOrigin(r)
	u, err := url.Parse(origin)
	if err != nil || u.Scheme != "https" || u.Host == "" {
		writeError(w, http.StatusConflict, "outlook_needs_https", "Outlook only loads add-ins from an https address")
		return
	}
	var buf bytes.Buffer
	if err := outlookManifest.Execute(&buf, struct{ Origin, ID string }{u.Scheme + "://" + u.Host, outlookAddinID(origin)}); err != nil {
		s.internal(w, err)
		return
	}
	h := w.Header()
	h.Set("Content-Type", "application/xml; charset=utf-8")
	h.Set("Content-Disposition", `attachment; filename="opentodo-outlook.xml"`)
	h.Set("Cache-Control", "no-store")
	_, _ = w.Write(buf.Bytes())
}

// handleOutlookFile serves the add-in's static pages, scripts and icons, the
// only pages Outlook's own origins may frame.
func (s *Server) handleOutlookFile(w http.ResponseWriter, r *http.Request) {
	name := path.Base(r.PathValue("file"))
	ctype, ok := outlookPublic[name]
	if !ok {
		http.NotFound(w, r)
		return
	}
	body, err := outlookFiles.ReadFile("outlook/" + name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	h := w.Header()
	h.Set("Content-Type", ctype)
	h.Set("Content-Security-Policy", outlookCSP)
	// Browsers that read both would let DENY win over frame-ancestors.
	h.Del("X-Frame-Options")
	h.Set("Cache-Control", "public, max-age=3600")
	_, _ = w.Write(body)
}
