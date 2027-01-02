// Package httpapi exposes the JSON API and wires authentication, the op log and
// the embedded web app into one http.Handler.
package httpapi

import (
	"context"
	"github.com/OpenTodoApp/opentodo/internal/a2a"
	"log/slog"
	"net/http"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/assistant"
	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/backup"
	"github.com/OpenTodoApp/opentodo/internal/blobs"
	"github.com/OpenTodoApp/opentodo/internal/calfeed"
	"github.com/OpenTodoApp/opentodo/internal/calsync"
	"github.com/OpenTodoApp/opentodo/internal/channels"
	"github.com/OpenTodoApp/opentodo/internal/config"
	"github.com/OpenTodoApp/opentodo/internal/demo"
	"github.com/OpenTodoApp/opentodo/internal/email"
	"github.com/OpenTodoApp/opentodo/internal/httpapi/httpx"
	"github.com/OpenTodoApp/opentodo/internal/httpapi/maproutes"
	"github.com/OpenTodoApp/opentodo/internal/httpapi/speech"
	"github.com/OpenTodoApp/opentodo/internal/importer"
	"github.com/OpenTodoApp/opentodo/internal/issues"
	"github.com/OpenTodoApp/opentodo/internal/mail"
	"github.com/OpenTodoApp/opentodo/internal/maps"
	"github.com/OpenTodoApp/opentodo/internal/mcp"
	"github.com/OpenTodoApp/opentodo/internal/mcpoauth"
	"github.com/OpenTodoApp/opentodo/internal/notify"
	"github.com/OpenTodoApp/opentodo/internal/oidc"
	"github.com/OpenTodoApp/opentodo/internal/partners"
	"github.com/OpenTodoApp/opentodo/internal/push"
	"github.com/OpenTodoApp/opentodo/internal/relay"
	"github.com/OpenTodoApp/opentodo/internal/rules"
	"github.com/OpenTodoApp/opentodo/internal/settings"
	"github.com/OpenTodoApp/opentodo/internal/stt"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/tenant/services"
	"github.com/OpenTodoApp/opentodo/internal/webhook"

	"github.com/OpenTodoApp/opentodo/internal/httpapi/davroutes"
)

const sessionCookie = "opentodo_session"

// Server holds the dependencies of the HTTP layer.
type Server struct {
	// clock is the request path's time source (clock.go): time.Now unless WithClock.
	clock   func() time.Time
	cfg     config.Config
	auth    *auth.Service
	audit   *audit.Recorder
	sync    *opsync.Service
	web     http.Handler
	log     *slog.Logger
	version string
	appsMu  sync.Mutex    // one change of a person's list of apps at a time (apps.go)
	openAPI openAPIServed // the API description, built on first request (openapi-description)
	// openAPIAnonymous is the description without the server's version (hide-version-before-sign-in).
	openAPIAnonymous openAPIServed
	// wrongHosts remembers the hosts already reported as not the base URL's.
	wrongHosts hostWarnings
	// blobs stores attachment files (attachments D2); nil without a data directory.
	blobs *blobs.Store
	// attachmentLimiter caps uploads per account (120/hour, attachments D5).
	attachmentLimiter *rateLimiter
	// presence is who has which note open (notes-presence), in memory only; its
	// limiter caps updates per account (600/minute: a caret moving for a minute).
	presence        presenceRooms
	presenceLimiter *rateLimiter
	// uploadsMu makes one account's upload room checks take turns, so of two
	// parallel uploads into one free slot exactly one gets it. The bytes they
	// hold live in the sync service's ledger (opsync.QuotaHolds), which a
	// restore through sync consults too (see checkRoom).
	uploadsMu sync.Mutex
	// requestMails counts the request messages being sent in the background
	// (desk-forms D8); tests wait for it.
	requestMails sync.WaitGroup
	// One limiter per purpose, per client address, 10 a minute each
	// (trusted-client-identity): limiter counts failed password sign-ins,
	// registerLimiter registrations and sign-up links, resetLimiter password
	// reset requests and links, invitePreviewLimiter invitation and project
	// invite links, publicLinkLimiter unknown public links, mcpLimiter MCP
	// requests without a valid token and passkeyLimiter passkey sign-ins.
	limiter, registerLimiter, resetLimiter, invitePreviewLimiter *rateLimiter
	publicLinkLimiter, mcpLimiter, passkeyLimiter                *rateLimiter
	// oauthRegisterLimiter caps anonymous MCP OAuth client registrations per
	// client address (mcp-oauth D3).
	oauthRegisterLimiter *rateLimiter
	// appTokenLimiter caps the app sign-in exchanges per address
	// (app-sign-in).
	appTokenLimiter *rateLimiter
	// devices holds the pending device sign-ins, in memory, and the limiters
	// below cap starting, polling, signing out and wrong user codes
	// (device-sign-in D2, D6).
	devices                                devicePending
	deviceStartLimiter, devicePollLimiter  *rateLimiter
	deviceSignOutLimiter                   *rateLimiter
	deviceWrongAccount, deviceWrongAddress *rateLimiter
	// deviceRefreshing lets one device refresh run at a time, so a request the
	// device left cannot finish after the one it sent instead
	// (device-lost-answer D2).
	deviceRefreshing sync.Mutex
	// accountLimiter counts failed passwords, second-factor codes and
	// re-authentications per account (accountFailures in 15 minutes), on top of
	// the per-address limits.
	accountLimiter *rateLimiter
	// passkeyOptions limits anonymous passkey challenge requests separately, so
	// the sign-in screen's autofill request does not use up password attempts.
	passkeyOptions *rateLimiter
	// todoistLimiter bounds Todoist API imports per account (todoist-api-import).
	todoistLimiter *rateLimiter
	// inviteLimiter caps invitation creation per account (20/hour).
	inviteLimiter *rateLimiter
	// projectInviteLimiter caps project invite link creation per account
	// (20/hour; OpenSpec `project-invite-links`), see projectinvites.go.
	projectInviteLimiter *rateLimiter
	// membersInviteOn is the owner's "members may invite new people" switch.
	membersInviteOn *settings.Switch
	// set is every service of the tenant (services.Build); the fields below
	// that hold a service are copied from it.
	set *services.Set
	// settings is the owner settings table (see also the switches, switch.go).
	settings *settings.Store
	// workspaceInviteLimiter caps workspace invite link creation per account
	// (20/hour; OpenSpec change workspaces), see workspaceinvites.go.
	workspaceInviteLimiter *rateLimiter
	// mfaLimiter guards the second sign-in step and reauthLimiter
	// re-authentication, per client address (10/min each; OpenSpec `mfa-totp`).
	mfaLimiter    *rateLimiter
	reauthLimiter *rateLimiter
	// adminLimiter caps mutating user-administration requests per acting
	// account (60/hour) and passwordLimiter self-service password changes per
	// account (10/hour) (OpenSpec `user-management` D9).
	adminLimiter    *rateLimiter
	passwordLimiter *rateLimiter
	// emailChangeLimiter caps email change requests per account (5/hour) and
	// avatarLimiter picture uploads per account (30/hour) (settings-refresh D10).
	emailChangeLimiter, avatarLimiter *rateLimiter
	// dav is the CalDAV endpoint (internal/httpapi/davroutes).
	dav *davroutes.Server
	// speech serves speech to text (internal/httpapi/speech); its limiter caps
	// phrases per account (30/minute).
	speech *speech.Routes
	// pushTestLimiter caps test pushes per account (5 per 10 minutes; OpenSpec
	// `push-test-delivery` D3), see push.go.
	pushTestLimiter *rateLimiter
	// appleDueLimiter caps the due route per iPhone registration (ios-push-relay D8).
	appleDueLimiter *rateLimiter
	// appleNoticeLimiter caps the notices route per registration (iphone-notices).
	appleNoticeLimiter *rateLimiter
	// appleDueMissLimiter caps failed due-token lookups per address, and
	// appleRegisterLimiter registrations per user (ios-push-relay).
	appleDueMissLimiter, appleRegisterLimiter *rateLimiter
	// appleHealth caches the delivery check's relay probe.
	appleHealth relayHealthCache
	// mail sends outgoing email (OpenSpec `outgoing-email`); nil on a demo
	// instance or when not wired, which means "not configured".
	mail *mail.Service
	// smtpTestLimiter caps test messages per account (5 per 10 minutes).
	smtpTestLimiter *rateLimiter
	// public holds the public-link limiters (OpenSpec `public-links`).
	public publicLimiters
	// pages limits task pages (OpenSpec task-pages), see taskpages.go.
	pages taskPageLimiters
	// importer previews, runs and undoes file imports (OpenSpec `data-import`).
	importer *importer.Service
	// hooks manages outbound webhooks; nil when not wired (routes answer 503).
	hooks *webhook.Service
	// unforwardedWarned: the one log warning about a trusted peer sending no
	// X-Forwarded-For has been written (see warnUnforwarded).
	unforwardedWarned atomic.Bool
	// background tracks work a handler leaves running after its answer (the
	// self-service password reset mail); tests wait for it.
	background sync.WaitGroup
	// webhookSendLimiter bounds hand-started test sends and redeliveries per user.
	webhookSendLimiter *rateLimiter

	// backups is nil when the server runs without the backup service (tests).
	backups *backup.Service
	// push is nil when web push is not wired (tests); see push.go.
	push *push.Service
	// tzOffsets caches each user's last reported zone offset (minutes east of UTC).
	tzOffsets sync.Map
	// tzNames caches each user's kept zone name ("" when none; server-zone-name).
	tzNames sync.Map
	// inbox serves in-app notifications (OpenSpec `task-assignment`).
	inbox *notify.InApp
	// oidc is single sign-on (OpenSpec `oidc-login`); oidcLimiter guards its
	// anonymous start and callback routes per client address (20/min).
	oidc *oidc.Service
	// pictureClient fetches provider pictures (oidc-profile-pictures); nil
	// means the outbound client.
	pictureClient *http.Client
	// brand caches the instance branding (instance-branding).
	brand       brandingState
	oidcLimiter *rateLimiter
	// caldavOn is the CalDAV toggle and davLimiter counts failed Basic
	// authentications per client address (10/min; OpenSpec `caldav`).
	caldavOn *settings.Switch
	// caldavPushOn is push to calendar apps (caldav-push).
	caldavPushOn *settings.Switch
	// Calendar feeds (calendar-feeds): the switch, the fetch worker and limiters.
	calFeedsOn      *settings.Switch
	calWorker       *calfeed.Worker
	calFetchLimiter *rateLimiter
	feedLimiter     *rateLimiter
	hookLimiter     *rateLimiter
	davLimiter      *rateLimiter
	// Issue import (issue-import): the switch, the poller and the
	// shared limit of hand-triggered checks and syncs.
	issuesOn *settings.Switch
	// a2aWorker and a2aOn are A2A delegation (a2a-dispatch) and its owner switch.
	a2aWorker *a2a.Worker
	a2aOn     *settings.Switch
	// Service desks (desk-forms): the owner switch, the public form limits and
	// the key that signs a form page's load time; see forms.go.
	desksOn     *settings.Switch
	forms       formLimiters
	issueWorker *issues.Worker
	// Calendar sync (calendar-two-way): the switch, the worker and the shared
	// limit of hand-triggered checks and syncs; see calsync.go.
	calsyncOn      *settings.Switch
	calsync        *calsync.Worker
	calsyncLimiter *rateLimiter
	// calsyncEventLimiter limits event writes (calendar-event-edits D4).
	calsyncEventLimiter *rateLimiter
	// Notification channels (notification-channels): the service and the
	// per-user limit of test messages; see channels.go.
	channels       *channels.Service
	channelLimiter *rateLimiter
	// stt is the speech-to-text service (settings-refresh D7), see stt.go.
	stt          *stt.Service
	issueLimiter *rateLimiter
	// maps is the map proxy and mapsLimiter the per-user search limit (OpenSpec
	// `task-locations`); see maps.go.
	maps      *maps.Service
	mapRoutes *maproutes.Routes
	// parseLimiter is the per-account quick-add parse limit (OpenSpec change
	// extension-v2, design D1).
	parseLimiter *rateLimiter
	// mcpSettings is the owner's AI assistants toggle and mcp the read-only MCP
	// server behind /mcp (OpenSpec `mcp-server`); see mcp.go.
	mcpSettings *mcp.Settings
	// mcpOAuth is the OAuth 2.1 state in front of /mcp (OpenSpec change
	// mcp-oauth): registered clients, pending codes and grants; see mcp_oauth.go.
	mcpOAuth *mcpoauth.Store
	// rules is the automation rules engine and ruleSwitch its owner switch
	// (automation-rules); rules is nil on a demo instance.
	rules      *rules.Engine
	ruleSwitch *settings.Switch
	mcp        *mcp.Server
	// agentTools is the AI agent tool registry behind /mcp and agentAccess the
	// users' "Allow AI assistants to make changes" switches (mcp-write-tools).
	agentTools  *agenttools.Registry
	agentAccess *agenttools.Access
	// agentExclusions is the per-project "Keep away from AI assistants" switch
	// (agent-planning-fields D9).
	agentExclusions *agenttools.Exclusions
	// relayStore and relayHub let an encrypted account's opted-in device answer
	// MCP tool calls (mcp-device-relay); see relay.go.
	relayStore *relay.Store
	relayHub   *relay.Hub
	// email is email capture (OpenSpec `email-to-task`); emailLimiter caps
	// inbox changes and rotations per account (30/hour).
	email        *email.Service
	emailLimiter *rateLimiter
	// memberAddLimiter counts adding people to a project or workspace by email,
	// per actor (memberAddsPerHour): an add answers whether an account exists
	// and needs no consent, so it must not be usable to list accounts or spam.
	memberAddLimiter *rateLimiter
	// partners are the habit partners and their cheers (OpenSpec change
	// habit-partners); see habitpartners.go.
	partners *partners.Service
	// demo is set on a demo instance (OpenSpec `demo-mode`); see demo.go.
	demo *demo.Service
	// assistant is the in-app assistant (OpenSpec `in-app-assistant`); see
	// assistant.go. assistantSetup lets tests adjust it once built.
	assistant      *assistant.Service
	assistantSetup func(*assistant.Service)
	// assistantTestLimiter limits members' own connection tests (assistant-member-provider).
	assistantTestLimiter *rateLimiter
	// routineDraftLimiter limits Describe it's drafts per user (routines-describe-it D4).
	routineDraftLimiter *rateLimiter
	// csp caches the page's Content-Security-Policy (assistant-on-device D3).
	csp cspCache
	// idemSalt makes Idempotency-Key ids unguessable (agent-ready-cli D5);
	// see idempotency.go.
	idemSalt string
	// hosted is set for a tenant a host serves (multi-tenant-host); see hosted.go.
	hosted bool
	// assistantSlots is the host's shared cap on assistant turns; nil when
	// self-hosted (host-assistant-concurrency).
	assistantSlots *assistant.Slots
	// routeTable records every registered route with its policy (policy.go).
	routeTable []routeEntry
	// streams counts open live-update streams per client address and in all
	// (SEC-6); see events.go.
	streams streamCounter
}

// opTS stamps REST-originated ops with the sync service's server clock
// (sync-convergence), shared with every other server-side writer, so two writes
// to one field within the same millisecond never tie under the winner rule.
func (s *Server) opTS() int64 { return s.sync.ServerTS() }

// New builds the router over the tenant's services (services.Build). web may
// be nil when only the API is wanted (tests).
func New(set *services.Set, web http.Handler, opts ...Option) http.Handler {
	s := newServer(set, web)
	for _, o := range opts {
		o(s)
	}
	s.wireServices()
	// Every route declares its access policy (route-authorization-policy); see
	// policy.go and router.go.
	mux := &routes{s: s, mux: http.NewServeMux()}
	s.registerRoutes(mux, s.web)
	s.routeTable = mux.table
	return s.securityHeaders(s.logRequests(auditContext(s.cors(s.demoGuard(s.hostGuard(mux.mux))))))
}

// newServer builds the Server over set with its rate limiters; the options
// run after it.
func newServer(set *services.Set, web http.Handler) *Server {
	s := &Server{clock: time.Now, set: set, cfg: set.Cfg, auth: set.Auth, audit: set.Auth.Audit(), sync: set.Sync, web: web, log: set.Log, version: set.Version,
		settings: set.Settings, importer: set.Importer, hooks: set.Hooks, inbox: set.Inbox, backups: set.Backups,
		mcpSettings: set.MCP, mcpOAuth: set.MCPOAuth, push: set.Push, channels: set.Channels, email: set.Email, calWorker: set.Calendar,
		issueWorker: set.Issues, calsync: set.CalSync, mail: set.Mail, demo: set.Demo, rules: set.Rules,
		ruleSwitch: set.RuleSwitch, oidc: set.OIDC, blobs: set.Blobs, maps: set.Maps, stt: set.STT, hosted: set.Hosted != nil,
		caldavOn: set.CalDAV, caldavPushOn: set.CalDAVPush, calFeedsOn: set.CalendarFeeds, issuesOn: set.IssuesOn, a2aWorker: set.A2A, a2aOn: set.A2AOn, desksOn: set.Desks, calsyncOn: set.CalendarSync,
		membersInviteOn: set.MembersInvite}
	// An away period's today is the user's own, the same for reminders, digests
	// and POST /api/v1/away (away-periods D4).
	if set.Push != nil {
		set.Push.SetUserZone(s.tzLocation)
	}
	if set.Digest != nil {
		set.Digest.SetUserZone(s.reportedZone)
	}
	if set.Hosted != nil {
		s.assistantSlots = set.Hosted.AssistantSlots
	}
	s.initLimiters()
	return s
}

// initLimiters creates the sign-in and account limiters, each kept by the
// tenant's store under its own name so a restart does not reset them
// (persistent-limits D2).
func (s *Server) initLimiters() {
	s.limiter, s.inviteLimiter = s.limit("login", 10, time.Minute), s.limit("invitation", 20, time.Hour)
	s.registerLimiter, s.resetLimiter = s.limit("register", 10, time.Minute), s.limit("reset", 10, time.Minute)
	s.invitePreviewLimiter, s.publicLinkLimiter = s.limit("invitation.preview", 10, time.Minute), s.limit("public.unknown", 10, time.Minute)
	s.mcpLimiter, s.oauthRegisterLimiter = s.limit("mcp.auth", 10, time.Minute), s.limit("oauth.register", 5, time.Minute)
	s.passkeyLimiter, s.passkeyOptions = s.limit("passkey", 10, time.Minute), s.limit("passkey.options", 10, time.Minute)
	s.todoistLimiter = s.limit("import.todoist", 10, time.Hour)
	s.accountLimiter = s.limit("account", accountFailures, accountWindow)
	s.mfaLimiter, s.reauthLimiter = s.limit("mfa", 10, time.Minute), s.limit("reauth", 10, time.Minute)
	s.adminLimiter, s.passwordLimiter = s.limit("admin", 60, time.Hour), s.limit("password", 10, time.Hour)
	s.emailChangeLimiter, s.avatarLimiter = s.limit("email.change", 5, time.Hour), s.limit("avatar", 30, time.Hour)
	s.oidcLimiter, s.davLimiter = s.limit("oidc", 20, time.Minute), s.limit("dav.auth", 10, time.Minute)
	s.emailLimiter, s.memberAddLimiter = s.limit("email", 30, time.Hour), s.limit("member.add", memberAddsPerHour, time.Hour)
}

// wireServices runs the HTTP layer's own start-up once the options have run:
// trusted proxies, the setup code, the idempotency salt, and the adapters that
// hand handler logic to the services (calendar sync's task source, the AI agent
// tools, the device relay). Every service itself is built by services.Build.
func (s *Server) wireServices() {
	setTrustedProxies(s.cfg.TrustedProxies, s.cfg.TrustCloudflare)
	s.announceSetupCode()
	s.warnSSOTrust()
	if err := s.loadIdempotencySalt(context.Background()); err != nil {
		// Without a stored salt keyed ids still derive per user; they are only
		// guessable by someone who knows the user id and the key.
		s.log.Error("idempotency salt unavailable", "err", err)
	}
	// Calendar sync writes the user's tasks as events with the task feed's selection.
	s.calsync.Tasks = s.feedTasksFor
	davLimiter := s.davLimiter
	s.dav = davroutes.New(davroutes.Deps{Sync: s.sync, Auth: s.auth, Log: s.log, On: s.caldavOn, Now: s.now, ApplyAs: s.applyAs,
		ClientIP: clientIP, PublicOrigin: s.publicOrigin, AuthBlocked: davLimiter.blocked, AuthFailed: davLimiter.allow,
		TZLocation: s.tzLocation, SeriesToday: s.seriesToday, ReminderOps: s.reminderOpsForTaskAs, RecurringCompletion: s.recurringCompletion,
		EncryptionEnabled: s.encryptionEnabled, Push: s.davPushDeps()})
	// The push job reads what changed as the endpoint serves it (caldav-push D5).
	if s.set.DavPush != nil {
		s.set.DavPush.Changes = s.dav.PushChanges
	}
	s.speech = &speech.Routes{STT: s.stt, Audit: s.audit, Log: s.log, Demo: s.cfg.Demo, Allow: s.limit("speech", 30, time.Minute).allow,
		Own: s.ownTranscriber, TranscribeOwn: s.transcribeOwn}
	s.mapRoutes = &maproutes.Routes{Maps: s.maps, Settings: s.settings, Audit: s.audit, Log: s.log, Demo: s.cfg.Demo,
		Allow: s.limit("maps.search", maproutes.SearchesPerMinute, time.Minute).allow}
	s.presenceLimiter = s.limit("presence", 600, time.Minute)
	if s.attachmentLimiter == nil {
		s.attachmentLimiter = s.limit("attachment.upload", 120, time.Hour)
	}
	// The request emails of the team's replies and resolutions (desk-forms D8).
	s.set.SetRequestObserver(s.observeRequests)
}

// internal answers 500 (or 503 while every password-hashing slot is busy) and
// logs the cause.
func (s *Server) internal(w http.ResponseWriter, err error) { httpx.Internal(w, s.log, err) }

// liveEntity loads the {id} entity of kind the caller can see and that is not
// deleted; it answers 404 with msg otherwise (an id never reveals anything).
func (s *Server) liveEntity(w http.ResponseWriter, r *http.Request, kind, msg string) (opsync.Entity, bool) {
	e, err := s.sync.Get(r.Context(), userFrom(r.Context()).ID, kind, r.PathValue("id"))
	if err != nil {
		s.internal(w, err)
		return nil, false
	}
	if e == nil || e.Deleted() {
		writeError(w, http.StatusNotFound, "not_found", msg)
		return nil, false
	}
	return e, true
}

// queryLimit reads the optional ?limit= of a list route: def when absent, else
// an integer from 1 to max. ok is false after it wrote the 400.
func queryLimit(w http.ResponseWriter, r *http.Request, def, max int) (int, bool) {
	v := r.URL.Query().Get("limit")
	if v == "" {
		return def, true
	}
	n, err := strconv.Atoi(v)
	if err != nil || n < 1 || n > max {
		writeError(w, http.StatusBadRequest, "invalid_input", "limit: must be an integer from 1 to "+strconv.Itoa(max))
		return 0, false
	}
	return n, true
}
