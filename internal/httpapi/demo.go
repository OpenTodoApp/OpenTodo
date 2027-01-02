package httpapi

import (
	"errors"
	"net/http"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/demo"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// registerDemoRoutes adds the sandbox route on a demo instance only. It is
// unauthenticated by design (the visitor has no account yet); a single-use
// creation token from auth/status, the same-origin check and the limits in
// demo.CreateSandbox guard it (demo-sandboxes D2, D3).
func (s *Server) registerDemoRoutes(mux *routes) {
	if s.demo == nil {
		return
	}
	mux.handle("POST /api/v1/demo/sandbox", public("demo visitors have no account yet; a single-use token and the origin check guard it"), s.handleDemoSandbox)
}

func (s *Server) handleDemoSandbox(w http.ResponseWriter, r *http.Request) {
	// Browsers send Origin on every POST from a page; a request without one did
	// not come from the sign-in page.
	if r.Header.Get("Origin") == "" || !s.originAllowed(r) {
		writeError(w, http.StatusForbidden, "bad_origin", "cross-site request rejected")
		return
	}
	var in struct {
		Token string `json:"token"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	u, err := s.demo.CreateSandbox(r.Context(), in.Token, prefixKey(clientIP(r), 48))
	switch {
	case errors.Is(err, demo.ErrBadToken):
		writeError(w, http.StatusForbidden, "demo_token", err.Error())
		return
	case errors.Is(err, demo.ErrRateLimited):
		writeError(w, http.StatusTooManyRequests, "rate_limited", err.Error())
		return
	case errors.Is(err, demo.ErrBusy):
		writeError(w, http.StatusServiceUnavailable, "demo_busy", err.Error())
		return
	case err != nil:
		s.internal(w, err)
		return
	}
	s.startSession(w, r, u, http.StatusCreated, false)
}

// writeLimited answers a write refused by the demo's write budget (429
// demo_limit, nothing applied) or by a hosted tenant's limit (403 with the
// limit's reason as code, multi-tenant-host D5) and reports whether err was one.
func writeLimited(w http.ResponseWriter, err error) bool {
	var rej *opsync.RejectedError
	if errors.As(err, &rej) && opsync.IsLimitReason(rej.Reason) {
		writeError(w, http.StatusForbidden, rej.Reason, limitMessage(rej.Reason))
		return true
	}
	if !errors.Is(err, opsync.ErrWriteLimit) {
		return false
	}
	msg := err.Error()
	if i := strings.Index(msg, ": "); i >= 0 {
		msg = msg[i+2:]
	}
	writeError(w, http.StatusTooManyRequests, "demo_limit", msg)
	return true
}

// demoRule refuses requests to a feature on a demo instance. writes limits it
// to methods other than GET and HEAD; match receives the cleaned path.
type demoRule struct {
	feature string
	writes  bool
	match   func(path string) bool
}

func prefix(p string) func(string) bool {
	return func(s string) bool { return s == p || strings.HasPrefix(s, p+"/") }
}
func exact(p string) func(string) bool { return func(s string) bool { return s == p } }

// projectMembership matches /api/v1/projects/{id}/members[/...], /transfer,
// the group grants /grants[/...] (OpenSpec change workspaces) and the
// invitations /member-invitations/... (member-add-consent).
func projectMembership(p string) bool {
	rest, ok := strings.CutPrefix(p, "/api/v1/projects/")
	if !ok {
		return false
	}
	parts := strings.Split(rest, "/")
	return len(parts) >= 2 && (parts[1] == "members" || parts[1] == "transfer" || parts[1] == "grants" || parts[1] == "member-invitations")
}

// taskAttachments matches /api/v1/tasks/{id}/attachments (OpenSpec `attachments`)
// and /api/v1/notes/{id}/attachments (note-attachments).
func taskAttachments(p string) bool {
	rest, ok := strings.CutPrefix(p, "/api/v1/tasks/")
	if !ok {
		if rest, ok = strings.CutPrefix(p, "/api/v1/notes/"); !ok {
			return false
		}
	}
	parts := strings.Split(rest, "/")
	return len(parts) >= 2 && parts[1] == "attachments"
}

// projectInvites matches /api/v1/projects/{id}/invites[/...] (OpenSpec
// `project-invite-links`).
func projectInvites(p string) bool {
	rest, ok := strings.CutPrefix(p, "/api/v1/projects/")
	if !ok {
		return false
	}
	parts := strings.Split(rest, "/")
	return len(parts) >= 2 && parts[1] == "invites"
}

// projectPublicLinks matches /api/v1/projects/{id}/public-links[/...]
// (OpenSpec `public-links`).
func projectPublicLinks(p string) bool {
	rest, ok := strings.CutPrefix(p, "/api/v1/projects/")
	if !ok {
		return false
	}
	parts := strings.Split(rest, "/")
	return len(parts) >= 2 && parts[1] == "public-links"
}

// projectAgentAccessPath matches /api/v1/projects/{id}/agent-access (OpenSpec
// `agent-planning-fields`).
func projectAgentAccessPath(p string) bool {
	rest, ok := strings.CutPrefix(p, "/api/v1/projects/")
	if !ok {
		return false
	}
	parts := strings.Split(rest, "/")
	return len(parts) == 2 && parts[1] == "agent-access"
}

// projectAgentLeftOutPath matches /api/v1/projects/{id}/agents/{agentId}/left-out
// (OpenSpec `agent-project-access`).
func projectAgentLeftOutPath(p string) bool {
	rest, ok := strings.CutPrefix(p, "/api/v1/projects/")
	if !ok {
		return false
	}
	parts := strings.Split(rest, "/")
	return len(parts) == 4 && parts[1] == "agents" && parts[3] == "left-out"
}

// taskPage matches /api/v1/tasks/{id}/page[/...] (OpenSpec `task-pages`).
func taskPage(p string) bool {
	rest, ok := strings.CutPrefix(p, "/api/v1/tasks/")
	if !ok {
		return false
	}
	parts := strings.Split(rest, "/")
	return len(parts) >= 2 && parts[1] == "page"
}

// notePage matches /api/v1/notes/{id}/page[/...] (OpenSpec `note-public-links`).
func notePage(p string) bool {
	rest, ok := strings.CutPrefix(p, "/api/v1/notes/")
	if !ok {
		return false
	}
	parts := strings.Split(rest, "/")
	return len(parts) >= 2 && parts[1] == "page"
}

// habitPartners matches /api/v1/habit-partners[/...] and
// /api/v1/habits/{id}/partners (OpenSpec change habit-partners).
func habitPartners(p string) bool {
	if prefix("/api/v1/habit-partners")(p) {
		return true
	}
	rest, ok := strings.CutPrefix(p, "/api/v1/habits/")
	if !ok {
		return false
	}
	parts := strings.Split(rest, "/")
	return len(parts) >= 2 && parts[1] == "partners"
}

// demoRules is the lock-down list of design D4. Everything not listed (tasks,
// projects, labels, views, sections, reminders, comments, sync, export, trash,
// history, notifications) works as usual; rate limits stay in place.
var demoRules = []demoRule{
	{"Sign-up", true, exact("/api/v1/auth/register")},
	{"Single sign-on", false, prefix("/api/v1/auth/oidc")},
	{"Invitations", true, prefix("/api/v1/invitations")},
	{"User administration", true, prefix("/api/v1/users")},
	{"Password resets", false, prefix("/api/v1/password-resets")},
	{"Password resets", false, prefix("/api/v1/auth/password-reset")},
	{"Sign-up", false, prefix("/api/v1/auth/verify")},
	{"Changing the password", true, exact("/api/v1/me/password")},
	{"Signing out everywhere", true, exact("/api/v1/me/sign-out-everywhere")},
	// Profile changes (settings-refresh D10): the sandbox account keeps its name,
	// email and picture; reading the profile and pictures works.
	{"Profile", true, exact("/api/v1/me/profile")},
	{"Profile", true, prefix("/api/v1/me/email")},
	{"Profile", true, exact("/api/v1/me/avatar")},
	{"Linked accounts", true, prefix("/api/v1/me/identities")},
	{"API tokens", true, prefix("/api/v1/tokens")},
	{"Passkeys", true, prefix("/api/v1/passkeys")},
	{"Two-factor authentication", true, prefix("/api/v1/mfa")},
	{"Two-factor authentication", true, prefix("/api/v1/members")},
	// Files would let sandboxes store and serve arbitrary content (attachments
	// D15): every method, so the app hides the controls.
	{"Attachments", false, prefix("/api/v1/attachments")},
	{"Attachments", false, taskAttachments},
	{"Attachments", false, exact("/api/v1/settings/attachments")},
	{"Outgoing email", false, prefix("/api/v1/settings/smtp")},
	// The speech service is the operator's outbound target (settings-refresh D7): every method.
	{"Speech to text", false, prefix("/api/v1/settings/stt")},
	{"Speech to text", false, prefix("/api/v1/voice")},
	// A routine email's stop link (routines-shared-email): a demo never sends email.
	{"Routine emails", false, prefix("/api/v1/routine-emails")},
	// A routine's address runs it from outside (routine-webhook-trigger D4).
	{"Routine addresses", false, prefix("/api/v1/hooks")},
	// The weekly digest sends mail (stats-and-review): changing it is refused.
	{"Email digest", true, exact("/api/v1/me/email-digest")},
	// An away period plans over every series of the account (away-periods):
	// heavy on purpose and of no use in a sandbox.
	{"Away periods", true, exact("/api/v1/away")},
	// An app that adds itself to the person's list (your-apps D8): a sandbox has none.
	{"Your apps", true, exact("/api/v1/apps/self")},
	// Partners join two accounts (habit-partners): every method.
	{"Habit partners", false, habitPartners},
	// Public links publish data to anyone (public-links D9): every method.
	{"Public links", false, projectPublicLinks},
	{"Public links", false, prefix("/api/v1/public")},
	// Task pages publish a task to anyone (task-pages D7): every method.
	{"Task pages", false, taskPage},
	// Note pages publish a note to anyone (note-public-links): every method.
	{"Note pages", false, notePage},
	{"Task pages", false, prefix("/api/v1/task-pages")},
	{"Task pages", false, prefix("/api/v1/pages")},
	// Request forms take anyone's submissions and publish request pages
	// (desk-forms D7): every method; the desks switch is fixed off too.
	{"Request forms", false, prefix("/api/v1/forms")},
	{"Request forms", false, prefix("/f")},
	// The instance's default theme and themes (theme-instance-default D2): changes are refused.
	{"Server themes", true, prefix("/api/v1/settings/themes")},
	{"Server settings", true, prefix("/api/v1/settings")},
	// The server's file sizes are the operator's business (op-log-compaction D7).
	{"Database storage", false, exact("/api/v1/settings/storage")},
	{"App passwords", true, prefix("/api/v1/app-passwords")},
	{"Calendar feeds", false, prefix("/api/v1/calendar-feeds")},
	{"Calendar feeds", false, prefix("/feeds")},
	{"Calendar feeds", false, exact("/api/v1/settings/calendar-feeds")},
	// Issue connections would send a visitor's token to a visitor's host
	// (issue-import D10): every method.
	{"Issue connections", false, prefix("/api/v1/issues")},
	{"Issue connections", false, exact("/api/v1/settings/issues")},
	// Calendar sync would send a visitor's password to a visitor's server, or
	// sign in to Google (calendar-two-way): every method.
	{"Calendar sync", false, prefix("/api/v1/calendar-sync")},
	{"Address books", false, exact("/api/v1/people/contacts")}, // the same, for contacts (people-address-book)
	{"Calendar sync", false, prefix("/api/v1/settings/calendar-sync")},
	// Automation rules write on the server on a visitor's behalf and can send
	// webhooks (automation-rules D9): every method; nothing runs on a demo.
	{"Automations", false, prefix("/api/v1/rules")},
	{"Automations", false, prefix("/api/v1/me/rules")},
	{"Automations", false, exact("/api/v1/settings/automations")},
	{"CalDAV", false, prefix("/dav")},
	{"CalDAV", false, prefix("/.well-known/caldav")},
	{"CardDAV", false, prefix("/.well-known/carddav")},
	{"CalDAV", false, prefix("/principals")},
	{"AI assistants (MCP)", false, prefix("/mcp")},
	// App sign-in hands out credentials (app-sign-in): every
	// method. The list of signed-in apps stays readable.
	{"The OpenTodo app", false, exact("/app/sign-in")},
	{"The OpenTodo app", false, prefix("/api/v1/app")},
	{"The OpenTodo app", false, exact("/api/v1/me/app-sign-in")},
	{"The OpenTodo app", true, prefix("/api/v1/me/apps")},
	// Device sign-in hands out credentials (device-sign-in): every method.
	{"Device sign-in", false, exact("/device")},
	{"Device sign-in", false, prefix("/api/v1/device")},
	{"Device sign-in", false, prefix("/api/v1/me/device-sign-in")},
	// OAuth clients and grants for the MCP endpoint (mcp-oauth): every method,
	// because a sandbox must not hand out credentials. Discovery stays readable.
	{"AI assistants (MCP)", false, prefix("/oauth")},
	{"AI assistants (MCP)", false, exact("/api/v1/me/mcp-consent")},
	{"AI assistants (MCP)", true, exact("/api/v1/me/agent-access")},
	{"Agent accounts", true, prefix("/api/v1/agents")},
	// A2A delegation would send a visitor's task text to an agent the visitor configured: every method.
	{"A2A delegation", false, exact("/api/v1/settings/a2a")},
	// Disconnecting a connected AI app (connected-apps-list); the list stays readable.
	{"AI assistants (MCP)", true, prefix("/api/v1/me/oauth-grants")},
	// Keeping a project away from assistants (agent-planning-fields D9).
	{"AI assistants (MCP)", true, projectAgentAccessPath},
	// Leaving an agent with workspace access out of a project (agent-project-access).
	{"Agent accounts", true, projectAgentLeftOutPath},
	// The device relay serves encrypted accounts' MCP calls (mcp-device-relay):
	// every method, like /mcp itself.
	{"AI assistants (MCP)", false, prefix("/api/v1/relay")},
	// The in-app assistant would make outbound requests on the operator's key
	// (in-app-assistant): every method, so the app sees it as unavailable.
	{"The assistant", false, prefix("/api/v1/assistant")},
	{"The assistant", false, prefix("/api/v1/me/assistant")},
	// Listing archives contacts the destination, and restore is never for a
	// demo (backup-restore-web): every method.
	{"Backups", false, exact("/api/v1/backups/archives")},
	{"Backups", false, prefix("/api/v1/backups/restore")},
	{"Backups", true, prefix("/api/v1/backups")},
	{"Webhooks", true, prefix("/api/v1/webhooks")},
	// Notification channels send to addresses and services a visitor types
	// (notification-channels D9): every method; nothing is sent on a demo.
	{"Notification channels", false, prefix("/api/v1/notification-channels")},
	{"Notification channels", false, exact("/api/v1/settings/notification-channels")},
	{"Email to task", true, prefix("/api/v1/email-inbox")},
	{"Import", true, prefix("/api/v1/import")},
	// The whole-server archive (backups, multi-tenant-host): never on a demo.
	{"Backups", false, exact("/api/v1/export/archive")},
	{"End-to-end encryption", true, prefix("/api/v1/encryption")},
	// iPhone push through the relay (ios-push-relay): every method, the due
	// route too; the switch is fixed off on a demo instance.
	{"iPhone push", false, prefix("/api/v1/push/apple")},
	{"Web push", true, prefix("/api/v1/push")},
	{"Sharing changes", true, projectMembership},
	// Answering an invitation is a membership change; a sandbox never gets one
	// (member-add-consent): every method.
	{"Sharing changes", false, prefix("/api/v1/me/member-invitations")},
	// Every method: links would let one sandbox join another's project.
	{"Project invite links", false, projectInvites},
	{"Project invite links", false, prefix("/api/v1/project-invites")},
	// A sandbox keeps its one default workspace (OpenSpec change workspaces):
	// creation, members, groups and invite links are writes; the anonymous
	// preview answers the uniform 404 itself.
	{"Workspaces", true, prefix("/api/v1/workspaces")},
	{"Workspaces", true, prefix("/api/v1/workspace-invites")},
}

// demoRestricted returns the refused feature's name, or "" when allowed.
func demoRestricted(method, path string) string {
	// CalDAV discovery probes on the host root (issue #249); the web app itself
	// (GET, and the 405 a POST gets) stays.
	if path == "/" && (method == "PROPFIND" || method == http.MethodOptions) {
		return "CalDAV"
	}
	write := method != http.MethodGet && method != http.MethodHead
	for _, r := range demoRules {
		if r.writes && !write {
			continue
		}
		if r.match(path) {
			return r.feature
		}
	}
	return ""
}

// demoGuard wraps the router on a demo instance. Unclean paths never reach a
// handler unguarded: the mux redirects them to their clean form first. Every
// response, refused or not, tells search engines to stay away (demo-sandboxes D5).
func (s *Server) demoGuard(next http.Handler) http.Handler {
	if s.demo == nil {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Robots-Tag", "noindex, nofollow")
		if f := demoRestricted(r.Method, r.URL.Path); f != "" {
			writeError(w, http.StatusForbidden, "demo_restricted", f+" is disabled on this demo instance.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// limitMessage explains a hosted tenant's limit refusal (multi-tenant-host D5).
func limitMessage(reason string) string {
	switch reason {
	case opsync.ReasonLimitStorage:
		return "this server reached its storage limit: empty the Trash or ask the operator for more space"
	case opsync.ReasonLimitOpsHour:
		return "this server reached its limit of changes per hour: try again later"
	case opsync.ReasonLimitOpsTotal:
		return "this server reached its limit of stored changes"
	}
	return "this server reached a limit"
}
