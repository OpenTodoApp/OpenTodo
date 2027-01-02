package httpapi

import (
	"net/http"
)

// The router: every route is registered here or in a register*Routes function
// these call, always through routes.handle with its declared policy, so the
// route table (policy.go) sees every route.
//
// Registration order does not matter. Go's ServeMux picks the most specific
// pattern that matches a request, whatever order the patterns were registered
// in: "GET /api/v1/invitations/{token}" wins over "GET /api/v1/{collection}/{id}"
// because it matches a strict subset of the paths, and two patterns where
// neither is more specific make registration panic. The order below only groups
// the routes for reading.

// registerRoutes registers every route of the server.
func (s *Server) registerRoutes(mux *routes, web http.Handler) {
	s.registerAttachmentRoutes(mux)
	s.registerAccountRoutes(mux)
	s.registerAdminRoutes(mux)
	s.registerFeatureRoutes(mux)
	s.registerDataRoutes(mux)
	s.registerWebAppRoutes(mux, web)
}

// registerAccountRoutes: health, sign-in, the second factor, single sign-on,
// sign-up, public links, the current user, API tokens and passkeys.
func (s *Server) registerAccountRoutes(mux *routes) {
	mux.handle("GET /healthz", public("health check for the container and load balancers"), s.handleHealth)
	// The same answer under the API path (OpenSpec health-route-alias): some reverse
	// proxies and platforms answer /healthz themselves (Pomerium, Cloud Run).
	mux.handle("GET /api/v1/health", public("health check under the API path, for proxies that reserve /healthz"), s.handleHealth)
	mux.handle("GET /api/v1/openapi.json", public("the API description of this release: routes and schemas only, no account data (openapi-description)"), s.handleOpenAPI)
	mux.handle("GET /.well-known/security.txt", public("RFC 9116: security researchers find where to report vulnerabilities in the software this server runs"), s.handleSecurityTxt)
	mux.handle("GET /api/v1/auth/status", public("sign-in screen bootstrap: tells the app what the server offers"), s.handleAuthStatus)
	mux.handle("POST /api/v1/auth/register", public("first-run owner setup and sign-up").DemoDenied(), s.handleRegister)
	mux.handle("POST /api/v1/auth/login", public("password sign-in, rate limited per address"), s.handleLogin)
	mux.handle("POST /api/v1/auth/logout", public("signing out must work with an expired session too"), s.handleLogout)
	// Passwordless sign-in: anonymous by design. Finishing shares the login
	// limiter; fetching a challenge has its own per-address limiter.
	mux.handle("POST /api/v1/auth/passkey/options", public("passwordless sign-in, rate limited per address"), s.handlePasskeyLoginOptions)
	mux.handle("POST /api/v1/auth/passkey", public("passwordless sign-in, rate limited per address"), s.handlePasskeyLogin)
	// Second factor (OpenSpec `mfa-totp`): the second sign-in step is anonymous
	// (it carries the challenge), everything else requires a session or token.
	s.registerMFARoutes(mux)
	// Single sign-on (OpenSpec `oidc-login`): start and callback are part of the
	// sign-in flow (anonymous, rate limited); settings and identities require auth.
	s.registerOIDCRoutes(mux)
	s.registerMailRoutes(mux)
	// Weekly email digest settings (stats-and-review).
	s.registerDigestRoutes(mux)
	s.registerSignupRoutes(mux)
	s.registerPublicLinkRoutes(mux)
	s.registerTaskPageRoutes(mux)
	s.registerFormRoutes(mux)
	s.registerNotePageRoutes(mux)
	// The Outlook add-in (outlook-add-in): its manifest and its static pages.
	s.registerOutlookRoutes(mux)

	mux.handle("GET /api/v1/me", signedIn.Workspaces(), s.handleMe)
	mux.handle("GET /api/v1/tokens", signedIn.FullTokens(), s.handleListTokens)
	mux.handle("POST /api/v1/tokens", signedIn.Sensitive().DemoDenied(), s.handleCreateToken)
	mux.handle("DELETE /api/v1/tokens/{id}", signedIn.DemoDenied(), s.handleDeleteToken)
	mux.handle("POST /api/v1/passkeys/register/options", signedIn.Sensitive().DemoDenied(), s.handlePasskeyRegisterOptions)
	mux.handle("POST /api/v1/passkeys/register", signedIn.Sensitive().DemoDenied(), s.handlePasskeyRegister)
	mux.handle("GET /api/v1/passkeys", signedIn, s.handleListPasskeys)
	mux.handle("PATCH /api/v1/passkeys/{id}", signedIn.Credential().DemoDenied(), s.handleRenamePasskey)
	mux.handle("DELETE /api/v1/passkeys/{id}", signedIn.Credential().DemoDenied(), s.handleDeletePasskey)
}

// registerAdminRoutes: invitations, user administration, the audit log,
// webhooks and backups.
func (s *Server) registerAdminRoutes(mux *routes) {
	// Invitations: owner-only management plus the one public preview route the
	// spec defines (the invitee has no account yet).
	mux.handle("GET /api/v1/invitations", adminsOnly("manage invitations"), s.handleListInvitations)
	mux.handle("POST /api/v1/invitations", adminsOnly("manage invitations").Sensitive().DemoDenied(), s.handleCreateInvitation)
	mux.handle("DELETE /api/v1/invitations/{id}", adminsOnly("manage invitations").Credential().DemoDenied(), s.handleRevokeInvitation)
	mux.handle("GET /api/v1/invitations/{token}", public("the invitee previews the invitation before having an account"), s.handlePreviewInvitation)
	// User administration (OpenSpec `user-management`).
	s.registerUserRoutes(mux)
	s.registerProfileRoutes(mux)
	// Audit log: owner-only reads, export and settings; personal activity for
	// everyone.
	mux.handle("GET /api/v1/audit", ownerOnly("access the audit log"), s.handleAuditList)
	mux.handle("GET /api/v1/audit/export", ownerOnly("access the audit log"), s.handleAuditExport)
	mux.handle("GET /api/v1/audit/verify", ownerOnly("access the audit log"), s.handleAuditVerify)
	mux.handle("GET /api/v1/settings/audit", ownerOnly("access the audit log"), s.handleGetAuditSettings)
	mux.handle("PUT /api/v1/settings/audit", ownerOnly("access the audit log").Credential().DemoDenied(), s.handlePutAuditSettings)
	mux.handle("GET /api/v1/me/activity", signedIn, s.handleMyActivity)
	// Webhooks (OpenSpec `webhooks`): /api/v1/webhooks* and /api/v1/settings/webhooks,
	// all behind requireAuth.
	s.registerWebhookRoutes(mux)
	// Backups: owner only (OpenSpec `backups`).
	mux.handle("GET /api/v1/backups", ownerOnly("manage backups"), s.handleBackupStatus)
	mux.handle("GET /api/v1/backups/settings", ownerOnly("manage backups"), s.handleGetBackupSettings)
	mux.handle("PUT /api/v1/backups/settings", ownerOnly("manage backups").Credential().DemoDenied(), s.handlePutBackupSettings)
	mux.handle("POST /api/v1/backups/run", ownerOnly("manage backups").DemoDenied(), s.handleBackupRun)
	mux.handle("POST /api/v1/backups/test", ownerOnly("manage backups").DemoDenied(), s.handleBackupTest)
	// Web restore (backup-restore-web): owner only; confirm and safety-copy
	// delete also need a fresh session and refuse API tokens (in the handlers).
	mux.handle("GET /api/v1/backups/archives", ownerOnly("manage backups").DemoDenied(), s.handleBackupArchives)
	mux.handle("GET /api/v1/backups/restore", ownerOnly("manage backups").DemoDenied(), s.handleRestoreState)
	mux.handle("POST /api/v1/backups/restore", ownerOnly("manage backups").SessionOnly().Recent().DemoDenied(), s.handleRestoreConfirm)
	mux.handle("POST /api/v1/backups/restore/uploads", ownerOnly("manage backups").DemoDenied(), s.handleRestoreUpload)
	mux.handle("POST /api/v1/backups/restore/prepare", ownerOnly("manage backups").DemoDenied(), s.handleRestorePrepare)
	mux.handle("DELETE /api/v1/backups/restore/safety-copies/{name}", ownerOnly("manage backups").SessionOnly().Recent().DemoDenied(), s.handleDeleteSafetyCopy)
	mux.handle("DELETE /api/v1/backups/restore/{id}", ownerOnly("manage backups").DemoDenied(), s.handleRestoreCancel)
	// The whole server as one archive (OpenSpec `backups` "Download a backup
	// from the browser", `multi-tenant-host` "Owners can take their data
	// away"): owner, recently confirmed session or admin token. Outside
	// /api/v1/backups, so a hosted tenant's owner reaches it too.
	mux.handle("GET /api/v1/export/archive", ownerOnly("download the server archive").Sensitive().DemoDenied(), s.handleArchiveDownload)
}

// registerFeatureRoutes: sharing, push, notifications, trash, CalDAV and
// calendar feeds, comments, encryption, MCP, the assistant, email capture, demo
// sandboxes and hosted tenants.
func (s *Server) registerFeatureRoutes(mux *routes) {
	// Project sharing (OpenSpec `project-sharing`).
	s.registerSharingRoutes(mux)
	// Project invite links (OpenSpec `project-invite-links`).
	s.registerProjectInviteRoutes(mux)
	s.registerWorkspaceRoutes(mux)
	// Membership invitations (OpenSpec change member-add-consent).
	s.registerMemberInvitationRoutes(mux)
	s.registerBrandingRoutes(mux)
	// The instance's default theme and themes (OpenSpec `theme-instance-default`).
	s.registerInstanceThemeRoutes(mux)
	// The server's "Click a task to" default (OpenSpec `click-default`).
	s.registerRowClickRoutes(mux)
	// Database storage and notes compaction (OpenSpec `op-log-compaction`).
	s.registerStorageRoutes(mux)
	// Web push (OpenSpec `reminders`): registered only while push is enabled.
	s.registerPushRoutes(mux)
	// Notifications (OpenSpec `task-assignment`).
	s.registerNotificationRoutes(mux)
	// Delivery channels: ntfy, Pushover, Gotify, a webhook (OpenSpec `notification-channels`).
	s.registerChannelRoutes(mux)
	// Trash and history (OpenSpec `trash-and-history`).
	s.registerTrashRoutes(mux)
	// Standalone notes: append and to-task (OpenSpec `notes-overview`).
	s.registerNoteRoutes(mux)
	// CalDAV (OpenSpec `caldav`): app passwords, the owner toggle and /dav/.
	s.registerCaldavRoutes(mux)
	s.registerCalendarFeedRoutes(mux)
	// Issue import (OpenSpec `issue-connections`); before MCP, whose resource reads it.
	s.registerIssueRoutes(mux)
	s.registerA2ARoutes(mux)
	// Calendar sync (OpenSpec change calendar-two-way), after calendar feeds, whose event store it shares.
	s.registerCalendarSyncRoutes(mux)
	s.speech.Register(mux)
	// Map proxy and its switches (OpenSpec `task-locations`).
	s.mapRoutes.Register(mux)
	s.registerPlaceRoutes(mux)
	// Calendar frames (OpenSpec change calendar-frames).
	s.registerFrameRoutes(mux)
	// Calendar slots (OpenSpec change calendar-slots).
	s.registerSlotRoutes(mux)
	s.registerQuickAddRoutes(mux)
	// Automation rules (OpenSpec `automation-rules`).
	s.registerRuleRoutes(mux)
	// Comments and activity (OpenSpec `comments-and-activity`).
	s.registerCommentRoutes(mux)
	s.registerTimeEntryRoutes(mux)
	// Occurrences of a recurring task for integrations (OpenSpec change series-occurrences).
	s.registerOccurrenceRoutes(mux)
	s.registerOccurrenceActionRoutes(mux)
	s.registerAwayRoutes(mux)
	s.registerAppsRoutes(mux)
	s.registerSplitRoutes(mux)
	// Habits for scripts, shortcuts and the CLI (OpenSpec change habits-assistant).
	s.registerHabitRoutes(mux)
	s.registerPeopleRoutes(mux)
	// Partners who see a habit and cheer (OpenSpec change habit-partners).
	s.registerHabitPartnerRoutes(mux)
	// End-to-end encryption (OpenSpec `e2ee`): wrapped key record and history purge.
	s.registerEncryptionRoutes(mux)
	// Read-only MCP endpoint and its owner toggle (OpenSpec `mcp-server`).
	s.registerMCPRoutes(mux)
	s.registerAgentAccountRoutes(mux)
	s.registerAgentWorkspaceAccessRoutes(mux)
	// Device relay for encrypted accounts' MCP calls (OpenSpec `mcp-device-relay`).
	s.registerRelayRoutes(mux)
	s.registerAppSignInRoutes(mux)
	s.registerDeviceSignInRoutes(mux)
	s.registerConnectedAppsRoutes(mux)
	// In-app assistant (OpenSpec `in-app-assistant`): settings, consent, usage
	// and the turn route over the same tool registry.
	s.registerAssistantRoutes(mux)
	// Who is in a note (OpenSpec `notes-presence`).
	s.registerPresenceRoutes(mux)
	// Email to task (OpenSpec `email-to-task`).
	s.registerEmailRoutes(mux)
	// Demo sandboxes (OpenSpec `demo-sandboxes`): registered on a demo instance only.
	s.registerDemoRoutes(mux)
}

// registerDataRoutes: sync, live updates, export, import and the generic REST
// collections, plus the 404 for unknown API routes.
func (s *Server) registerDataRoutes(mux *routes) {
	mux.handle("POST /api/v1/sync", signedIn, s.handleSync)
	mux.handle("GET /api/v1/sync/events", signedIn, s.handleEvents)
	mux.handle("GET /api/v1/export", signedIn, s.handleExport)
	// Import (OpenSpec `data-import`).
	mux.handle("POST /api/v1/import/preview", signedIn.DemoDenied(), s.handleImportPreview)
	mux.handle("POST /api/v1/import", signedIn.DemoDenied(), s.handleImportStart)
	mux.handle("POST /api/v1/import/todoist", signedIn.FullTokens().DemoDenied(), s.handleImportTodoist)
	mux.handle("GET /api/v1/import/jobs", signedIn, s.handleImportJobs)
	mux.handle("GET /api/v1/import/jobs/{id}", signedIn, s.handleImportJob)
	mux.handle("GET /api/v1/import/jobs/{id}/items", signedIn, s.handleImportItems)
	mux.handle("POST /api/v1/import/jobs/{id}/undo", signedIn.DemoDenied(), s.handleImportUndo)
	mux.handle("POST /api/v1/import/jobs/{id}/reminders", signedIn.DemoDenied(), s.handleImportReminders)
	// A saved view's tasks, evaluated on the server (rest-view-tasks).
	mux.handle("GET /api/v1/views/{id}/tasks", signedIn.Workspaces(), s.handleViewTasks)
	mux.handle("POST /api/v1/tasks/query", signedIn.Workspaces(), s.handleTaskQuery)
	mux.handle("GET /api/v1/{collection}", signedIn.Workspaces(), s.handleList)
	mux.handle("POST /api/v1/{collection}", signedIn.Workspaces(), s.handleCreate)
	mux.handle("GET /api/v1/{collection}/{id}", signedIn.Workspaces(), s.handleGet)
	mux.handle("PATCH /api/v1/{collection}/{id}", signedIn.Workspaces(), s.handlePatch)
	mux.handle("DELETE /api/v1/{collection}/{id}", signedIn.Workspaces(), s.handleDelete)
	// A known path asked with another method is a 405, anything else a 404
	// naming the method and path (api-method-not-allowed).
	mux.handle("/api/", public("unknown API routes answer 404 not_found, a known path with another method 405"), mux.unknownAPIRoute)
}

// registerWebAppRoutes serves the embedded web app; web is nil when only the
// API is wanted (tests).
func (s *Server) registerWebAppRoutes(mux *routes, web http.Handler) {
	if web != nil {
		// A branded instance (instance-branding) gets its name and icons in the
		// page and the manifest on the way out.
		web = s.brandedWeb(web)
		// A task's page offers the iPhone app in Safari (ios-app-banner).
		web = s.appBannerWeb(web)
		// The share sheet POSTs here when the service worker is not active yet.
		mux.handle("POST /share", public("the share sheet posts here before the service worker runs; it only redirects into the app"), s.handleSharePost)
		mux.handler("/", public("the web app; it signs in through the API"), web)
		// A public list page (public-links D7): no indexing and no referrer, so
		// the secret in its address never leaks to a site it links to.
		mux.handle("GET /public/", public("a public list page; its data comes from the public-link API"), func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("X-Robots-Tag", "noindex, nofollow")
			w.Header().Set("Referrer-Policy", "no-referrer")
			web.ServeHTTP(w, r)
		})
		// A task page (task-pages D8): its own small document, t.html, never the
		// app; no indexing, no referrer, never stored by a cache, no cookie.
		taskPage := func(w http.ResponseWriter, r *http.Request) {
			publicHeaders(w)
			r2 := r.Clone(r.Context())
			r2.URL.Path = "/t.html"
			web.ServeHTTP(noStoreWriter{w}, r2)
		}
		mux.handle("GET /t/", public("a task page; its data comes from the task page API"), taskPage)
		// A note page (note-public-links D1): the same document; the secret
		// decides which layout it shows.
		mux.handle("GET /n/", public("a note page; its data comes from the task page API"), taskPage)
		// A routine email's stop page (routines-shared-email D5): the same small
		// document, never the app; its data comes from the stop link API.
		mux.handle("GET /routine-emails/", public("a routine email's stop page; its data comes from the stop link API"), taskPage)
		// A request form's page (desk-forms D4): the same small document; with
		// ?embed=1 only the form's allowed origins may frame it.
		mux.handle("GET /f/", public("a request form's page; its data comes from the request form API").DemoDenied(), s.formPage(web))
	}
}
