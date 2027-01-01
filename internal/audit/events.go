// Package audit records security-relevant events (OpenSpec change `audit-log`).
//
// The event catalogue is closed and lives in this file. Events are built only
// through the typed constructors below: Event's detail payload is unexported, so
// code outside this package cannot attach arbitrary keys, and every key a
// constructor may set is in allowedDetailKeys. Task and project content can
// therefore never reach the log by accident; TestConstructorsNeverCarryEntityFields
// checks the allow-list against the op schema and a list of secret field names.
//
// Changes that add new ways to gain or change access (passkeys, oidc-login,
// mfa-totp, backups, roles) call the constructors for their events and record
// them with Recorder.RecordTx inside the transaction of the state change, or with
// Recorder.Record for pure observations.
package audit

import (
	"maps"
	"slices"
	"strconv"
)

// Name is an event name from the closed catalogue.
type Name string

// The event catalogue (design D1). Names not yet emitted by any capability simply
// never appear in the log.
const (
	LoginSucceededName     Name = "login.succeeded"
	LoginFailedName        Name = "login.failed"
	LogoutName             Name = "logout"
	MFAEnrolledName        Name = "mfa.enrolled"
	MFADisabledName        Name = "mfa.disabled"
	MFAResetName           Name = "mfa.reset"
	MFAChallengeFailedName Name = "mfa.challenge_failed"
	PasskeyRegisteredName  Name = "passkey.registered"
	PasskeyDeletedName     Name = "passkey.deleted"
	TokenCreatedName       Name = "token.created"
	TokenRevokedName       Name = "token.revoked"
	// CalDAV app passwords (OpenSpec `caldav`).
	AppPasswordCreatedName Name = "app_password.created"
	AppPasswordRevokedName Name = "app_password.revoked"
	// The task feed's secret (calendar-feeds D7); never the secret itself.
	CalendarFeedCreatedName Name = "calendar_feed.created"
	CalendarFeedRotatedName Name = "calendar_feed.rotated"
	CalendarFeedRevokedName Name = "calendar_feed.revoked"
	// A routine's address (routine-webhook-trigger D5); never the secret.
	RoutineHookCreatedName Name = "routine_hook.created"
	RoutineHookRotatedName Name = "routine_hook.rotated"
	RoutineHookRemovedName Name = "routine_hook.removed"
	// Email capture inbox address (OpenSpec `email-to-task`).
	EmailInboxCreatedName Name = "email_inbox.created"
	EmailInboxRotatedName Name = "email_inbox.rotated"
	EmailInboxUpdatedName Name = "email_inbox.updated"
	// Issue connections (OpenSpec `issue-connections`): never the host, token or filter.
	IssueConnectionCreatedName Name = "issue_connection.created"
	IssueConnectionUpdatedName Name = "issue_connection.updated"
	IssueConnectionDeletedName Name = "issue_connection.deleted"
	// A2A delegation connections (OpenSpec change a2a-dispatch): per agent account;
	// never the card, the endpoint, the credential or any task text.
	AgentConnectionCreatedName Name = "agent_connection.created"
	AgentConnectionUpdatedName Name = "agent_connection.updated"
	AgentConnectionDeletedName Name = "agent_connection.deleted"
	// AgentDelegationClosedName: a task delegated to an agent account ended (a2a-dispatch).
	AgentDelegationClosedName Name = "agent_delegation.closed"
	// Calendar sync connections (OpenSpec change calendar-two-way): never the
	// server address, username, password, token or a calendar's name.
	CalendarConnectionCreatedName Name = "calendar_connection.created"
	CalendarConnectionUpdatedName Name = "calendar_connection.updated"
	// CalendarEventChangedName: an event of a connected calendar changed or
	// deleted from OpenTodo (calendar-event-edits D4), never its title.
	CalendarEventChangedName      Name = "calendar_event.changed"
	CalendarConnectionDeletedName Name = "calendar_connection.deleted"
	// ContactsReadName: an address book was read for import (people-address-book D2).
	ContactsReadName Name = "contacts.read"
	// OAuth clients for the MCP endpoint (mcp-oauth): the client id and scope
	// only, never its secret, a code or a refresh token.
	MCPOAuthClientCreatedName Name = "mcp_oauth.client_created"
	MCPOAuthClientDeletedName Name = "mcp_oauth.client_deleted"
	MCPOAuthGrantedName       Name = "mcp_oauth.granted"
	MCPOAuthRevokedName       Name = "mcp_oauth.revoked"
	// A refresh token that was already exchanged came back, and its grant was
	// revoked (mcp-oauth-refresh-rotation).
	MCPOAuthRefreshReusedName Name = "mcp_oauth.refresh_reused"
	// A person disconnected an AI app from their account (connected-apps-list).
	MCPOAuthDisconnectedName Name = "mcp_oauth.disconnected"
	// Notification delivery channels (OpenSpec change notification-channels):
	// created, deleted, and changed settings or secrets by name.
	NotificationChannelCreatedName Name = "notification_channel.created"
	NotificationChannelUpdatedName Name = "notification_channel.updated"
	NotificationChannelDeletedName Name = "notification_channel.deleted"
	InvitationCreatedName          Name = "invitation.created"
	InvitationAcceptedName         Name = "invitation.accepted"
	InvitationRevokedName          Name = "invitation.revoked"
	// Project invite links (OpenSpec `project-invite-links`).
	ProjectInviteCreatedName  Name = "project_invite.created"
	ProjectInviteRevokedName  Name = "project_invite.revoked"
	ProjectInviteAcceptedName Name = "project_invite.accepted"
	// Public links (OpenSpec `public-links`).
	PublicLinkCreatedName Name = "public_link.created"
	PublicLinkRevokedName Name = "public_link.revoked"
	// A project kept away from AI assistants or allowed again (OpenSpec change
	// agent-planning-fields).
	ProjectAgentAccessName Name = "project.agent_access"
	// Task pages (OpenSpec `task-pages`).
	TaskPagePublishedName Name = "task_page.published"
	TaskPageRevokedName   Name = "task_page.revoked"
	// Request form links (OpenSpec change desk-forms).
	FormLinkCreatedName  Name = "form_link.created"
	FormLinkRevokedName  Name = "form_link.revoked"
	RoleChangedName      Name = "role.changed"
	SettingsChangedName  Name = "settings.changed"
	IdentityLinkedName   Name = "identity.linked"
	IdentityUnlinkedName Name = "identity.unlinked"
	ExportRequestedName  Name = "export.requested"
	AuditExportedName    Name = "audit.exported"
	BackupCreatedName    Name = "backup.created"
	BackupRestoredName   Name = "backup.restored"
	// Web restore (backup-restore-web).
	BackupRestoreRequestedName  Name = "backup.restore_requested"
	BackupRestoreFailedName     Name = "backup.restore_failed"
	BackupSafetyCopyDeletedName Name = "backup.safety_copy_deleted"
	// User administration (user-management).
	UserDeactivatedName        Name = "user.deactivated"
	UserReactivatedName        Name = "user.reactivated"
	UserDeletedName            Name = "user.deleted"
	PasswordResetIssuedName    Name = "password.reset_issued"
	PasswordResetCompletedName Name = "password.reset_completed"
	PasswordChangedName        Name = "password.changed"
	// SignedOutEverywhereName: the account ended every session and revoked its
	// tokens and app passwords (route-authorization-policy).
	SignedOutEverywhereName Name = "sessions.revoked"
	OwnerTransferredName    Name = "owner.transferred"
	// A write tool call made with an `agent` token (mcp-write-tools D6): the
	// one deliberate exception to "task edits are not events", without content.
	AgentWriteName Name = "agent.write"
	// Outgoing email (OpenSpec `outgoing-email`): a message sent or refused.
	EmailSentName   Name = "email.sent"
	EmailFailedName Name = "email.failed"
	// A device of an encrypted account opted in to answer AI connectors, and
	// opted out (mcp-device-relay): never a relayed value.
	RelayEnabledName  Name = "relay.enabled"
	RelayDisabledName Name = "relay.disabled"
	// Profile changes (settings-refresh D10): never the old or new name, email
	// or picture.
	NameChangedName          Name = "account.name_changed"
	EmailChangeRequestedName Name = "account.email_change_requested"
	EmailChangedName         Name = "account.email_changed"
	AvatarChangedName        Name = "account.avatar_changed"
	// Workspaces, their members and groups, and group grants on projects
	// (OpenSpec change workspaces, design D9): ids only, never a name.
	WorkspaceCreatedName            Name = "workspace.created"
	WorkspaceRenamedName            Name = "workspace.renamed"
	WorkspaceFeaturesChangedName    Name = "workspace.features_changed"
	WorkspaceDeletedName            Name = "workspace.deleted"
	WorkspaceTransferredName        Name = "workspace.transferred"
	WorkspaceMemberAddedName        Name = "workspace.member_added"
	WorkspaceMemberRoleChangedName  Name = "workspace.member_role_changed"
	WorkspaceMemberRemovedName      Name = "workspace.member_removed"
	WorkspaceGroupCreatedName       Name = "workspace.group_created"
	WorkspaceGroupDeletedName       Name = "workspace.group_deleted"
	WorkspaceGroupMemberAddedName   Name = "workspace.group_member_added"
	WorkspaceGroupMemberRemovedName Name = "workspace.group_member_removed"
	// A person added to a shared project by its owner or an admin (ids only).
	ProjectMemberAddedName      Name = "project.member_added"
	ProjectGrantAddedName       Name = "project.grant_added"
	ProjectGrantChangedName     Name = "project.grant_changed"
	ProjectGrantRemovedName     Name = "project.grant_removed"
	WorkspaceInviteCreatedName  Name = "workspace_invite.created"
	WorkspaceInviteAcceptedName Name = "workspace_invite.accepted"
	WorkspaceInviteRevokedName  Name = "workspace_invite.revoked"
	// Membership invitations (OpenSpec change member-add-consent): ids and
	// roles only, never the invited address or a name.
	MemberInvitationCreatedName   Name = "member_invitation.created"
	MemberInvitationAcceptedName  Name = "member_invitation.accepted"
	MemberInvitationDeclinedName  Name = "member_invitation.declined"
	MemberInvitationCancelledName Name = "member_invitation.cancelled"
	// Agent accounts (OpenSpec change agent-accounts): ids only.
	AgentCreatedName     Name = "agent.created"
	AgentRenamedName     Name = "agent.renamed"
	AgentDisabledName    Name = "agent.disabled"
	AgentReactivatedName Name = "agent.reactivated"
	AgentDeletedName     Name = "agent.deleted"
	// Agent access to all projects of a workspace (agent-project-access): the
	// owner's switch, and a project leaving an agent out. Ids only.
	AgentWorkspaceAccessName Name = "agent.workspace_access"
	AgentLeftOutName         Name = "agent.left_out"
)

// Names lists the whole catalogue in a stable order (used by the API docs, the
// client filter and validation of the `name` filter).
var Names = []Name{
	LoginSucceededName, LoginFailedName, LogoutName,
	MFAEnrolledName, MFADisabledName, MFAResetName, MFAChallengeFailedName,
	PasskeyRegisteredName, PasskeyDeletedName,
	TokenCreatedName, TokenRevokedName,
	AppPasswordCreatedName, AppPasswordRevokedName,
	CalendarFeedCreatedName, CalendarFeedRotatedName, CalendarFeedRevokedName,
	RoutineHookCreatedName, RoutineHookRotatedName, RoutineHookRemovedName,
	EmailInboxCreatedName, EmailInboxRotatedName, EmailInboxUpdatedName,
	IssueConnectionCreatedName, IssueConnectionUpdatedName, IssueConnectionDeletedName,
	AgentConnectionCreatedName, AgentConnectionUpdatedName, AgentConnectionDeletedName, AgentDelegationClosedName,
	CalendarConnectionCreatedName, CalendarConnectionUpdatedName, CalendarConnectionDeletedName, CalendarEventChangedName, ContactsReadName,
	MCPOAuthClientCreatedName, MCPOAuthClientDeletedName, MCPOAuthGrantedName, MCPOAuthRevokedName, MCPOAuthRefreshReusedName, MCPOAuthDisconnectedName,
	NotificationChannelCreatedName, NotificationChannelUpdatedName, NotificationChannelDeletedName,
	InvitationCreatedName, InvitationAcceptedName, InvitationRevokedName,
	ProjectInviteCreatedName, ProjectInviteRevokedName, ProjectInviteAcceptedName,
	PublicLinkCreatedName, PublicLinkRevokedName,
	ProjectAgentAccessName,
	TaskPagePublishedName, TaskPageRevokedName,
	FormLinkCreatedName, FormLinkRevokedName,
	RoleChangedName, SettingsChangedName,
	IdentityLinkedName, IdentityUnlinkedName,
	ExportRequestedName, AuditExportedName,
	BackupCreatedName, BackupRestoredName,
	BackupRestoreRequestedName, BackupRestoreFailedName, BackupSafetyCopyDeletedName,
	UserDeactivatedName, UserReactivatedName, UserDeletedName,
	PasswordResetIssuedName, PasswordResetCompletedName, PasswordChangedName,
	SignedOutEverywhereName,
	OwnerTransferredName,
	AgentWriteName,
	EmailSentName, EmailFailedName,
	RelayEnabledName, RelayDisabledName,
	NameChangedName, EmailChangeRequestedName, EmailChangedName, AvatarChangedName,
	WorkspaceCreatedName, WorkspaceRenamedName, WorkspaceFeaturesChangedName, WorkspaceDeletedName, WorkspaceTransferredName,
	WorkspaceMemberAddedName, WorkspaceMemberRoleChangedName, WorkspaceMemberRemovedName,
	WorkspaceGroupCreatedName, WorkspaceGroupDeletedName, WorkspaceGroupMemberAddedName, WorkspaceGroupMemberRemovedName,
	ProjectMemberAddedName,
	ProjectGrantAddedName, ProjectGrantChangedName, ProjectGrantRemovedName,
	WorkspaceInviteCreatedName, WorkspaceInviteAcceptedName, WorkspaceInviteRevokedName,
	MemberInvitationCreatedName, MemberInvitationAcceptedName, MemberInvitationDeclinedName, MemberInvitationCancelledName,
	AgentCreatedName, AgentRenamedName, AgentDisabledName, AgentReactivatedName, AgentDeletedName,
	AgentWorkspaceAccessName, AgentLeftOutName,
}

// PersonalNames are the events a user sees about themselves in
// GET /api/v1/me/activity: sign-ins, sign-outs, credentials and tokens.
var PersonalNames = []Name{
	LoginSucceededName, LoginFailedName, LogoutName,
	MFAEnrolledName, MFADisabledName, MFAResetName, MFAChallengeFailedName,
	PasskeyRegisteredName, PasskeyDeletedName,
	TokenCreatedName, TokenRevokedName,
	AppPasswordCreatedName, AppPasswordRevokedName,
	CalendarFeedCreatedName, CalendarFeedRotatedName, CalendarFeedRevokedName,
	RoutineHookCreatedName, RoutineHookRotatedName, RoutineHookRemovedName,
	EmailInboxCreatedName, EmailInboxRotatedName, EmailInboxUpdatedName,
	IssueConnectionCreatedName, IssueConnectionUpdatedName, IssueConnectionDeletedName,
	AgentConnectionCreatedName, AgentConnectionUpdatedName, AgentConnectionDeletedName, AgentDelegationClosedName,
	CalendarConnectionCreatedName, CalendarConnectionUpdatedName, CalendarConnectionDeletedName, CalendarEventChangedName, ContactsReadName,
	NotificationChannelCreatedName, NotificationChannelUpdatedName, NotificationChannelDeletedName,
	MCPOAuthDisconnectedName,
	IdentityLinkedName, IdentityUnlinkedName,
	PasswordResetCompletedName, PasswordChangedName,
	SignedOutEverywhereName,
	AgentWriteName,
	RelayEnabledName, RelayDisabledName,
	NameChangedName, EmailChangeRequestedName, EmailChangedName, AvatarChangedName,
}

// Known reports whether n is in the catalogue.
func Known(n Name) bool {
	return slices.Contains(Names, n)
}

// Outcome of an event.
const (
	Success = "success"
	Failure = "failure"
)

// Login failure reasons.
const (
	ReasonUnknownAccount = "unknown_account"
	ReasonWrongPassword  = "wrong_password"
	ReasonRateLimited    = "rate_limited"
	// Passkey sign-in failures.
	ReasonUnknownPasskey  = "unknown_passkey"
	ReasonPasskeyRejected = "passkey_rejected"
	ReasonPasskeyCounter  = "passkey_counter_regression"
	// ReasonDeactivated: the correct password of a deactivated account.
	ReasonDeactivated = "deactivated"
)

// allowedDetailKeys is the complete set of keys an event's details may carry:
// identifiers, names of credentials and settings, and short reason codes. Never
// add a key that could hold a field of a synced entity, a password, a token
// secret, a one-time code or a recovery code.
var allowedDetailKeys = map[string]bool{
	"method":            true, // sign-in method: password, register, passkey, oidc
	"email":             true, // snapshot of the account's email (readable after deletion)
	"reason":            true, // short failure reason code
	"token_id":          true,
	"token_name":        true,
	"token_scope":       true, // full | read | agent | admin (mcp-server, mcp-write-tools, route-authorization-policy)
	"tool":              true, // name of an AI assistant write tool (mcp-write-tools)
	"app_password_id":   true,
	"app_password_name": true,
	"invitation_id":     true,
	"invited_email":     true, // email an invitation is bound to, if any
	// Project invite links: the link id, the project's id (not under
	// "project_id", which is an op field name) and the granted project role.
	"project_invite_id": true,
	"shared_project_id": true,
	"project_role":      true,
	"passkey_id":        true,
	"passkey_name":      true,
	"setting":           true, // settings key, e.g. audit.retention_days
	"from":              true, // previous value of a setting or role
	"to":                true, // new value of a setting or role
	"provider":          true, // identity provider name, or an issue connection's provider (github, gitlab, jira…)
	"connection_id":     true, // id of an issue or calendar connection (never its host, username or secret)
	"delegation_id":     true, // id of an A2A delegation (its message id; never the task text)
	"state":             true, // end state of an A2A delegation, or a reason code
	"event_action":      true, // updated | deleted | undone, for an event of a connected calendar (calendar-event-edits)
	// OAuth clients (mcp-oauth): the client's id, never its secret or a token it
	// was given, and never a client name it chose for itself.
	"oauth_client_id": true,
	// A signed-in device (device-sign-in): the name it gave itself, cleaned,
	// and the number of workspaces it was limited to (0 for all of them).
	"device_name":     true,
	"workspace_count": true,
	// A notification channel's id and kind (ntfy, pushover, gotify, webhook),
	// never its address, topic, token or user key.
	"notification_channel_id": true,
	"channel_kind":            true,
	"format":                  true, // export format
	"count":                   true, // number of exported events, or entities an assistant changed
	"backup_id":               true,
	"source":                  true, // restore source: archive, upload or safety-copy
	"reset_id":                true, // id of a password reset link (never its secret)
	"email_kind":              true, // kind of an outgoing message: verify_signup, password_reset, invitation, project_invite, test
	"public_link_id":          true, // id of a public link (never its secret)
	"link_rights":             true, // view | tick; view | reply | tick for a task page
	"task_page_id":            true, // id of a task page (never its secret, label or share key)
	// A request form's link and its form (desk-forms): ids only, never the
	// secret, the form's name or its fields. Not "form_id", an op field name.
	"form_link_id": true,
	"link_form_id": true,
	// The project whose "Keep away from AI assistants" switch changed (never its name).
	"access_project_id": true,
	// Sign out everywhere (route-authorization-policy): how much it ended.
	"session_count":      true,
	"device_count":       true,
	"token_count":        true,
	"app_password_count": true,
	"oauth_grant_count":  true,
	// Device relay (mcp-device-relay): the device that answers AI connectors.
	// Not "device_id", which is an op field name.
	"relay_device_id":    true,
	"relay_device_label": true,
	// Workspaces (OpenSpec change workspaces): ids and roles only. Not
	// "workspace_id", which is an op field name.
	"workspace":           true,
	"group":               true,
	"workspace_role":      true,
	"workspace_invite_id": true,
	// Membership invitations (member-add-consent): the invitation's id.
	"member_invitation_id": true,
}

// Event is one security-relevant occurrence. Build it with a constructor.
type Event struct {
	Name     Name
	Outcome  string
	ActorID  string // account that acted; empty when unknown (failed sign-in)
	TargetID string // account acted upon, when different from the actor
	details  map[string]string
}

// Details returns a copy of the event's allow-listed detail payload.
func (e Event) Details() map[string]string { return maps.Clone(e.details) }

// Failed returns a copy of e with outcome failure and the given reason code, for
// capabilities whose state change can fail (e.g. a backup restore).
func (e Event) Failed(reason string) Event {
	e.Outcome = Failure
	e.details = maps.Clone(e.details)
	if e.details == nil {
		e.details = map[string]string{}
	}
	e.details["reason"] = reason
	return e
}

func ev(name Name, outcome, actor, target string, kv ...string) Event {
	e := Event{Name: name, Outcome: outcome, ActorID: actor, TargetID: target}
	if target == actor {
		e.TargetID = ""
	}
	for i := 0; i+1 < len(kv); i += 2 {
		if kv[i+1] == "" {
			continue
		}
		if e.details == nil {
			e.details = map[string]string{}
		}
		e.details[kv[i]] = kv[i+1]
	}
	return e
}

// ---- access ----

// LoginSucceeded records a sign-in. method is password, register, passkey or oidc.
func LoginSucceeded(userID, email, method string) Event {
	return ev(LoginSucceededName, Success, userID, "", "email", email, "method", method)
}

// LoginFailed records a refused sign-in. targetID and email are empty when the
// account does not exist; the submitted password is never passed in.
func LoginFailed(targetID, email, reason string) Event {
	return ev(LoginFailedName, Failure, "", targetID, "email", email, "reason", reason)
}

// Logout records a sign-out.
func Logout(userID string) Event { return ev(LogoutName, Success, userID, "") }

// ---- second factor (mfa-totp) ----

// MFAEnrolled records a user enabling a second factor (method, e.g. totp).
func MFAEnrolled(userID, method string) Event {
	return ev(MFAEnrolledName, Success, userID, "", "method", method)
}

// MFADisabled records a second factor being turned off by actor for target.
func MFADisabled(actorID, targetID, method string) Event {
	return ev(MFADisabledName, Success, actorID, targetID, "method", method)
}

// MFAReset records the owner resetting another account's second factor.
func MFAReset(actorID, targetID string) Event {
	return ev(MFAResetName, Success, actorID, targetID)
}

// MFAChallengeFailed records a wrong second-factor code. The code itself is never
// passed in; reason is a short code such as wrong_code or expired.
func MFAChallengeFailed(targetID, reason string) Event {
	return ev(MFAChallengeFailedName, Failure, "", targetID, "reason", reason)
}

// ---- passkeys ----

// PasskeyRegistered records a new passkey.
func PasskeyRegistered(userID, passkeyID, name string) Event {
	return ev(PasskeyRegisteredName, Success, userID, "", "passkey_id", passkeyID, "passkey_name", name)
}

// PasskeyDeleted records the removal of a passkey by actor from target's account.
func PasskeyDeleted(actorID, targetID, passkeyID, name string) Event {
	return ev(PasskeyDeletedName, Success, actorID, targetID, "passkey_id", passkeyID, "passkey_name", name)
}

// ---- API tokens ----

// TokenCreatedScoped records a new API token with its scope (never its secret).
func TokenCreatedScoped(userID, tokenID, name, scope string) Event {
	return ev(TokenCreatedName, Success, userID, "", "token_id", tokenID, "token_name", name, "token_scope", scope)
}

// AgentWrite records one write tool call of an AI assistant's `agent` token
// (mcp-write-tools D6): the tool name, the token and how many entities it
// changed. Never content and never entity ids. A refused call is recorded with
// Failed(reason) and count 0.
func AgentWrite(userID, tool, tokenID, tokenName string, count int) Event {
	return ev(AgentWriteName, Success, userID, "", "tool", tool, "token_id", tokenID, "token_name", tokenName, "count", strconv.Itoa(count))
}

// RelayEnabled records that a device of an encrypted account opted in to
// answer AI connectors (mcp-device-relay D3); never a relayed value.
func RelayEnabled(userID, deviceID, label string) Event {
	return ev(RelayEnabledName, Success, userID, "", "relay_device_id", deviceID, "relay_device_label", label)
}

// RelayDisabled records the end of a device's opt-in and why: user, locked,
// signed_out or encryption_off.
func RelayDisabled(userID, deviceID, label, reason string) Event {
	return ev(RelayDisabledName, Success, userID, "", "relay_device_id", deviceID, "relay_device_label", label, "reason", reason)
}

// TokenRevoked records a revoked API token.
func TokenRevoked(userID, tokenID, name string) Event {
	return ev(TokenRevokedName, Success, userID, "", "token_id", tokenID, "token_name", name)
}

// ---- CalDAV app passwords ----

// AppPasswordCreated records a new CalDAV app password (never its secret).
func AppPasswordCreated(userID, id, name string) Event {
	return ev(AppPasswordCreatedName, Success, userID, "", "app_password_id", id, "app_password_name", name)
}

// CalendarFeedCreated, CalendarFeedRotated and CalendarFeedRevoked record the
// life of the user's task feed URL (no detail: the secret is never recorded).
func CalendarFeedCreated(userID string) Event {
	return ev(CalendarFeedCreatedName, Success, userID, "")
}
func CalendarFeedRotated(userID string) Event {
	return ev(CalendarFeedRotatedName, Success, userID, "")
}
func CalendarFeedRevoked(userID string) Event {
	return ev(CalendarFeedRevokedName, Success, userID, "")
}

// RoutineHookCreated, RoutineHookRotated and RoutineHookRemoved record a
// change of a routine's address, naming the routine and never the secret.
func RoutineHookCreated(userID, ruleID string) Event {
	return ev(RoutineHookCreatedName, Success, userID, ruleID)
}
func RoutineHookRotated(userID, ruleID string) Event {
	return ev(RoutineHookRotatedName, Success, userID, ruleID)
}
func RoutineHookRemoved(userID, ruleID string) Event {
	return ev(RoutineHookRemovedName, Success, userID, ruleID)
}

// AppPasswordRevoked records a revoked CalDAV app password.
func AppPasswordRevoked(userID, id, name string) Event {
	return ev(AppPasswordRevokedName, Success, userID, "", "app_password_id", id, "app_password_name", name)
}

// ---- email capture ----

// EmailInboxCreated records the creation of an account's inbox address (never
// its secret).
func EmailInboxCreated(userID string) Event {
	return ev(EmailInboxCreatedName, Success, userID, "")
}

// EmailInboxRotated records a new inbox address secret; the old one stops
// working at once.
func EmailInboxRotated(userID string) Event {
	return ev(EmailInboxRotatedName, Success, userID, "")
}

// EmailInboxUpdated records a change of an inbox setting: setting is "enabled"
// (from/to true or false) or "allowlist" (from/to are entry counts, never the
// addresses).
func EmailInboxUpdated(userID, setting, from, to string) Event {
	return ev(EmailInboxUpdatedName, Success, userID, "", "setting", setting, "from", from, "to", to)
}

// ---- issue connections ----

// IssueConnectionCreated records a new issue connection: its id and provider,
// never the host, the token or the filter.
func IssueConnectionCreated(userID, connID, provider string) Event {
	return ev(IssueConnectionCreatedName, Success, userID, "", "connection_id", connID, "provider", provider)
}

// IssueConnectionUpdated records a change of a connection: setting names what
// changed (host, filter, project, labels, interval, name, enabled, token; a
// comma-separated list when several did), never a value.
func IssueConnectionUpdated(userID, connID, provider, setting string) Event {
	return ev(IssueConnectionUpdatedName, Success, userID, "", "connection_id", connID, "provider", provider, "setting", setting)
}

// IssueConnectionDeleted records a deleted connection (its token removed).
func IssueConnectionDeleted(userID, connID, provider string) Event {
	return ev(IssueConnectionDeletedName, Success, userID, "", "connection_id", connID, "provider", provider)
}

// AgentConnectionCreated records an owner connecting an agent account to an A2A agent.
func AgentConnectionCreated(userID, agentID string) Event {
	return ev(AgentConnectionCreatedName, Success, userID, "", "connection_id", agentID)
}

// AgentConnectionUpdated records a change of an agent account's A2A connection: setting
// names what changed ("card", "token").
func AgentConnectionUpdated(userID, agentID, setting string) Event {
	return ev(AgentConnectionUpdatedName, Success, userID, "", "connection_id", agentID, "setting", setting)
}

// AgentDelegationClosed records a task delegated to an agent account ending: the state it
// ended in (completed, failed, canceled, ...) or a reason code. The task's title and
// description never reach the log.
func AgentDelegationClosed(agentID, delegationID, state string) Event {
	return ev(AgentDelegationClosedName, Success, agentID, "", "delegation_id", delegationID, "state", state)
}

// AgentConnectionDeleted records an owner removing an agent account's A2A connection.
func AgentConnectionDeleted(userID, agentID string) Event {
	return ev(AgentConnectionDeletedName, Success, userID, "", "connection_id", agentID)
}

// ---- calendar sync connections ----

// CalendarConnectionCreated records a new calendar connection: its id and
// provider (caldav | google), never the address, username or secret.
func CalendarConnectionCreated(userID, connID, provider string) Event {
	return ev(CalendarConnectionCreatedName, Success, userID, "", "connection_id", connID, "provider", provider)
}

// CalendarConnectionUpdated records a change of a calendar connection: setting
// names what changed (password, calendars, name, enabled, options,
// reconnected; a comma-separated list when several did), never a value.
func CalendarConnectionUpdated(userID, connID, provider, setting string) Event {
	return ev(CalendarConnectionUpdatedName, Success, userID, "", "connection_id", connID, "provider", provider, "setting", setting)
}

// CalendarEventChanged records an event of a connected calendar changed,
// deleted or restored from OpenTodo: the connection, the provider, the
// action and, for an assistant's change, its token; never a title or time.
func CalendarEventChanged(userID, connID, provider, action, tokenID string) Event {
	if tokenID != "" {
		return ev(CalendarEventChangedName, Success, userID, "", "connection_id", connID, "provider", provider, "event_action", action, "token_id", tokenID)
	}
	return ev(CalendarEventChangedName, Success, userID, "", "connection_id", connID, "provider", provider, "event_action", action)
}

// ContactsRead records an address book read for import: how many contacts and
// the connection, "" for typed credentials; never a name or an address.
func ContactsRead(userID, connID string, contacts int) Event {
	return ev(ContactsReadName, Success, userID, "", "connection_id", connID, "count", strconv.Itoa(contacts))
}

// CalendarConnectionDeleted records a deleted calendar connection (its secret removed).
func CalendarConnectionDeleted(userID, connID, provider string) Event {
	return ev(CalendarConnectionDeletedName, Success, userID, "", "connection_id", connID, "provider", provider)
}

// ---- OAuth clients for the MCP endpoint ----

// MCPOAuthClientCreated records a registered client: its id, its scope and how
// it came to exist (manual by the owner, or dynamic registration).
func MCPOAuthClientCreated(userID, clientID, scope, method string) Event {
	return ev(MCPOAuthClientCreatedName, Success, userID, "", "oauth_client_id", clientID, "token_scope", scope, "method", method)
}

// MCPOAuthClientDeleted records a client removed with its grants.
func MCPOAuthClientDeleted(userID, clientID string) Event {
	return ev(MCPOAuthClientDeletedName, Success, userID, "", "oauth_client_id", clientID)
}

// MCPOAuthGranted records a person authorizing a client: who, which client and
// the scope granted, never a code or token.
func MCPOAuthGranted(userID, clientID, scope string) Event {
	return ev(MCPOAuthGrantedName, Success, userID, "", "oauth_client_id", clientID, "token_scope", scope)
}

// MCPOAuthRevoked records a grant ended through the revocation endpoint.
func MCPOAuthRevoked(userID, clientID string) Event {
	return ev(MCPOAuthRevokedName, Success, userID, "", "oauth_client_id", clientID)
}

// MCPOAuthRefreshReused records a grant revoked because a refresh token it had
// already rotated was presented again: the person whose grant it was and the
// client, never the token.
func MCPOAuthRefreshReused(userID, clientID string) Event {
	return ev(MCPOAuthRefreshReusedName, Failure, userID, "", "oauth_client_id", clientID)
}

// Ways a person disconnects an AI app (connected-apps-list).
const (
	// DisconnectedInSettings: Disconnect in the list of connected apps.
	DisconnectedInSettings = "connected_apps"
	// DisconnectedByToken: the app's access token was deleted under API tokens.
	DisconnectedByToken = "api_token"
)

// MCPOAuthDisconnected records a person ending their own grant of a client:
// the client's id and how (DisconnectedInSettings or DisconnectedByToken),
// never a token or the name the client chose for itself.
func MCPOAuthDisconnected(userID, clientID, method string) Event {
	return ev(MCPOAuthDisconnectedName, Success, userID, "", "oauth_client_id", clientID, "method", method)
}

// ---- notification channels ----

// NotificationChannelCreated records a new delivery channel: its id and kind.
func NotificationChannelCreated(userID, channelID, kind string) Event {
	return ev(NotificationChannelCreatedName, Success, userID, "", "notification_channel_id", channelID, "channel_kind", kind)
}

// NotificationChannelUpdated records a change of a channel: setting names what
// changed (name, url, topic, events, include_titles, enabled, token, user_key,
// secret; comma-separated when several did), never a value.
func NotificationChannelUpdated(userID, channelID, kind, setting string) Event {
	return ev(NotificationChannelUpdatedName, Success, userID, "", "notification_channel_id", channelID, "channel_kind", kind, "setting", setting)
}

// NotificationChannelDeleted records a deleted channel (its secrets removed).
func NotificationChannelDeleted(userID, channelID, kind string) Event {
	return ev(NotificationChannelDeletedName, Success, userID, "", "notification_channel_id", channelID, "channel_kind", kind)
}

// ---- invitations ----

// InvitationCreated records an invitation; boundEmail is empty for an open link.
func InvitationCreated(ownerID, invitationID, boundEmail string) Event {
	return ev(InvitationCreatedName, Success, ownerID, "", "invitation_id", invitationID, "invited_email", boundEmail)
}

// InvitationAccepted records the account created from an invitation.
func InvitationAccepted(userID, email, invitationID string) Event {
	return ev(InvitationAcceptedName, Success, userID, "", "email", email, "invitation_id", invitationID)
}

// ---- project invite links ----

// ProjectInviteCreated records a project invite link; boundEmail is empty for an open link.
func ProjectInviteCreated(actorID, inviteID, projectID, role, boundEmail string) Event {
	return ev(ProjectInviteCreatedName, Success, actorID, "", "project_invite_id", inviteID, "shared_project_id", projectID,
		"project_role", role, "invited_email", boundEmail)
}

// ProjectInviteRevoked records a revoked project invite link.
func ProjectInviteRevoked(actorID, inviteID, projectID string) Event {
	return ev(ProjectInviteRevokedName, Success, actorID, "", "project_invite_id", inviteID, "shared_project_id", projectID)
}

// ProjectInviteAccepted records the account that joined a project through a
// link; creatorID is the link's creator, recorded as the target.
func ProjectInviteAccepted(userID, creatorID, inviteID, projectID, role string) Event {
	return ev(ProjectInviteAcceptedName, Success, userID, creatorID, "project_invite_id", inviteID, "shared_project_id", projectID,
		"project_role", role)
}

// InvitationRevoked records a revoked invitation.
func InvitationRevoked(ownerID, invitationID string) Event {
	return ev(InvitationRevokedName, Success, ownerID, "", "invitation_id", invitationID)
}

// ProjectAgentAccess records a project's "Keep away from AI assistants" switch
// changing (agent-planning-fields): from and to are allowed or kept_away.
func ProjectAgentAccess(actorID, projectID, from, to string) Event {
	return ev(ProjectAgentAccessName, Success, actorID, "", "access_project_id", projectID, "from", from, "to", to)
}

// AgentWorkspaceAccess records an agent account's "Access all projects in this
// workspace" switch changing (agent-project-access): from and to are on or off.
func AgentWorkspaceAccess(ownerID, agentID, workspaceID, from, to string) Event {
	return ev(AgentWorkspaceAccessName, Success, ownerID, agentID, "workspace", workspaceID, "from", from, "to", to)
}

// AgentLeftOut records a project leaving an agent out of workspace access, or
// letting it back in (agent-project-access): to is left_out or allowed.
func AgentLeftOut(actorID, agentID, projectID, to string) Event {
	return ev(AgentLeftOutName, Success, actorID, agentID, "access_project_id", projectID, "to", to)
}

// ---- roles and settings ----

// RoleChanged records actor changing target's role.
func RoleChanged(actorID, targetID, from, to string) Event {
	return ev(RoleChangedName, Success, actorID, targetID, "from", from, "to", to)
}

// ProjectRoleChanged is RoleChanged for a membership of one project: from and
// to are project role labels ("project.editor", "none"), and the project is
// named, since one change can reach a project and its sub-projects.
func ProjectRoleChanged(actorID, targetID, projectID, from, to string) Event {
	return ev(RoleChangedName, Success, actorID, targetID, "shared_project_id", projectID, "from", from, "to", to)
}

// SettingsChanged records a server setting change. Values must be setting values
// (numbers, booleans, provider names), never secrets: callers changing a secret
// setting pass "(changed)" instead of the value.
func SettingsChanged(actorID, setting, from, to string) Event {
	return ev(SettingsChangedName, Success, actorID, "", "setting", setting, "from", from, "to", to)
}

// ---- single sign-on (oidc-login) ----

// IdentityLinked records an external identity linked to an account.
func IdentityLinked(userID, provider string) Event {
	return ev(IdentityLinkedName, Success, userID, "", "provider", provider)
}

// IdentityUnlinked records an external identity removed from an account.
func IdentityUnlinked(userID, provider string) Event {
	return ev(IdentityUnlinkedName, Success, userID, "", "provider", provider)
}

// ---- exports and backups ----

// ExportRequested records a user data export (format, e.g. json).
func ExportRequested(userID, format string) Event {
	return ev(ExportRequestedName, Success, userID, "", "format", format)
}

// AuditExported records an export of the audit log itself.
func AuditExported(userID string, count int) Event {
	return ev(AuditExportedName, Success, userID, "", "format", "ndjson", "count", strconv.Itoa(count))
}

// BackupCreated records a backup of the data directory.
func BackupCreated(actorID, backupID string) Event {
	return ev(BackupCreatedName, Success, actorID, "", "backup_id", backupID)
}

// BackupRestored records a restore from a backup.
func BackupRestored(actorID, backupID string) Event {
	return ev(BackupRestoredName, Success, actorID, "", "backup_id", backupID)
}

// BackupRestoreRequested records the owner confirming a restore in the web app
// (backup-restore-web). source is archive, upload or safety-copy (an undo).
func BackupRestoreRequested(actorID, archive, source string) Event {
	return ev(BackupRestoreRequestedName, Success, actorID, "", "backup_id", archive, "source", source)
}

// BackupRestoreFailed records a confirmed restore that could not be applied;
// the server kept running on the previous database.
func BackupRestoreFailed(actorID, archive, reason string) Event {
	return ev(BackupRestoreFailedName, Failure, actorID, "", "backup_id", archive, "reason", reason)
}

// BackupSafetyCopyDeleted records the owner deleting a pre-restore safety copy.
func BackupSafetyCopyDeleted(actorID, name string) Event {
	return ev(BackupSafetyCopyDeletedName, Success, actorID, "", "backup_id", name)
}

// ---- user administration (user-management) ----

// UserDeactivated records actor deactivating target.
func UserDeactivated(actorID, targetID string) Event {
	return ev(UserDeactivatedName, Success, actorID, targetID)
}

// UserReactivated records actor reactivating target.
func UserReactivated(actorID, targetID string) Event {
	return ev(UserReactivatedName, Success, actorID, targetID)
}

// UserDeleted records actor deleting target, with a snapshot of the deleted
// account's email so the event stays readable after the account is gone.
func UserDeleted(actorID, targetID, email string) Event {
	return ev(UserDeletedName, Success, actorID, targetID, "email", email)
}

// PasswordResetIssued records a reset link for target; actor is empty when it
// was issued from the server shell. The link secret is never passed in.
func PasswordResetIssued(actorID, targetID, resetID string) Event {
	return ev(PasswordResetIssuedName, Success, actorID, targetID, "reset_id", resetID)
}

// ---- outgoing email (outgoing-email) ----

// EmailSent records a message handed to the SMTP server. The link and the body
// are never passed in; email is the recipient address, targetID the recipient's
// account when known.
func EmailSent(actorID, targetID, kind, email string) Event {
	return ev(EmailSentName, Success, actorID, targetID, "email_kind", kind, "email", email)
}

// EmailFailed records a message that was not sent; reason is the stage
// (connect, tls, auth, send) or rate_limited or encrypted_account.
func EmailFailed(actorID, targetID, kind, email, reason string) Event {
	return ev(EmailFailedName, Failure, actorID, targetID, "email_kind", kind, "email", email, "reason", reason)
}

// PasswordResetCompleted records target setting a new password through a reset
// link. The new password is never passed in.
func PasswordResetCompleted(targetID, resetID string) Event {
	return ev(PasswordResetCompletedName, Success, targetID, "", "reset_id", resetID)
}

// PasswordChanged records a user changing their own password.
func PasswordChanged(userID string) Event {
	return ev(PasswordChangedName, Success, userID, "")
}

// SignedOutEverywhere records "Sign out everywhere" with how many sessions,
// remembered browsers, API tokens and app passwords it ended.
func SignedOutEverywhere(userID string, sessions, devices, tokens, appPasswords, oauthGrants int64) Event {
	n := func(v int64) string { return strconv.FormatInt(v, 10) }
	return ev(SignedOutEverywhereName, Success, userID, "", "session_count", n(sessions), "device_count", n(devices),
		"token_count", n(tokens), "app_password_count", n(appPasswords), "oauth_grant_count", n(oauthGrants))
}

// OwnerTransferred records the owner handing ownership to another account; the
// previous owner becomes an admin.
func OwnerTransferred(fromID, toID string) Event {
	return ev(OwnerTransferredName, Success, fromID, toID, "from", "owner", "to", "admin")
}

// ---- public links (public-links) ----

// PublicLinkCreated records a public link to a project; never the secret or the name.
func PublicLinkCreated(actorID, linkID, projectID, rights string) Event {
	return ev(PublicLinkCreatedName, Success, actorID, "", "public_link_id", linkID, "shared_project_id", projectID, "link_rights", rights)
}

// PublicLinkRevoked records a public link being revoked.
func PublicLinkRevoked(actorID, linkID, projectID string) Event {
	return ev(PublicLinkRevokedName, Success, actorID, "", "public_link_id", linkID, "shared_project_id", projectID)
}

// ---- task pages (task-pages) ----

// TaskPagePublished records one task published as a page; never the secret, the
// label, the task's content or a share key.
func TaskPagePublished(actorID, pageID, rights string) Event {
	return ev(TaskPagePublishedName, Success, actorID, "", "task_page_id", pageID, "link_rights", rights)
}

// TaskPageRevoked records a task page being revoked (or replaced by a new one).
func TaskPageRevoked(actorID, pageID string) Event {
	return ev(TaskPageRevokedName, Success, actorID, "", "task_page_id", pageID)
}

// ---- request form links (desk-forms) ----

// FormLinkCreated records a request form's link being created; never the
// secret, the form's name or its fields.
func FormLinkCreated(actorID, linkID, formID, projectID string) Event {
	return ev(FormLinkCreatedName, Success, actorID, "", "form_link_id", linkID, "link_form_id", formID, "shared_project_id", projectID)
}

// FormLinkRevoked records a request form's link being revoked, by hand or by
// the link that replaces it.
func FormLinkRevoked(actorID, linkID, formID, projectID string) Event {
	return ev(FormLinkRevokedName, Success, actorID, "", "form_link_id", linkID, "link_form_id", formID, "shared_project_id", projectID)
}

// ---- profile (settings-refresh D10) ----

// NameChanged records a user changing their display name (never the name).
func NameChanged(userID string) Event {
	return ev(NameChangedName, Success, userID, "")
}

// EmailChangeRequested records a request to change the account's email that
// waits for the link sent to the new address (never either address).
func EmailChangeRequested(userID string) Event {
	return ev(EmailChangeRequestedName, Success, userID, "")
}

// EmailChanged records the account's email changing, by the link or at once on
// a server without outgoing email (never either address).
func EmailChanged(userID string) Event {
	return ev(EmailChangedName, Success, userID, "")
}

// AvatarChanged records a profile picture being set or removed (never the picture).
func AvatarChanged(userID string) Event {
	return ev(AvatarChangedName, Success, userID, "")
}

// ---- workspaces (OpenSpec change workspaces, design D9) ----

// WorkspaceCreated records a new workspace.
func WorkspaceCreated(actorID, workspaceID string) Event {
	return ev(WorkspaceCreatedName, Success, actorID, "", "workspace", workspaceID)
}

// WorkspaceRenamed records a change of a workspace's name, icon or colour (never the values).
func WorkspaceRenamed(actorID, workspaceID string) Event {
	return ev(WorkspaceRenamedName, Success, actorID, "", "workspace", workspaceID)
}

// WorkspaceFeaturesChanged records feature switches of a workspace changed
// (workspace-feature-switches D2): setting "features" and, as "to", the switched
// ids with on or off ("focus=on,habits=off"), ids only.
func WorkspaceFeaturesChanged(actorID, workspaceID, to string) Event {
	return ev(WorkspaceFeaturesChangedName, Success, actorID, "", "workspace", workspaceID, "setting", "features", "to", to)
}

// WorkspaceDeleted records a deleted workspace.
func WorkspaceDeleted(actorID, workspaceID string) Event {
	return ev(WorkspaceDeletedName, Success, actorID, "", "workspace", workspaceID)
}

// WorkspaceTransferred records a new owner of a workspace (targetID); the
// actor is the previous owner, or the server owner's account for a handover
// at account deletion.
func WorkspaceTransferred(actorID, targetID, workspaceID string) Event {
	return ev(WorkspaceTransferredName, Success, actorID, targetID, "workspace", workspaceID)
}

// WorkspaceMemberAdded records an account added to a workspace with role.
func WorkspaceMemberAdded(actorID, targetID, workspaceID, role string) Event {
	return ev(WorkspaceMemberAddedName, Success, actorID, targetID, "workspace", workspaceID, "workspace_role", role)
}

// WorkspaceMemberRoleChanged records a member's new role.
func WorkspaceMemberRoleChanged(actorID, targetID, workspaceID, from, to string) Event {
	return ev(WorkspaceMemberRoleChangedName, Success, actorID, targetID, "workspace", workspaceID, "from", from, "to", to)
}

// WorkspaceMemberRemoved records a member removed from a workspace, or leaving it (actor = target).
func WorkspaceMemberRemoved(actorID, targetID, workspaceID string) Event {
	return ev(WorkspaceMemberRemovedName, Success, actorID, targetID, "workspace", workspaceID)
}

// WorkspaceGroupCreated records a new group.
func WorkspaceGroupCreated(actorID, workspaceID, groupID string) Event {
	return ev(WorkspaceGroupCreatedName, Success, actorID, "", "workspace", workspaceID, "group", groupID)
}

// WorkspaceGroupDeleted records a deleted group.
func WorkspaceGroupDeleted(actorID, workspaceID, groupID string) Event {
	return ev(WorkspaceGroupDeletedName, Success, actorID, "", "workspace", workspaceID, "group", groupID)
}

// WorkspaceGroupMemberAdded records an account added to a group.
func WorkspaceGroupMemberAdded(actorID, targetID, workspaceID, groupID string) Event {
	return ev(WorkspaceGroupMemberAddedName, Success, actorID, targetID, "workspace", workspaceID, "group", groupID)
}

// WorkspaceGroupMemberRemoved records an account removed from a group.
func WorkspaceGroupMemberRemoved(actorID, targetID, workspaceID, groupID string) Event {
	return ev(WorkspaceGroupMemberRemovedName, Success, actorID, targetID, "workspace", workspaceID, "group", groupID)
}

// ProjectMemberAdded records an account added to a project with role.
func ProjectMemberAdded(actorID, targetID, projectID, role string) Event {
	return ev(ProjectMemberAddedName, Success, actorID, targetID, "shared_project_id", projectID, "project_role", role)
}

// ProjectGrantAdded records a group granted a role on a project.
func ProjectGrantAdded(actorID, projectID, groupID, role string) Event {
	return ev(ProjectGrantAddedName, Success, actorID, "", "shared_project_id", projectID, "group", groupID, "project_role", role)
}

// ProjectGrantChanged records a group grant's new role.
func ProjectGrantChanged(actorID, projectID, groupID, from, to string) Event {
	return ev(ProjectGrantChangedName, Success, actorID, "", "shared_project_id", projectID, "group", groupID, "from", from, "to", to)
}

// ProjectGrantRemoved records a group grant taken off a project.
func ProjectGrantRemoved(actorID, projectID, groupID string) Event {
	return ev(ProjectGrantRemovedName, Success, actorID, "", "shared_project_id", projectID, "group", groupID)
}

// WorkspaceInviteCreated records a new workspace invite link (never its secret).
func WorkspaceInviteCreated(actorID, inviteID, workspaceID, role, boundEmail string) Event {
	return ev(WorkspaceInviteCreatedName, Success, actorID, "", "workspace_invite_id", inviteID, "workspace", workspaceID,
		"workspace_role", role, "invited_email", boundEmail)
}

// WorkspaceInviteAccepted records the account that joined through a link;
// creatorID is the link's creator, recorded as the target.
func WorkspaceInviteAccepted(userID, creatorID, inviteID, workspaceID, role string) Event {
	return ev(WorkspaceInviteAcceptedName, Success, userID, creatorID, "workspace_invite_id", inviteID, "workspace", workspaceID, "workspace_role", role)
}

// WorkspaceInviteRevoked records a revoked workspace invite link.
func WorkspaceInviteRevoked(actorID, inviteID, workspaceID string) Event {
	return ev(WorkspaceInviteRevokedName, Success, actorID, "", "workspace_invite_id", inviteID, "workspace", workspaceID)
}

// memberInvitationDetails are the details of a membership invitation event:
// its id, the project or workspace id and the role, under the same keys as
// the membership events.
func memberInvitationDetails(id, kind, targetID, role string) []string {
	if kind == "workspace" {
		return []string{"member_invitation_id", id, "workspace", targetID, "workspace_role", role}
	}
	return []string{"member_invitation_id", id, "shared_project_id", targetID, "project_role", role}
}

// MemberInvitationCreated records an add by email that became an invitation;
// inviteeID is empty for an address without an account.
func MemberInvitationCreated(actorID, inviteeID, id, kind, targetID, role string) Event {
	return ev(MemberInvitationCreatedName, Success, actorID, inviteeID, memberInvitationDetails(id, kind, targetID, role)...)
}

// MemberInvitationAccepted records the invitee joining; the inviter is the target.
func MemberInvitationAccepted(inviteeID, inviterID, id, kind, targetID, role string) Event {
	return ev(MemberInvitationAcceptedName, Success, inviteeID, inviterID, memberInvitationDetails(id, kind, targetID, role)...)
}

// MemberInvitationDeclined records the invitee saying no; the inviter is the target.
func MemberInvitationDeclined(inviteeID, inviterID, id, kind, targetID, role string) Event {
	return ev(MemberInvitationDeclinedName, Success, inviteeID, inviterID, memberInvitationDetails(id, kind, targetID, role)...)
}

// MemberInvitationCancelled records an owner or admin withdrawing an
// invitation; the invitee, if any, is the target.
func MemberInvitationCancelled(actorID, inviteeID, id, kind, targetID, role string) Event {
	return ev(MemberInvitationCancelledName, Success, actorID, inviteeID, memberInvitationDetails(id, kind, targetID, role)...)
}

// AgentCreated records a human owner creating an agent account.
func AgentCreated(ownerID, agentID string) Event {
	return ev(AgentCreatedName, Success, ownerID, agentID)
}

// AgentRenamed records a human owner renaming an agent account.
func AgentRenamed(ownerID, agentID string) Event {
	return ev(AgentRenamedName, Success, ownerID, agentID)
}

// AgentDisabled records a human owner disabling an agent account.
func AgentDisabled(ownerID, agentID string) Event {
	return ev(AgentDisabledName, Success, ownerID, agentID)
}

// AgentReactivated records a human owner reactivating an agent account.
func AgentReactivated(ownerID, agentID string) Event {
	return ev(AgentReactivatedName, Success, ownerID, agentID)
}

// AgentDeleted records a human owner deleting an agent account.
func AgentDeleted(ownerID, agentID string) Event {
	return ev(AgentDeletedName, Success, ownerID, agentID)
}
