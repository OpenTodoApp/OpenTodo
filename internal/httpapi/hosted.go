package httpapi

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/backup"
)

// hostRules are the settings a host's operator owns (design D4). writes
// limits a rule to methods other than GET and HEAD, where reading the current
// value is harmless and the app needs it (whether MCP or the assistant is on).
// Data and per-user routes are never listed: custom fields (/api/v1/fields)
// are tenant data like tasks, and the weekly digest opt-in
// (/api/v1/me/email-digest) is each user's; it sends through the operator's
// outgoing email and answers smtp_disabled while there is none.
var hostRules = []demoRule{
	{"Outgoing email", false, prefix("/api/v1/settings/smtp")},
	{"Single sign-on", false, prefix("/api/v1/settings/oidc")},
	{"Backups", false, prefix("/api/v1/backups")},
	{"AI assistants (MCP)", true, prefix("/api/v1/settings/mcp")},
	{"The assistant", true, prefix("/api/v1/settings/assistant")},
	{"Webhook network policy", true, prefix("/api/v1/settings/webhooks")},
	{"Attachment limits", true, prefix("/api/v1/settings/attachments")},
}

// hostManaged returns the operator-owned feature a request reaches, or "".
func hostManaged(method, path string) string {
	write := method != http.MethodGet && method != http.MethodHead
	for _, r := range hostRules {
		if r.writes && !write {
			continue
		}
		if r.match(path) {
			return r.feature
		}
	}
	return ""
}

// hostGuard wraps the router of a hosted tenant. Like demoGuard it runs before
// authentication: nobody reaches an operator setting through a tenant.
func (s *Server) hostGuard(next http.Handler) http.Handler {
	if !s.hosted {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if f := hostManaged(r.Method, r.URL.Path); f != "" {
			writeError(w, http.StatusForbidden, "host_managed", f+" is managed by the operator of this hosted service.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// handleArchiveDownload streams the whole server as a backup archive, the
// format `opentodo restore` reads: a hosted tenant's owner takes their data
// away (multi-tenant-host), a self-hosted owner downloads a backup from the
// browser (backups, "Download a backup from the browser"). Owner only, from a
// recently confirmed session or an admin token: the archive holds every
// account's credentials (route policy in router.go, route-authorization-policy).
//
// A browser request another site started (a link or a navigation, which
// SameSite=Lax lets the cookie ride on) is refused, so no page can make the
// owner's browser save the server's secrets; the web app fetches from its own
// origin. On a self-hosted server with a backup passphrase the archive is
// encrypted with it, as scheduled backups are; a hosted tenant's never is,
// since its backup settings belong to the operator. Everything that can fail
// before the first byte is done before the headers go, so a failure is an
// error status, never an empty file. The download is audited before it
// streams, so a client that drops the connection near the end is recorded
// too. Nothing is kept: the archive is written straight to the response,
// which no cache may store.
func (s *Server) handleArchiveDownload(w http.ResponseWriter, r *http.Request) {
	if s.crossSiteDeclared(r) || r.Header.Get("Sec-Fetch-Mode") == "navigate" {
		writeError(w, http.StatusForbidden, "bad_origin", "download the archive from the app")
		return
	}
	ctx := r.Context()
	exp, err := s.backups.PrepareExport(ctx, !s.hosted)
	switch {
	case errors.Is(err, backup.ErrExportBusy):
		writeError(w, http.StatusConflict, "conflict", err.Error())
		return
	case errors.Is(err, backup.ErrBackupStorage):
		writeError(w, http.StatusInsufficientStorage, "insufficient_storage", err.Error())
		return
	case err != nil:
		s.internal(w, err)
		return
	}
	defer exp.Close()
	contentType := "application/gzip"
	if exp.Encrypted() {
		contentType = "application/octet-stream"
	}
	s.audit.Record(context.WithoutCancel(ctx), audit.ExportRequested(userFrom(ctx).ID, "archive"))
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Disposition", `attachment; filename="`+exp.Name()+`"`)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	// A large archive takes longer than the server's write deadline.
	_ = http.NewResponseController(w).SetWriteDeadline(time.Time{})
	if err := exp.Write(w); err != nil {
		// Headers are gone; the truncated body fails the archive's checks.
		s.log.Error("archive download failed", "err", err)
	}
}
