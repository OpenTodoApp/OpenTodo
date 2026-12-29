package davroutes

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/caldav"
	"github.com/OpenTodoApp/opentodo/internal/davpush"
	"github.com/OpenTodoApp/opentodo/internal/daypart"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/syncscope"
)

// davCompliance is the DAV header of every CalDAV answer. extended-mkcol: iOS
// Reminders and Planify create a list with MKCOL (RFC 5689, #1432;
// caldav-extended-mkcol D3).
const davCompliance = "1, 3, calendar-access, extended-mkcol"

// InboxCalendar is the path segment of the Inbox calendar (tasks without a project).
const InboxCalendar = "inbox"

// davPath is a parsed /dav/ path.
type davPath struct {
	kind     string // root, principal, home, calendar, resource
	calendar string // inbox or a project id
	name     string // resource name (calendar member)
}

const (
	kindRoot      = "root"
	kindPrincipal = "principal"
	kindHome      = "home"
	kindCalendar  = "calendar"
	kindResource  = "resource"
)

// parseDavPath resolves a request path for user uid; ok is false for anything
// outside the user's own tree (other users' ids answer 404, never 403).
func parseDavPath(p, uid string) (davPath, bool) {
	rest, ok := strings.CutPrefix(p, "/dav")
	if !ok {
		return davPath{}, false
	}
	rest = strings.Trim(rest, "/")
	if rest == "" {
		return davPath{kind: kindRoot}, true
	}
	seg := strings.Split(rest, "/")
	switch {
	case seg[0] == "push" && len(seg) == 2 && seg[1] != "":
		return davPath{kind: kindPush, name: seg[1]}, true
	case seg[0] == "principals" && len(seg) == 2 && seg[1] == uid:
		return davPath{kind: kindPrincipal}, true
	case seg[0] == "calendars" && len(seg) >= 2 && seg[1] == uid:
		switch len(seg) {
		case 2:
			return davPath{kind: kindHome}, true
		case 3:
			return davPath{kind: kindCalendar, calendar: seg[2]}, seg[2] != ""
		case 4:
			return davPath{kind: kindResource, calendar: seg[2], name: seg[3]}, seg[2] != "" && seg[3] != ""
		}
	}
	return davPath{}, false
}

func principalHref(uid string) string { return "/dav/principals/" + uid + "/" }
func homeHref(uid string) string      { return "/dav/calendars/" + uid + "/" }
func calendarHref(uid, cal string) string {
	return homeHref(uid) + url.PathEscape(cal) + "/"
}
func resourceHref(uid, cal, name string) string { return calendarHref(uid, cal) + url.PathEscape(name) }

// handleDAV is the CalDAV endpoint: 404 while disabled (before any
// authentication), a redirect for the well-known address, then Basic auth.
func (s *Server) handleDAV(w http.ResponseWriter, r *http.Request) {
	if !s.caldavOn.On(r.Context()) {
		http.NotFound(w, r)
		return
	}
	if strings.HasPrefix(r.URL.Path, "/.well-known/") {
		s.davRedirect(w, r, "/dav/")
		return
	}
	u, ap, ok := s.davAuth(w, r)
	if !ok {
		return
	}
	// End-to-end encryption (OpenSpec `e2ee`): calendar clients can neither read
	// ciphertext titles nor write ciphertext back, and serving placeholders would
	// let a client overwrite real titles with them. The endpoint refuses the
	// account explicitly instead.
	if on, err := s.encryptionEnabled(r.Context(), u.ID); err != nil {
		s.log.Error("caldav encryption check failed", "err", err)
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	} else if on {
		http.Error(w, "CalDAV is not available for accounts with end-to-end encryption", http.StatusForbidden)
		return
	}
	if ap.Contacts {
		s.handleContacts(w, r, u, ap)
		return
	}
	w.Header().Set("DAV", s.davHeader(r.Context()))
	p, ok := parseDavPath(r.URL.Path, u.ID)
	if !ok {
		http.NotFound(w, r)
		return
	}
	d := &davRequest{s: s, w: w, r: r, user: u, device: "caldav:" + ap.ID, appPassword: ap.ID, path: p, scope: ap.Scope, events: ap.Events}
	if p.kind == kindPush {
		if r.Method != http.MethodDelete {
			w.Header().Set("Allow", "DELETE")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		d.pushUnregister()
		return
	}
	if r.Method == http.MethodPut || r.Method == http.MethodDelete {
		// A write that names registrations in Push-Dont-Notify does not wake them (caldav-push D5).
		sw := &statusWriter{ResponseWriter: w}
		d.w = sw
		// The cursor before the write: only the write's own ops are skipped.
		var before int64 = -1
		if r.Header.Get("Push-Dont-Notify") != "" {
			if c, err := s.sync.Cursor(d.ctx(), d.user.ID); err == nil {
				before = c
			}
		}
		defer func() {
			if sw.succeeded() && before >= 0 {
				d.pushDontNotify(before)
			}
		}()
	}
	switch r.Method {
	case http.MethodOptions:
		w.Header().Set("Allow", "OPTIONS, GET, HEAD, PUT, DELETE, PROPFIND, PROPPATCH, REPORT, MKCALENDAR, MKCOL")
		w.WriteHeader(http.StatusOK)
	case "PROPFIND":
		d.propfind()
	case "REPORT":
		d.report()
	case http.MethodGet, http.MethodHead:
		d.get()
	case http.MethodPut:
		d.put()
	case http.MethodDelete:
		d.delete()
	case "MKCALENDAR":
		d.mkcalendar(false)
	case "MKCOL":
		d.mkcalendar(true)
	case "PROPPATCH":
		d.proppatch()
	case http.MethodPost:
		d.pushRegister()
	default:
		w.Header().Set("Allow", "OPTIONS, GET, HEAD, PUT, DELETE, PROPFIND, PROPPATCH, REPORT, MKCALENDAR, MKCOL")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
	}
}

// davRedirect sends a client to a CalDAV path with an absolute Location:
// Apple's clients lose the scheme and port of a relative one and then probe
// the host root (issue #249). The origin is the configured base URL or, on a
// LAN install without one, the origin the client asked for.
func (s *Server) davRedirect(w http.ResponseWriter, r *http.Request, path string) {
	http.Redirect(w, r, s.publicOrigin(r)+path, http.StatusMovedPermanently)
}

// handleDAVRoot answers the discovery probes a client makes outside /dav/: an
// OPTIONS on the host root reports the DAV capabilities, a PROPFIND on the root
// is redirected to /dav/, and /principals/… to the same path under /dav/. While
// CalDAV is disabled the root behaves as the web app did (405) and /principals/
// is unknown (404), so nothing reveals the endpoint.
func (s *Server) handleDAVRoot(w http.ResponseWriter, r *http.Request) {
	enabled := s.caldavOn.On(r.Context())
	if strings.HasPrefix(r.URL.Path, "/principals") {
		if !enabled {
			http.NotFound(w, r)
			return
		}
		s.davRedirect(w, r, "/dav"+r.URL.Path)
		return
	}
	if !enabled {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if r.Method == http.MethodOptions {
		w.Header().Set("DAV", davCompliance+", addressbook")
		w.Header().Set("Allow", "OPTIONS, PROPFIND")
		w.WriteHeader(http.StatusOK)
		return
	}
	s.davRedirect(w, r, "/dav/")
}

// davRequest carries one authenticated CalDAV request.
type davRequest struct {
	s      *Server
	w      http.ResponseWriter
	r      *http.Request
	user   *auth.User
	device string
	// appPassword is the id of the app password the request signed in with.
	appPassword string
	path        davPath
	view        *davView
	// scope is the app password's part of the account (sync-scope): calendars
	// outside it are not listed and answer 404, so nothing in them is read or
	// written.
	scope syncscope.Scope
	// events: the app password shows tasks as events (caldav-events).
	events bool
}

func (d *davRequest) ctx() context.Context { return d.r.Context() }

func (d *davRequest) fail(err error) {
	d.s.log.Error("caldav request failed", "method", d.r.Method, "err", err)
	http.Error(d.w, "internal error", http.StatusInternalServerError)
}

func (d *davRequest) precondition(code int, prefix, element string) {
	d.w.Header().Set("Content-Type", "application/xml; charset=utf-8")
	d.w.WriteHeader(code)
	_, _ = d.w.Write(caldav.ErrorBody(prefix, element))
}

func (d *davRequest) multistatus(m *caldav.Multistatus) {
	d.w.Header().Set("Content-Type", "application/xml; charset=utf-8")
	d.w.WriteHeader(http.StatusMultiStatus)
	_, _ = d.w.Write(m.Bytes())
}

// calendarVisible reports whether cal names a calendar of this user: the Inbox
// or a live, non-archived project, in the request's scope.
func (v *davView) calendarVisible(cal string) bool {
	if isInboxID(cal) {
		ws, ok := v.ws.inboxWorkspace(cal)
		return ok && v.scope.Includes(syncscope.Place{Workspace: ws})
	}
	p, ok := v.projects[cal]
	return ok && string(p["archived"]) != "true" && v.inScope(cal)
}

// inScope reports whether the request's scope covers a project's calendar.
func (v *davView) inScope(project string) bool {
	if v.scope.IsAll() {
		return true
	}
	place := syncscope.Place{Workspace: v.ws.part.Project(project)}
	for id, i := project, 0; id != "" && i < 64; i++ {
		place.Projects = append(place.Projects, id)
		id = idOf(v.projects[id]["parent_id"])
	}
	return v.scope.Includes(place)
}

// calendarIDs lists the visible calendars, Inbox first, projects by position.
func (v *davView) calendarIDs() []string {
	var out []string
	for _, cal := range v.ws.inboxes() {
		if v.calendarVisible(cal) {
			out = append(out, cal)
		}
	}
	var ps []opsync.Entity
	for id := range v.projects {
		if v.calendarVisible(id) {
			ps = append(ps, v.projects[id])
		}
	}
	sort.SliceStable(ps, func(i, j int) bool {
		pi, pj := numberOf(ps[i]["position"]), numberOf(ps[j]["position"])
		if pi != pj {
			return pi < pj
		}
		return idOf(ps[i]["id"]) < idOf(ps[j]["id"])
	})
	for _, p := range ps {
		out = append(out, idOf(p["id"]))
	}
	return out
}

// role is the user's role on a calendar: owner for the Inbox and personal
// projects, the membership role for shared ones.
func (v *davView) role(cal string) string {
	if r, ok := v.roles[cal]; ok {
		return r
	}
	return opsync.RoleOwner
}

// calendarOf is the calendar a live task is served in ("" when none: its
// project is archived, deleted or unknown).
func (v *davView) calendarOf(t opsync.Entity) string {
	pid := idOf(t["project_id"])
	if pid == "" {
		if cal := v.ws.inboxOf(v.ws.part.Task(idOf(t["id"]))); v.calendarVisible(cal) {
			return cal
		}
		return ""
	}
	if v.calendarVisible(pid) {
		return pid
	}
	return ""
}

func (v *davView) tasksIn(cal string) []opsync.Entity { return v.byCal[cal] }

func (v *davView) resourceName(id string) string {
	if n, ok := v.names[id]; ok {
		return n
	}
	return id + ".ics"
}

func (v *davView) uidOf(id string) string {
	if u, ok := v.uids[id]; ok {
		return u
	}
	return id
}

// find returns the live task stored under name in calendar cal, or nil.
func (v *davView) find(cal, name string) opsync.Entity { return v.byRes[cal+"\x00"+name] }

// taskByUID returns the live task with the given UID anywhere in the
// request's scope, or nil: a task outside it is never moved, made a parent or
// a blocker by a client that cannot see it.
func (v *davView) taskByUID(uid string) opsync.Entity {
	if t := v.anyByUID(uid); t != nil && v.inView(t) {
		return t
	}
	return nil
}

// inView reports whether a live task is in the request's scope (in a listed
// calendar, or in an archived project the scope covers).
func (v *davView) inView(t opsync.Entity) bool {
	if v.scope.IsAll() || v.calendarOf(t) != "" {
		return true
	}
	pid := idOf(t["project_id"])
	return pid != "" && v.inScope(pid)
}

func (v *davView) anyByUID(uid string) opsync.Entity {
	if id, ok := v.uidToID[uid]; ok {
		return v.byID[id]
	}
	if t, ok := v.byID[uid]; ok {
		if _, mapped := v.uids[uid]; !mapped {
			return t
		}
	}
	return nil
}

// encode renders a task as calendar data and its ETag.
func (v *davView) encode(t opsync.Entity) ([]byte, string) {
	if v.events {
		return v.encodeEvent(t)
	}
	id := idOf(t["id"])
	ct := caldav.Task{
		UID: v.uidOf(id), Title: idOf(t["title"]), Description: idOf(t["description"]),
		Priority: int(numberOf(t["priority"])), CreatedAt: int64(numberOf(t["created_at"])),
		Recurrence: idOf(t["recurrence"]), Extra: idOf(t["ical_extra"]), Modified: v.modified[id],
		EstimateMinutes: int(numberOf(t["estimate_minutes"])), Reminders: v.remindersFor(id),
	}
	if ct.Priority == 0 {
		ct.Priority = 4
	}
	if d := decodeDue(t["due"]); d != nil {
		ct.Due = &caldav.Due{Date: d.Date, Time: d.Time, TZ: d.TZ}
	}
	ct.Deadline = idOf(t["deadline"])
	ct.Start = idOf(t["start"])
	ct.Sector = idOf(t["sector"])
	ct.Evening, ct.Span = string(t["evening"]) == "true", string(t["span"]) == "true"
	ct.DayPart = daypart.OfRow(t)
	ct.Energy = idOf(t["energy"])
	if !isNullish(t["completed_at"]) {
		c := int64(numberOf(t["completed_at"]))
		ct.CompletedAt = &c
		// Won't do (wont-do D6): served as STATUS:CANCELLED.
		ct.Skipped = string(t["skipped"]) == "true" && idOf(t["series_id"]) == ""
	}
	var labels []string
	_ = json.Unmarshal(t["labels"], &labels)
	for _, l := range labels {
		if name, ok := v.labels[l]; ok && name != "" {
			ct.Categories = append(ct.Categories, name)
		}
	}
	if pid := idOf(t["parent_id"]); pid != "" {
		if p, ok := v.byID[pid]; ok && v.inView(p) {
			ct.ParentUID = v.uidOf(pid)
		}
	}
	// Blockers in this calendar as RELATED-TO;RELTYPE=DEPENDS-ON (task-dependencies D10).
	var blockers []string
	_ = json.Unmarshal(t["blocked_by"], &blockers)
	for _, b := range blockers {
		if bt, ok := v.byID[b]; ok && v.inView(bt) {
			ct.DependsOn = append(ct.DependsOn, v.uidOf(b))
		}
	}
	v.seriesParts(t, &ct)
	body := caldav.Encode(ct)
	sum := sha256.Sum256(body)
	return body, `"` + hex.EncodeToString(sum[:16]) + `"`
}

func syncToken(seq int64) string { return "urn:opentodo:sync:" + strconv.FormatInt(seq, 10) }

// parseSyncToken accepts this server's tokens (and the short ot-<seq> form).
func parseSyncToken(tok string) (int64, bool) {
	tok = strings.TrimSpace(tok)
	n, ok := strings.CutPrefix(tok, "urn:opentodo:sync:")
	if !ok {
		n, ok = strings.CutPrefix(tok, "ot-")
	}
	if !ok {
		return 0, false
	}
	seq, err := strconv.ParseInt(n, 10, 64)
	return seq, err == nil && seq >= 0
}

// ---- properties ----

type propFunc func() string

func pn(space, local string) caldav.PropName { return caldav.PropName{Space: space, Local: local} }

var (
	pResourceType      = pn(caldav.NSDAV, "resourcetype")
	pDisplayName       = pn(caldav.NSDAV, "displayname")
	pCurrentPrincipal  = pn(caldav.NSDAV, "current-user-principal")
	pPrincipalURL      = pn(caldav.NSDAV, "principal-URL")
	pPrincipalColl     = pn(caldav.NSDAV, "principal-collection-set")
	pOwner             = pn(caldav.NSDAV, "owner")
	pPrivileges        = pn(caldav.NSDAV, "current-user-privilege-set")
	pReports           = pn(caldav.NSDAV, "supported-report-set")
	pSyncToken         = pn(caldav.NSDAV, "sync-token")
	pETag              = pn(caldav.NSDAV, "getetag")
	pContentType       = pn(caldav.NSDAV, "getcontenttype")
	pContentLength     = pn(caldav.NSDAV, "getcontentlength")
	pLastModified      = pn(caldav.NSDAV, "getlastmodified")
	pHomeSet           = pn(caldav.NSCalDAV, "calendar-home-set")
	pAddressSet        = pn(caldav.NSCalDAV, "calendar-user-address-set")
	pComponentSet      = pn(caldav.NSCalDAV, "supported-calendar-component-set")
	pCalendarData      = pn(caldav.NSCalDAV, "calendar-data")
	pSupportedData     = pn(caldav.NSCalDAV, "supported-calendar-data")
	pMaxResourceSize   = pn(caldav.NSCalDAV, "max-resource-size")
	pCalendarDesc      = pn(caldav.NSCalDAV, "calendar-description")
	pCTag              = pn(caldav.NSCS, "getctag")
	pColor             = pn(caldav.NSApple, "calendar-color")
	pOrder             = pn(caldav.NSApple, "calendar-order")
	reportSet          = `<d:supported-report><d:report><c:calendar-query/></d:report></d:supported-report><d:supported-report><d:report><c:calendar-multiget/></d:report></d:supported-report><d:supported-report><d:report><d:sync-collection/></d:report></d:supported-report>`
	privilegesReadOnly = privileges("read", "read-current-user-privilege-set")
)

func privileges(names ...string) string {
	var b strings.Builder
	for _, n := range names {
		b.WriteString("<d:privilege><d:" + n + "/></d:privilege>")
	}
	return b.String()
}

// calendarPrivileges follows the sharing role table: viewers read, editors write
// tasks, admins and owners also rename and recolour; the Inbox cannot be renamed.
func calendarPrivileges(cal, role string) string {
	switch {
	case role == opsync.RoleViewer:
		return privilegesReadOnly
	case role == opsync.RoleEditor || isInboxID(cal):
		return privileges("read", "read-current-user-privilege-set", "write-content", "bind", "unbind")
	}
	return privileges("read", "read-current-user-privilege-set", "write", "write-properties", "write-content", "bind", "unbind")
}

func (d *davRequest) commonProps(m map[caldav.PropName]propFunc) {
	uid := d.user.ID
	m[pCurrentPrincipal] = func() string { return caldav.Href(principalHref(uid)) }
	m[pPrincipalColl] = func() string { return caldav.Href("/dav/principals/") }
}

func (d *davRequest) rootProps() map[caldav.PropName]propFunc {
	m := map[caldav.PropName]propFunc{
		pResourceType: func() string { return "<d:collection/>" },
		pDisplayName:  func() string { return "OpenTodo" },
	}
	d.commonProps(m)
	return m
}

func (d *davRequest) principalProps() map[caldav.PropName]propFunc {
	uid := d.user.ID
	m := map[caldav.PropName]propFunc{
		pResourceType: func() string { return "<d:principal/>" },
		pDisplayName: func() string {
			if d.user.Name != "" {
				return caldav.Esc(d.user.Name)
			}
			return caldav.Esc(d.user.Email)
		},
		pPrincipalURL: func() string { return caldav.Href(principalHref(uid)) },
		pHomeSet:      func() string { return caldav.Href(homeHref(uid)) },
		pAddressSet:   func() string { return caldav.Href("mailto:" + d.user.Email) },
		pReports:      func() string { return "" },
	}
	d.commonProps(m)
	return m
}

func (d *davRequest) homeProps() map[caldav.PropName]propFunc {
	uid := d.user.ID
	m := map[caldav.PropName]propFunc{
		pResourceType: func() string { return "<d:collection/>" },
		pDisplayName:  func() string { return "Calendars" },
		pOwner:        func() string { return caldav.Href(principalHref(uid)) },
		pPrivileges:   func() string { return privileges("read", "read-current-user-privilege-set", "bind", "unbind") },
		pReports:      func() string { return reportSet },
	}
	d.commonProps(m)
	d.pushProps(m, davpush.Home)
	return m
}

func (d *davRequest) calendarProps(v *davView, cal string) map[caldav.PropName]propFunc {
	uid := d.user.ID
	tok := syncToken(v.cursor)
	m := map[caldav.PropName]propFunc{
		pResourceType: func() string { return "<d:collection/><c:calendar/>" },
		pDisplayName: func() string {
			if ws, ok := v.ws.inboxWorkspace(cal); ok {
				return caldav.Esc(v.ws.displayName(ws, d.inboxName(v)))
			}
			return caldav.Esc(v.ws.displayName(v.ws.part.Project(cal), idOf(v.projects[cal]["name"])))
		},
		pOwner:      func() string { return caldav.Href(principalHref(uid)) },
		pPrivileges: func() string { return calendarPrivileges(cal, v.role(cal)) },
		pReports:    func() string { return reportSet },
		pComponentSet: func() string {
			if v.events {
				return `<c:comp name="VEVENT"/>`
			}
			return `<c:comp name="VTODO"/>`
		},
		pSupportedData:   func() string { return `<c:calendar-data content-type="text/calendar" version="2.0"/>` },
		pMaxResourceSize: func() string { return strconv.Itoa(caldav.MaxBodyBytes) },
		pCTag:            func() string { return caldav.Esc(tok) },
		pSyncToken:       func() string { return caldav.Esc(tok) },
	}
	if !isInboxID(cal) {
		m[pColor] = func() string { return caldav.Esc(idOf(v.projects[cal]["color"])) }
		m[pOrder] = func() string {
			// The listing's order, worked out once per request rather than once
			// per calendar listed.
			if v.order == nil {
				v.order = map[string]int{}
				for i, id := range v.calendarIDs() {
					v.order[id] = i
				}
			}
			if i, ok := v.order[cal]; ok {
				return strconv.Itoa(i)
			}
			return "1"
		}
	}
	d.commonProps(m)
	d.pushProps(m, cal)
	return m
}

func (d *davRequest) resourceProps(v *davView, t opsync.Entity) map[caldav.PropName]propFunc {
	body, etag := v.encode(t)
	return resourcePropsOf(v, t, body, etag)
}

// resourcePropsOf is resourceProps for a task already encoded.
func resourcePropsOf(v *davView, t opsync.Entity, body []byte, etag string) map[caldav.PropName]propFunc {
	mod := v.modified[idOf(t["id"])]
	return map[caldav.PropName]propFunc{
		pResourceType:  func() string { return "" },
		pETag:          func() string { return caldav.Esc(etag) },
		pContentType:   func() string { return "text/calendar; charset=utf-8; component=vtodo" },
		pContentLength: func() string { return strconv.Itoa(len(body)) },
		pLastModified:  func() string { return time.UnixMilli(mod).UTC().Format(http.TimeFormat) },
		pCalendarData:  func() string { return caldav.Esc(string(body)) },
	}
}

// allpropSkip lists properties left out of <allprop/> (expensive or large).
var allpropSkip = map[caldav.PropName]bool{pCalendarData: true, pAddressData: true}

// respond adds one resource to m with the requested properties.
func respond(m *caldav.Multistatus, href string, props map[caldav.PropName]propFunc, names []caldav.PropName, all bool) {
	var found []caldav.PropValue
	var missing []caldav.PropName
	if all {
		keys := make([]caldav.PropName, 0, len(props))
		for k := range props {
			if !allpropSkip[k] {
				keys = append(keys, k)
			}
		}
		sort.Slice(keys, func(i, j int) bool { return keys[i].Space+keys[i].Local < keys[j].Space+keys[j].Local })
		names = keys
	}
	for _, n := range names {
		if f, ok := props[n]; ok {
			found = append(found, caldav.PropValue{Name: n, Inner: f()})
		} else {
			missing = append(missing, n)
		}
	}
	m.Response(href, found, missing)
}

// ---- PROPFIND ----

func (d *davRequest) propfind() {
	body, err := caldav.ParseXML(d.r.Body)
	if err != nil {
		http.Error(d.w, err.Error(), http.StatusBadRequest)
		return
	}
	if body != nil && !body.Is(caldav.NSDAV, "propfind") {
		http.Error(d.w, "expected a DAV:propfind body", http.StatusBadRequest)
		return
	}
	names, all := caldav.RequestedProps(body)
	depth1 := d.r.Header.Get("Depth") != "0"
	// The home and a calendar's own properties need the projects but no task;
	// the members of a calendar need its tasks, one resource only that task.
	var v *davView
	switch d.path.kind {
	case kindHome, kindCalendar:
		v, err = d.calendars()
	default:
		v, err = d.calendarView(d.path.calendar)
	}
	if err == nil && d.path.kind == kindCalendar && depth1 && v.calendarVisible(d.path.calendar) {
		err = d.listing(v, d.path.calendar)
	}
	if err != nil {
		d.fail(err)
		return
	}
	uid := d.user.ID
	m := caldav.NewMultistatus()
	switch d.path.kind {
	case kindRoot:
		respond(m, "/dav/", d.rootProps(), names, all)
	case kindPrincipal:
		respond(m, principalHref(uid), d.principalProps(), names, all)
	case kindHome:
		respond(m, homeHref(uid), d.homeProps(), names, all)
		if depth1 {
			for _, cal := range v.calendarIDs() {
				respond(m, calendarHref(uid, cal), d.calendarProps(v, cal), names, all)
			}
		}
	case kindCalendar:
		if !v.calendarVisible(d.path.calendar) {
			http.NotFound(d.w, d.r)
			return
		}
		respond(m, calendarHref(uid, d.path.calendar), d.calendarProps(v, d.path.calendar), names, all)
		if depth1 {
			for _, t := range v.tasksIn(d.path.calendar) {
				respond(m, resourceHref(uid, d.path.calendar, v.resourceName(idOf(t["id"]))), d.resourceProps(v, t), names, all)
			}
		}
	case kindResource:
		t, err := d.resource(v)
		if err != nil {
			d.fail(err)
			return
		}
		if t == nil {
			http.NotFound(d.w, d.r)
			return
		}
		respond(m, resourceHref(uid, d.path.calendar, d.path.name), d.resourceProps(v, t), names, all)
	}
	d.multistatus(m)
}

// resource returns the task addressed by a resource path, or nil.
func (d *davRequest) resource(v *davView) (opsync.Entity, error) {
	if d.path.kind != kindResource || !v.calendarVisible(d.path.calendar) {
		return nil, nil
	}
	if err := d.findNames(v, d.path.calendar, []string{d.path.name}); err != nil {
		return nil, err
	}
	return v.find(d.path.calendar, d.path.name), nil
}

// ---- GET / HEAD ----

func (d *davRequest) get() {
	if d.path.kind != kindResource {
		d.w.Header().Set("Allow", "OPTIONS, PROPFIND, PROPPATCH, REPORT, MKCALENDAR, MKCOL, DELETE")
		http.Error(d.w, "collections have no body; use PROPFIND or REPORT", http.StatusMethodNotAllowed)
		return
	}
	v, err := d.calendarView(d.path.calendar)
	if err != nil {
		d.fail(err)
		return
	}
	t, err := d.resource(v)
	if err != nil {
		d.fail(err)
		return
	}
	if t == nil {
		http.NotFound(d.w, d.r)
		return
	}
	body, etag := v.encode(t)
	h := d.w.Header()
	h.Set("Content-Type", "text/calendar; charset=utf-8")
	h.Set("ETag", etag)
	h.Set("Last-Modified", time.UnixMilli(v.modified[idOf(t["id"])]).UTC().Format(http.TimeFormat))
	h.Set("Content-Length", strconv.Itoa(len(body)))
	h.Set("Cache-Control", "no-store")
	if d.r.Header.Get("If-None-Match") == etag {
		d.w.WriteHeader(http.StatusNotModified)
		return
	}
	d.w.WriteHeader(http.StatusOK)
	if d.r.Method == http.MethodGet {
		_, _ = d.w.Write(body)
	}
}

// ---- REPORT ----

func (d *davRequest) report() {
	body, err := caldav.ParseXML(d.r.Body)
	if err != nil || body == nil {
		http.Error(d.w, "malformed REPORT body", http.StatusBadRequest)
		return
	}
	v, err := d.calendarView(d.path.calendar)
	if err != nil {
		d.fail(err)
		return
	}
	if d.path.kind != kindCalendar || !v.calendarVisible(d.path.calendar) {
		if d.path.kind == kindCalendar || d.path.kind == kindResource {
			http.NotFound(d.w, d.r)
			return
		}
		d.precondition(http.StatusForbidden, "d", "supported-report")
		return
	}
	names, all := caldav.RequestedProps(body)
	switch {
	case body.Is(caldav.NSCalDAV, "calendar-multiget"):
		d.multiget(v, body, names, all)
	case body.Is(caldav.NSCalDAV, "calendar-query"):
		if err := d.listing(v, d.path.calendar); err != nil {
			d.fail(err)
			return
		}
		d.query(v, body, names, all)
	case body.Is(caldav.NSDAV, "sync-collection"):
		d.syncCollection(v, body, names, all)
	default:
		d.precondition(http.StatusForbidden, "d", "supported-report")
	}
}

func (d *davRequest) multiget(v *davView, body *caldav.Node, names []caldav.PropName, all bool) {
	uid, cal := d.user.ID, d.path.calendar
	prefix := calendarHref(uid, cal)
	m := caldav.NewMultistatus()
	// hrefName is the resource name an href names in this calendar ("" when none).
	hrefName := func(raw string) string {
		u, err := url.Parse(raw)
		if err != nil || !strings.HasPrefix(u.EscapedPath(), prefix) {
			return ""
		}
		if name, err := url.PathUnescape(strings.TrimPrefix(u.EscapedPath(), prefix)); err == nil && !strings.Contains(name, "/") {
			return name
		}
		return ""
	}
	var asked []string
	for _, h := range body.Children {
		if h.Is(caldav.NSDAV, "href") {
			if name := hrefName(strings.TrimSpace(h.Text)); name != "" {
				asked = append(asked, name)
			}
		}
	}
	if err := d.findNames(v, cal, asked); err != nil {
		d.fail(err)
		return
	}
	// Each task is answered once however often it is asked for: a small body
	// must not make a large answer.
	answered := map[string]bool{}
	for _, h := range body.Children {
		if !h.Is(caldav.NSDAV, "href") {
			continue
		}
		raw := strings.TrimSpace(h.Text)
		var t opsync.Entity
		if name := hrefName(raw); name != "" {
			t = v.find(cal, name)
		}
		if t == nil {
			m.Status(raw, http.StatusNotFound)
			continue
		}
		id := idOf(t["id"])
		if answered[id] {
			continue
		}
		answered[id] = true
		respond(m, resourceHref(uid, cal, v.resourceName(id)), d.resourceProps(v, t), names, all)
	}
	d.multistatus(m)
}

func (d *davRequest) query(v *davView, body *caldav.Node, names []caldav.PropName, all bool) {
	uid, cal := d.user.ID, d.path.calendar
	filter := body.Child(caldav.NSCalDAV, "filter")
	m := caldav.NewMultistatus()
	// Every served resource is a VCALENDAR holding a VTODO, so the usual
	// "all tasks" filter needs no parsing; any other filter is evaluated on the
	// serialised data, which is encoded once per task.
	everything := caldav.MatchesAnyTodo(filter)
	for _, t := range v.tasksIn(cal) {
		data, etag := v.encode(t)
		if !everything {
			comp, err := caldav.Parse(data)
			if err != nil || !caldav.Matches(filter, comp) {
				continue
			}
		}
		respond(m, resourceHref(uid, cal, v.resourceName(idOf(t["id"]))), resourcePropsOf(v, t, data, etag), names, all)
	}
	d.multistatus(m)
}

// syncCollection answers RFC 6578: with an empty token every member, otherwise
// the members whose task changed since the token and the removed ones (tasks
// tombstoned, purged or moved to another calendar since then).
func (d *davRequest) syncCollection(v *davView, body *caldav.Node, names []caldav.PropName, all bool) {
	uid, cal := d.user.ID, d.path.calendar
	tokNode := body.Child(caldav.NSDAV, "sync-token")
	tok := ""
	if tokNode != nil {
		tok = strings.TrimSpace(tokNode.Text)
	}
	m := caldav.NewMultistatus()
	m.SyncToken(syncToken(v.cursor))
	if tok == "" {
		if err := d.listing(v, d.path.calendar); err != nil {
			d.fail(err)
			return
		}
		for _, t := range v.tasksIn(cal) {
			respond(m, resourceHref(uid, cal, v.resourceName(idOf(t["id"]))), d.resourceProps(v, t), names, all)
		}
		d.multistatus(m)
		return
	}
	since, ok := parseSyncToken(tok)
	if !ok || since > v.cursor {
		// Unknown or from the future (a restored backup): the client starts over.
		d.precondition(http.StatusForbidden, "d", "valid-sync-token")
		return
	}
	delta, err := d.s.sync.ChangedSince(d.ctx(), uid, since)
	if err != nil {
		d.fail(err)
		return
	}
	candidates := map[string]bool{}
	for id := range delta.Fields["task"] {
		candidates[id] = true
	}
	for id := range delta.Purged["task"] {
		candidates[id] = true
	}
	// A reminder change changes its task's VALARMs and ETag (caldav-interop).
	if err := d.reminderCandidates(v, delta.Fields["reminder"], candidates); err != nil {
		d.fail(err)
		return
	}
	// A renamed label changes CATEGORIES of every task that carries it.
	byLabel, err := d.labelCandidates(v, delta.Fields["label"])
	if err != nil {
		d.fail(err)
		return
	}
	ids := make([]string, 0, len(candidates)+len(byLabel))
	for id := range candidates {
		ids = append(ids, id)
	}
	for id := range byLabel {
		if !candidates[id] {
			ids = append(ids, id)
		}
	}
	sort.Strings(ids)
	// Only the changed tasks are read, unless they are most of the account.
	if err := d.fetch(v, ids); err != nil {
		d.fail(err)
		return
	}
	for _, id := range ids {
		// A task found by a label value must still carry a changed label.
		if !candidates[id] && !carriesLabel(v.byID[id], delta.Fields["label"]) {
			continue
		}
		t, live := v.byID[id]
		here := live && v.calendarOf(t) == cal
		// An event calendar holds only the open dated tasks (index): a task here that
		// is undated or completed is not encoded as an event (GitHub issue 1717).
		if here && (!v.events || servedAsEvent(t)) {
			respond(m, resourceHref(uid, cal, v.resourceName(id)), d.resourceProps(v, t), names, all)
			continue
		}
		f := delta.Fields["task"][id]
		// Removed: gone, moved, or (an event calendar) completed or undated since the
		// token. A task that was never an event is reported only when it lost its date
		// or was completed; one that was created undated is not mentioned.
		left := here && (f["due"] || f["completed_at"])
		if delta.Purged["task"][id] || f["deleted_at"] || f["project_id"] || f["workspace_id"] || f["parent_id"] || left {
			name := id + ".ics"
			if n, err := d.storedName(id); err == nil && n != "" {
				name = n
			}
			m.Status(resourceHref(uid, cal, name), http.StatusNotFound)
		}
	}
	d.multistatus(m)
}

// storedName is the client-chosen resource name of a task that is no longer
// live ("" when it used the default name).
func (d *davRequest) storedName(id string) (string, error) {
	var name string
	err := d.s.sync.DB().QueryRowContext(d.ctx(), `SELECT name FROM caldav_resources WHERE user_id = ? AND task_id = ?`, d.user.ID, id).Scan(&name)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return "", err
	}
	return name, nil
}

// origin is the server's public address for links in events, "" without a request.
func (d *davRequest) origin() string {
	if d.r == nil || d.s.PublicOrigin == nil {
		return ""
	}
	return d.s.PublicOrigin(d.r)
}
