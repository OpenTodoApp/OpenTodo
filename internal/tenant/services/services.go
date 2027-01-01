// Package services builds every service of one tenant around its database:
// the composition root of a server (OpenSpec `multi-tenant-host`, design D1).
// internal/tenant opens the data directory and calls Build; internal/httpapi
// receives the Set and only registers routes over it, so nothing is built or
// seeded while routes are registered. httpapi's tests build their servers
// through Build too. This package must not import httpapi.
package services

import (
	"context"
	"database/sql"
	"github.com/OpenTodoApp/opentodo/internal/a2a"
	"log/slog"
	"sync/atomic"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/assistant"
	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/backup"
	"github.com/OpenTodoApp/opentodo/internal/blobs"
	"github.com/OpenTodoApp/opentodo/internal/calfeed"
	"github.com/OpenTodoApp/opentodo/internal/calsync"
	"github.com/OpenTodoApp/opentodo/internal/channels"
	"github.com/OpenTodoApp/opentodo/internal/compaction"
	"github.com/OpenTodoApp/opentodo/internal/config"
	"github.com/OpenTodoApp/opentodo/internal/davpush"
	"github.com/OpenTodoApp/opentodo/internal/demo"
	"github.com/OpenTodoApp/opentodo/internal/digest"
	"github.com/OpenTodoApp/opentodo/internal/email"
	"github.com/OpenTodoApp/opentodo/internal/eventlink"
	"github.com/OpenTodoApp/opentodo/internal/importer"
	"github.com/OpenTodoApp/opentodo/internal/issues"
	"github.com/OpenTodoApp/opentodo/internal/jobs"
	"github.com/OpenTodoApp/opentodo/internal/mail"
	"github.com/OpenTodoApp/opentodo/internal/maps"
	"github.com/OpenTodoApp/opentodo/internal/mcp"
	"github.com/OpenTodoApp/opentodo/internal/mcpoauth"
	"github.com/OpenTodoApp/opentodo/internal/notify"
	"github.com/OpenTodoApp/opentodo/internal/oidc"
	"github.com/OpenTodoApp/opentodo/internal/poll"
	"github.com/OpenTodoApp/opentodo/internal/push"
	"github.com/OpenTodoApp/opentodo/internal/ratelimit"
	"github.com/OpenTodoApp/opentodo/internal/rules"
	"github.com/OpenTodoApp/opentodo/internal/settings"
	"github.com/OpenTodoApp/opentodo/internal/stt"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/webhook"
)

// Options configure Build.
type Options struct {
	Version string
	Log     *slog.Logger
	// Restart is called when a restore confirmed in the web app needs the
	// tenant to be closed and opened again (backup-restore-web D1).
	Restart func() bool
	// Hosted is set when a host serves this tenant (multi-tenant-host D2, D4).
	Hosted *Hosted
	// PushOptions adjusts web push before it is built (tests point it at a
	// fake push service).
	PushOptions func(*push.Options)
	// WebhookOptions adjusts webhooks before they are built (tests drive the
	// worker with their own clock).
	WebhookOptions func(*webhook.Options)
	// Now is the clock of the weekly digest, issue polls, calendar sync,
	// automations and channels (a host passes its own, tests a fake one); nil
	// is time.Now.
	Now func() time.Time
}

// Hosted is what a host passes to each of its tenants.
type Hosted struct {
	// Name is the tenant name (the first label of its host name).
	Name string
	// PushSubject is the operator's VAPID contact (a mailto: or https: URI).
	PushSubject string
	// Quota bounds the tenant's writes (multi-tenant-host D5); nil means none.
	Quota opsync.Quota
	// MaxMembers caps the tenant's accounts; 0 means no limit.
	MaxMembers int
	// Workspaces lowers the workspace limits for this tenant (workspaces "Limits").
	Workspaces opsync.WorkspaceLimits
	// AssistantSlots is the host's one cap on running assistant turns, shared
	// by all its tenants (host-assistant-concurrency); nil gives the tenant
	// its own.
	AssistantSlots *assistant.Slots
	// Changed is called after every committed write and every wake-up of one
	// of the tenant's jobs, so the host can refresh the tenant's entries in the
	// "next due" index (D3).
	Changed func()
	// OnClose is called once the tenant has closed (the host's bookkeeping).
	OnClose func()
}

// Set is every service of one tenant.
type Set struct {
	// Cfg is the effective configuration (a demo instance turns sign-up and
	// web push off); Log and Version are Build's.
	Cfg     config.Config
	Log     *slog.Logger
	Version string
	// Hosted is the host's settings for this tenant; nil when self-hosted.
	Hosted *Hosted
	// Signal carries the services' wake-ups to whatever runs the tenant's jobs
	// (internal/jobs): the host from the start, a self-hosted server's runner
	// once this process leads the jobs, otherwise nothing.
	Signal *jobs.Signal

	Auth     *auth.Service
	Sync     *opsync.Service
	Settings *settings.Store
	Hooks    *webhook.Service
	Inbox    *notify.InApp
	Backups  *backup.Service
	MCP      *mcp.Settings
	MCPOAuth *mcpoauth.Store // OAuth in front of /mcp (mcp-oauth)
	Push     *push.Service   // nil when web push is off
	// Apple is iPhone push through the relay (ios-push-relay); nil with Push.
	Apple    *push.Apple
	Email    *email.Service
	Calendar *calfeed.Worker
	Issues   *issues.Worker  // issue connections (issue-import)
	A2A      *a2a.Worker     // A2A delegation to agent accounts (a2a-dispatch)
	CalSync  *calsync.Worker // calendar sync (calendar-two-way)
	// DavPush pushes calendar apps on change (caldav-push); its Changes come
	// from the CalDAV endpoint (httpapi), and it sends only with web push on.
	DavPush  *davpush.Job
	Mail     *mail.Service     // nil on a demo instance
	Digest   *digest.Service   // weekly digests (stats-and-review); nil with Mail
	Demo     *demo.Service     // nil unless OPENTODO_DEMO
	Rules    *rules.Engine     // automation rules (automation-rules); nil on a demo instance
	Channels *channels.Service // notification channels (notification-channels); nil on a demo instance
	Importer *importer.Service
	OIDC     *oidc.Service
	Blobs    *blobs.Store // attachment bytes; nil without a data directory or when unavailable
	Maps     *maps.Service
	STT      *stt.Service
	// Compaction removes superseded note history (op-log-compaction).
	Compaction *compaction.Service
	// Limits keeps the rate limit and agent limit windows (persistent-limits).
	Limits *ratelimit.Store

	// The owner switches (settings.Switch).
	RuleSwitch    *settings.Switch
	CalDAV        *settings.Switch
	CalDAVPush    *settings.Switch
	CalendarFeeds *settings.Switch
	IssuesOn      *settings.Switch
	A2AOn         *settings.Switch // owner switch: A2A delegation, off by default
	// Desks is "Service desks and request forms" (desk-forms D7), off by
	// default and fixed off on a demo instance.
	Desks *settings.Switch
	// requests is the HTTP layer's observer of desk requests (desk-forms D8):
	// it mails a request's requester about public replies and resolution.
	requests      atomic.Pointer[opsync.Observer]
	CalendarSync  *settings.Switch
	MembersInvite *settings.Switch
	// AppleRelay is "iPhone push through the OpenTodo relay" (ios-push-relay),
	// off by default, fixed off on a demo instance and on a host.
	AppleRelay *settings.Switch
	// ChannelsOn is the notification channels switch: Channels.Switch(), or a
	// switch of its own on a demo instance, which has no channel service.
	ChannelsOn *settings.Switch
}

// Build builds every service of a tenant over db (the writer) and reader (the
// query-only pool, may be nil), seeds the settings presets of cfg and wires
// the services to each other. It starts no background job.
func Build(ctx context.Context, cfg config.Config, db, reader *sql.DB, o Options) (*Set, error) {
	log := o.Log
	if log == nil {
		log = slog.Default()
	}
	if cfg.Demo {
		// Demo instance (OpenSpec `demo-mode`, docs/self-hosting/demo.md): no sign-up,
		// no web push, and none of the outbound integrations run.
		cfg.AllowSignup, cfg.PushDisabled = false, true
	}
	s := &Set{Cfg: cfg, Log: log, Version: o.Version, Hosted: o.Hosted, Settings: settings.New(db), Signal: &jobs.Signal{}}
	if h := o.Hosted; h != nil && h.Changed != nil {
		s.Signal.Attach(func(string) { h.Changed() }, h.Changed)
	}
	s.Auth = auth.NewService(db, cfg.SessionTTL, cfg.AllowSignup)
	s.Auth.SetSetupToken(cfg.SetupToken)
	s.Auth.SetSetupTokenFile(cfg.SetupTokenFile)
	s.Auth.SetSetupCodeRequired(cfg.SetupCodeRequired)
	// Without a base URL nothing pins the host a page was opened under, so a
	// first visit under a domain name needs the setup code
	// (host-check-without-base-url).
	s.Auth.SetSetupHostCheck(cfg.Origin() == "")
	s.Sync = opsync.NewService(db)
	if reader != nil {
		s.Sync.SetReader(reader)
	}
	var err error
	// Rate limits and agent limits outlive a restart (persistent-limits): the
	// limiters count in memory and the limits job writes what changed.
	if s.Limits, err = ratelimit.Open(ctx, db, o.Now, func() { s.Signal.Wake(jobs.Limits) }); err != nil {
		return nil, err
	}
	if s.Hooks, err = wireWebhooks(ctx, cfg, o, db, s.Auth, s.Sync, log); err != nil {
		return nil, err
	}
	s.Inbox = openInbox(ctx, db, s.Sync, log)
	s.Rules, s.RuleSwitch = openRules(cfg, o, db, s.Sync, s.Inbox, s.Hooks, log)
	// Calendar sync (calendar-two-way): the user's own calendar accounts, under
	// the webhooks' policy; task changes make it due soon (D9).
	s.CalSync = calsync.NewWorker(db, cfg.DataDir, s.Sync, s.Hooks.AllowPrivate, cfg.Google, o.Version, log)
	s.CalSync.Microsoft.Env = cfg.Microsoft
	if o.Now != nil {
		s.CalSync.SetClock(o.Now)
	}
	wireObserver(s.Sync, s.Hooks, s.Rules, s.Signal, s.CalSync, &s.requests, s.observeApple)
	s.DavPush = &davpush.Job{Store: davpush.NewStore(db, cfg.DataDir, o.Now), Cursor: s.Sync.Cursor, Log: log}
	if o.Hosted != nil {
		// A host runs a tenant's jobs one after another in one pass: a short run
		// keeps that pass moving; what is left is sent on the next one.
		s.DavPush.RunLimit = davpush.HostRunBudget
	}
	if s.Backups, err = openBackups(ctx, cfg, o, db, s.Auth, log); err != nil {
		return nil, err
	}
	if s.MCP, err = openMCPSettings(ctx, cfg, o.Hosted, db, log); err != nil {
		return nil, err
	}
	s.MCPOAuth = mcpoauth.New(db)
	s.Push = openPush(cfg, o, db, s.Sync, log)
	if s.Push != nil && s.Hooks != nil {
		// One outbound policy for registering and sending (caldav-push): the
		// webhook client, which honours "allow private targets" like CheckTarget.
		s.DavPush.Send = s.Push.Through(s.Hooks.Client())
	}
	s.Channels = openChannels(ctx, cfg, o, db, s.Sync, s.Push, s.Hooks, log)
	if s.Channels != nil {
		s.ChannelsOn = s.Channels.Switch()
	} else {
		s.ChannelsOn = channels.NewSwitch(db, log)
	}
	if s.Rules != nil {
		// A routine's Notify me reaches the inbox, the delivery channels and
		// the devices that opted in to routine notices (push-categories D3).
		routine := notify.Multi{s.Inbox}
		if s.Channels != nil {
			routine = append(routine, s.Channels)
		}
		if s.Push != nil {
			routine = append(routine, s.Push)
		}
		s.Rules.Routine = routine
	}
	s.Email = openEmail(cfg, o, db, s.Auth, s.Sync, log)
	// Calendar subscriptions (calendar-feeds) and issue connections
	// (issue-import), fetched under the webhooks' private-network policy.
	s.Calendar = &calfeed.Worker{Store: calfeed.NewStore(db), Fetcher: calfeed.NewFetcher(s.Hooks.AllowPrivate, o.Version), Base: poll.Base{Log: log}}
	// Tasks linked to a calendar's events follow them when the calendar is
	// stored, from a subscription or a connection (event-linked-tasks D3).
	follow := &eventlink.Follower{Sync: s.Sync, Feeds: calfeed.NewStore(db), Now: o.Now, Log: log}
	s.Calendar.Store.Changed = follow.Run
	if s.CalSync != nil {
		s.CalSync.Feeds.Changed = follow.Run
	}
	s.Issues = issues.NewWorker(db, cfg.DataDir, s.Sync, s.Hooks.AllowPrivate, o.Version, log)
	if o.Now != nil {
		s.Issues.SetClock(o.Now)
	}
	s.A2A = a2a.NewWorker(db, cfg.DataDir, s.Sync, s.Hooks.AllowPrivate, log)
	s.A2A.Audit = s.Auth.Audit()
	if o.Now != nil {
		s.A2A.SetClock(o.Now)
	}
	s.Mail, s.Digest = openMail(cfg, o, db, s.Auth, s.Sync, log)
	if s.Mail != nil {
		s.Mail.KeepLimits(s.Limits)
	}
	if s.Demo, err = startDemo(ctx, cfg, s.Auth, s.Sync, log); err != nil {
		return nil, err
	}
	s.wireWakes()
	s.openSwitches(ctx, db)
	s.openApple(db, o)
	s.wireAccounts()
	s.openImporter()
	s.openAttachments(ctx)
	s.openMaps()
	s.STT = stt.New(s.Settings, cfg.DataDir, cfg.STT, s.Hooks.AllowPrivate)
	s.Compaction = compaction.New(compaction.Options{DB: db, Reader: reader, Sync: s.Sync, Settings: s.Settings, DataDir: cfg.DataDir,
		Signal: s.Signal, Now: o.Now, Log: log})
	return s, nil
}

// SetRequestObserver installs the observer of desk requests' changes (the
// request emails, desk-forms D8); nil removes it.
func (s *Set) SetRequestObserver(o opsync.Observer) {
	if o == nil {
		s.requests.Store(nil)
		return
	}
	s.requests.Store(&o)
}
