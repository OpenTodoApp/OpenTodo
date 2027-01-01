import type { PersonInput } from './personActions'
import type { HabitMessage, HabitPartnerMode, HabitPartners } from './habitPartners'
import { errorMessage } from './i18n/errors'
import { t } from './i18n/catalog'
import { fetchWithTimeout, FileReadError, NetworkError, RequestTimeoutError, timeouts } from './http'
import type { Branding } from './branding'
import type { AssistantSkill } from './assistantSkills'
import type { AgentAccess, ApiToken, McpConsentInfo, McpOAuthClient, McpOAuthClients, McpOAuthTarget, McpStatus, TokenScope } from './assistants'
import type { AssistantStatus } from './assistantStatus'
import type { AssistantOwnerSettings, AssistantMemberSettings, AssistantSettingsInput, AssistantTestDraft, AssistantTestResult, MyAssistantTestDraft, AssistantUsage, MyAssistantInput } from './assistantTypes'
import type { KeyRecord } from './crypto'
import type { RelayDevice, RoutineRunRequest } from './relayTypes'
import type { DraftAnswer } from './rules/describe'
import type { DeviceCommit, DeviceStepRecord } from './rules/deviceTypes'
import type { AssertionJSON, CreationOptionsJSON, RegistrationJSON, RequestOptionsJSON } from './passkeyTypes'
import type {
  Profile,
  SpeechService,
  SpeechSettings,
  SpeechSettingsInput,
  ConfigWarning,
  AppleRelaySetting, AppPassword, CaldavSetting, EmailDigest, EmailDigestInput, EmailInbox,
  AccountRole, ActivityPage, AttachmentLimits, AttachmentSettings, StorageStatus, CalendarEvent, CalendarFeed, CalendarSubscription, RoutineHook, AdminUser, AppNotification, AuditEvent, AuditFilters, AuditSettings, AuthStatus, LinkedIdentity, OidcSettings, OidcSettingsInput, OidcStatus, OidcTestResult, BackupSecretFlags, BackupSecretUpdate, BackupSettings, BackupStatus, RestoreArchive, RestoreSource, RestoreState, StagedRestore, ImportItem, ImportJob, ImportOptions, ImportPreview, Invitation, InvitationPreview, LoginResult, HistoryPage, PendingSignup, SmtpSettings, SmtpSettingsInput, SmtpTestResult, Membership, MfaPolicy, ProjectInvite, ProjectInvitePreview, MfaStatus, Op, Passkey, ProjectRole, PurgeCounts, PushNotify, PushSubscriptionStatus, PushTestResponse, ResetPreview, SyncResponse, TrustedDevice, User, PublicLink, PublicList,
  MemberInvitation, PendingAnswer, SubprojectsResult,
  Webhook, WebhookDelivery, WebhookEvent, WebhookInput, IssueActionResult, IssueConnection, IssueConnectionInput,
  CalendarConnection, CalendarConnectionPatch, CalendarEventPatch, CalendarSyncRun, SyncScope, GoogleClientSetting, MicrosoftClientSetting,
  OwnTaskPage, PublishTaskPageInput, TaskPageCreated, TaskPageStatus,
  AutomationsSetting, RuleRun, RulesStatus, RoutineCatalogueEntry, RoutineInboxRun, RoutineRun, RoutineTestResult, RoutineStep, RuleCondition, RuleTrigger,
  RoutineAIUsage, RoutineProposal, RoutineProposalApplied, AgentWorkspaceAccess,
} from './types'
import { createSignal } from './store'

export { FileReadError } from './http'

/** The address book to read: a connected account's, or one with an app password (people-address-book). */
export type AddressBook = { connection_id: string } | { server_url: string; username: string; password: string }

export class ApiError extends Error {
  /** The server's own message (English, a machine contract). */
  readonly serverMessage: string
  /** `message` is translated by code when the client knows it (app-localization D6). */
  /** The input field a 400 invalid_input names, when the server says (issue-connections). */
  readonly field?: string
  /** A stale_ciphertext refusal's current timestamp of the field (e2ee-rollback D3): seal again after it. */
  readonly currentTs?: number
  constructor(public status: number, public code: string, message: string, field?: string, currentTs?: number) {
    super(errorMessage(code, message))
    this.serverMessage = message
    this.field = field
    this.currentTs = currentTs
  }
}

// ---- global second-factor handling (OpenSpec `mfa-totp`) ----
//
// A sensitive route answers 403 `reauth_required` when the session has not
// proved its identity in the last ten minutes. The UI registers a handler that
// asks for the password or a code (ReauthDialog); after it succeeds the
// original request is repeated once. A 403 `mfa_enrolment_required` means the
// owner's policy requires a second factor this account lacks: listeners (the
// app shell) route to the enrolment wizard.

/** Resolves true once the user re-authenticated, false when they cancelled. */
export type ReauthHandler = () => Promise<boolean>

/** One address the map proxy found (task-locations "Setting a location"). */
export interface MapResult {
  name: string
  address: string
  lat: number
  lon: number
}

/** The owner's map switch and providers; `locked` names fields set by an OPENTODO_MAPS* variable. */
/** The search service to credit beside its results, after OpenStreetMap (Geoapify's free plan asks for it). */
export interface MapAttribution {
  name: string
  url: string
}

export interface MapsSetting {
  enabled: boolean
  tiles_url: string
  geocoder_url: string
  /** The address search in use: Geoapify only while its key is stored (address-search-key). */
  geocoder: 'photon' | 'geoapify'
  /** Whether a Geoapify key is stored; the key itself never reaches the browser. */
  geocoder_key_set: boolean
  locked: string[]
  defaults: { tiles_url: string; geocoder_url: string }
}
let reauthHandler: ReauthHandler | null = null
let reauthInFlight: Promise<boolean> | null = null
const enrolment = createSignal()

/** Registers the re-authentication prompt; returns an unregister function. */
export function setReauthHandler(h: ReauthHandler): () => void {
  reauthHandler = h
  return () => {
    if (reauthHandler === h) reauthHandler = null
  }
}

/** Subscribes to "this session must enrol a second factor"; returns an unsubscribe function. */
export const onEnrolmentRequired = enrolment.subscribe

/**
 * Opens the registered re-authentication prompt without a refused request, for
 * flows that leave the app (linking a provider account starts with a
 * navigation, so the prompt has to come first). Resolves false when nobody is
 * listening or the user cancelled.
 */
export function promptReauth(): Promise<boolean> {
  return reauthenticate()
}

/** An event of a connected calendar by its connection (calendar-event-edits D4). */
const eventPath = (connectionId: string, eventId: string) => `/api/v1/calendar-sync/connections/${encodeURIComponent(connectionId)}/events/${encodeURIComponent(eventId)}`

function reauthenticate(): Promise<boolean> {
  if (!reauthHandler) return Promise.resolve(false)
  // Concurrent requests share one prompt.
  reauthInFlight ??= reauthHandler().finally(() => {
    reauthInFlight = null
  })
  return reauthInFlight
}

/** Per-call options: the caller's abort signal (sign-out stops a sync exchange). */
interface RequestOptions { signal?: AbortSignal; timeoutMs?: number }

/** Sync protocol additions this client supports (POST /api/v1/sync `features`). */
// `invalid_ops` (sync-invalid-op-alone D1): an op the server cannot accept is refused alone.
export const SYNC_FEATURES = ['clock_skew', 'backfill_ack', 'invalid_ops']
/**
 * Sent while the device copies the account for the first time (cursor 0 until
 * the last page): the server leaves out note history the copy never needs
 * (OpenSpec change notes-compaction-at-scale D3).
 */
export const FIRST_COPY_FEATURE = 'latest_docs'

export async function request<T>(method: string, path: string, body?: unknown, retried = false, opts: RequestOptions = {}): Promise<T> {
  try {
    return await send<T>(method, path, body, opts)
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) {
      if (err.code === 'reauth_required' && !retried && (await reauthenticate())) {
        return request<T>(method, path, body, true, opts)
      }
      if (err.code === 'mfa_enrolment_required') enrolment.notify()
    }
    throw err
  }
}

async function send<T>(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<T> {
  const res = await fetchWithTimeout(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
    signal: opts.signal,
    ...(opts.timeoutMs ? { timeoutMs: opts.timeoutMs } : {}),
  })
  return parse<T>(res)
}

/** Multipart upload for the import routes: the file plus the options as one JSON part. */
async function upload<T>(path: string, file: Blob, filename: string, options: ImportOptions): Promise<T> {
  // Read the bytes before the request. A file the system picker handed over (a content://
  // URI on Android) can fail to stream while fetch sends it; the browser then rejects fetch
  // with a TypeError that looks like a dropped connection, so the screen says "offline"
  // when the real trouble is reading the file (#1606). Reading it here reports that as a
  // file problem and sends a body already in memory.
  let bytes: ArrayBuffer
  try {
    bytes = await file.arrayBuffer()
  } catch (err) {
    throw new FileReadError(err)
  }
  const form = new FormData()
  form.append('options', JSON.stringify(options))
  form.append('file', new Blob([bytes], { type: file.type }), filename)
  const res = await fetchWithTimeout(path, { method: 'POST', body: form, credentials: 'same-origin', timeoutMs: timeouts.transfer })
  return parse<T>(res)
}

/** A raw body upload (the profile picture, a recorded phrase; their routes need no recent confirmation). */
async function sendRaw<T>(method: 'PUT' | 'POST', path: string, body: Blob, timeoutMs?: number): Promise<T> {
  const res = await fetchWithTimeout(path, { method, headers: { 'Content-Type': body.type || 'application/octet-stream' }, body, credentials: 'same-origin', ...(timeoutMs ? { timeoutMs } : {}) })
  return parse<T>(res)
}

/**
 * Streams a backup archive to the server as the raw body. XMLHttpRequest, not
 * fetch, because only it reports upload progress everywhere. A 413 comes from a
 * reverse proxy in front of OpenTodo (our own limit is a 507).
 */
function uploadArchive(file: Blob, onProgress?: (fraction: number) => void): Promise<StagedRestore> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/v1/backups/restore/uploads')
    xhr.withCredentials = true
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total) }
    xhr.timeout = timeouts.transfer
    xhr.ontimeout = () => reject(new RequestTimeoutError())
    xhr.onerror = () => reject(new NetworkError())
    xhr.onload = () => {
      let data: { error?: { code: string; message: string } } & Partial<StagedRestore> = {}
      try { data = JSON.parse(xhr.responseText || '{}') } catch { /* a proxy's HTML page */ }
      if (xhr.status === 201) return resolve(data as StagedRestore)
      if (xhr.status === 413) return reject(new ApiError(413, 'proxy_too_large', t('Your reverse proxy refused the upload. Raise its body size limit, or restore from the backup destination instead.')))
      reject(new ApiError(xhr.status, data.error?.code ?? 'error', data.error?.message ?? xhr.statusText))
    }
    xhr.send(file)
  })
}

/** The answer to an attachment upload: the status and the error code, if any. */
export interface UploadResult { status: number; code?: string; message?: string }

/**
 * Sends a file's stored bytes for an attachment row (attachments D3), with
 * XMLHttpRequest for upload progress. Resolves with the status whatever it is;
 * rejects only when the network failed.
 */
function uploadAttachmentContent(id: string, blob: Blob, onProgress?: (fraction: number) => void): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', `/api/v1/attachments/${encodeURIComponent(id)}/content`)
    xhr.withCredentials = true
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total) }
    xhr.timeout = timeouts.transfer
    xhr.ontimeout = () => reject(new RequestTimeoutError())
    xhr.onerror = () => reject(new NetworkError())
    xhr.onload = () => {
      let data: { error?: { code: string; message: string } } = {}
      try { data = JSON.parse(xhr.responseText || '{}') } catch { /* a proxy's HTML page */ }
      resolve({ status: xhr.status, code: data.error?.code, message: data.error?.message })
    }
    xhr.send(blob)
  })
}

/**
 * The whole server as one backup archive (OpenSpec `multi-tenant-host`: a hosted
 * owner takes their data away; `backups`: a self-hosted owner downloads a
 * backup). A stale session is confirmed first, as for any sensitive request.
 */
async function downloadServerArchive(retried = false): Promise<{ blob: Blob; filename: string }> {
  const res = await fetchWithTimeout('/api/v1/export/archive', { credentials: 'same-origin', timeoutMs: timeouts.transfer })
  if (!res.ok) {
    try {
      await parse(res)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'reauth_required' && !retried && (await reauthenticate())) return downloadServerArchive(true)
      throw err
    }
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'opentodo-archive.tar.gz'
  const blob = await res.blob()
  // An archive is never empty: an answer without a body is no backup, so nothing is saved.
  if (blob.size === 0) throw new NetworkError()
  return { blob, filename: name }
}

/**
 * The export document the Download export button saves, read by the readable
 * copy (OpenSpec change readable-export): a GET without a body, the same route.
 */
async function exportDocument(retried = false): Promise<Record<string, unknown>> {
  const res = await fetchWithTimeout('/api/v1/export', { credentials: 'same-origin', timeoutMs: timeouts.transfer })
  try {
    return await parse<Record<string, unknown>>(res)
  } catch (err) {
    if (err instanceof ApiError && err.code === 'reauth_required' && !retried && (await reauthenticate())) return exportDocument(true)
    throw err
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T
  const data = await res.json().catch((err: unknown) => {
    // The deadline passed while the body was still arriving: no answer, not an empty one.
    if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) throw new RequestTimeoutError()
    // Only a body that arrived but is not JSON (an empty one, a proxy's page) reads as {}.
    // A body that stopped arriving (WebKit's "Load failed" TypeError when the connection
    // or the page goes away mid-read) is no answer: as {} it gave callers a success
    // without the fields they rely on, such as `links` of listPublicLinks.
    if (!(err instanceof SyntaxError)) throw new NetworkError(err)
    return {}
  })
  if (!res.ok) {
    const err = (data as { error?: { code: string; message: string; field?: string; currentTs?: number } }).error
    throw new ApiError(res.status, err?.code ?? 'error', err?.message ?? res.statusText, err?.field, typeof err?.currentTs === 'number' ? err.currentTs : undefined)
  }
  return data as T
}

/**
 * One owner switch at /api/v1/settings/<name>: `get` reads it and `put` sets
 * `{ [field]: on }`. The client side of the server's `switchRoutes`
 * (internal/httpapi/switch.go); every switch route goes through it.
 */
export function ownerSwitch<Get = { enabled: boolean }, Put = Get>(name: string, field = 'enabled') {
  const path = `/api/v1/settings/${name}`
  return {
    get: () => request<Get>('GET', path),
    put: (on: boolean) => request<Put>('PUT', path, { [field]: on }),
  }
}

export const api = {
  authStatus: () => request<AuthStatus>('GET', '/api/v1/auth/status'),
  /** Hosted servers only: the owner's download of the whole server (multi-tenant-host). */
  downloadServerArchive: () => downloadServerArchive(),
  exportDocument: () => exportDocument(),
  /** Demo instance (OpenSpec `demo-sandboxes`): create a private sandbox and sign into it. */
  demoSandbox: (token: string) => request<{ user: User }>('POST', '/api/v1/demo/sandbox', { token }),
  /**
   * Register an account. `invitation` is the secret from an invite link; it admits one member while sign-up is closed.
   * `projectInvite` is a project invite link secret: the new account joins that project in the same step.
   * `setupToken` is the operator's OPENTODO_SETUP_TOKEN, required for the first account when configured.
   */
  register: (email: string, name: string, password: string, invitation?: string, projectInvite?: string, setupToken?: string) =>
    request<{ user: User; projectId?: string; verificationRequired?: never } | { verificationRequired: true; user?: never; projectId?: never }>('POST', '/api/v1/auth/register', {
      email, name, password, ...(invitation ? { invitation } : {}), ...(projectInvite ? { projectInvite } : {}),
      ...(setupToken ? { setupToken } : {}),
    }),
  /** Password step. An account with a second factor answers with a challenge instead of a session. */
  login: (email: string, password: string) => request<LoginResult>('POST', '/api/v1/auth/login', { email, password }),
  /** Second sign-in step: a code from the app, or a recovery code. `remember` trusts this browser for 30 days. */
  mfaLogin: (challenge: string, code: string, opts: { recovery?: boolean; remember?: boolean } = {}) =>
    request<{ user: User }>('POST', '/api/v1/auth/mfa', {
      challenge, ...(opts.recovery ? { recoveryCode: code } : { code }), remember: !!opts.remember,
    }),
  /** Proves identity again (password or code) so sensitive actions work for ten minutes. */
  reauth: (input: { password: string } | { code: string }) =>
    request<{ reauthAt: number; validForMs: number }>('POST', '/api/v1/auth/reauth', input, true),
  /** `config_warnings` is present for the owner's session only (trusted-proxies-lenient). */
  me: () => request<{ user: User; mfa: MfaStatus; config_warnings?: ConfigWarning[]; attachments?: AttachmentLimits; maps?: boolean; agent_excluded_projects?: string[]; speech?: SpeechService }>('GET', '/api/v1/me'),
  mfaStatus: () => request<{ mfa: MfaStatus }>('GET', '/api/v1/mfa'),
  enrollTotp: () => request<{ secret: string; uri: string; expiresAt: number }>('POST', '/api/v1/mfa/totp/enroll', {}),
  confirmTotp: (code: string) => request<{ recoveryCodes: string[]; mfa: MfaStatus }>('POST', '/api/v1/mfa/totp/confirm', { code }),
  disableTotp: () => request<void>('DELETE', '/api/v1/mfa/totp'),
  regenerateRecoveryCodes: () => request<{ recoveryCodes: string[] }>('POST', '/api/v1/mfa/recovery-codes/regenerate', {}),
  listTrustedDevices: () => request<{ devices: TrustedDevice[] }>('GET', '/api/v1/mfa/trusted-devices'),
  forgetTrustedDevices: () => request<void>('DELETE', '/api/v1/mfa/trusted-devices'),
  forgetTrustedDevice: (id: string) => request<void>('DELETE', `/api/v1/mfa/trusted-devices/${encodeURIComponent(id)}`),
  getMfaPolicy: () => request<{ required: MfaPolicy }>('GET', '/api/v1/settings/mfa'),
  setMfaPolicy: (required: MfaPolicy) => request<{ required: MfaPolicy }>('PUT', '/api/v1/settings/mfa', { required }),
  resetMemberMfa: (userId: string) => request<void>('POST', `/api/v1/members/${encodeURIComponent(userId)}/mfa/reset`, {}),
  /** Ends the session. `redirect` is the provider's end-session URL when the owner enabled provider sign-out. */
  logout: () => request<{ redirect?: string } | undefined>('POST', '/api/v1/auth/logout'),
  // Single sign-on (OpenSpec `oidc-login`): the sign-in itself is a browser navigation to oidcStartUrl.
  getOidcSettings: () => request<OidcSettings>('GET', '/api/v1/settings/oidc'),
  saveOidcSettings: (input: OidcSettingsInput) => request<OidcSettings>('PUT', '/api/v1/settings/oidc', input),
  /** Runs discovery against `issuer`, or the saved issuer when omitted. */
  testOidc: (issuer?: string) => request<OidcTestResult>('POST', '/api/v1/settings/oidc/test', issuer ? { issuer } : {}),
  listIdentities: () => request<{ identities: LinkedIdentity[]; provider: OidcStatus }>('GET', '/api/v1/me/identities'),
  unlinkIdentity: (id: string) => request<void>('DELETE', `/api/v1/me/identities/${encodeURIComponent(id)}`),
  /** `tzOffset` (minutes east of UTC) lets REST writes recompute relative reminders in this zone. */
  // `features` tells the server which protocol additions this client handles
  // (sync-convergence): `clock_skew` refusals and confirmed backfill pages.
  // `tz` names the zone (IANA, server-zone-name) so a date in another season gets that season's offset.
  sync: (device: string, cursor: number, ops: Op[], tzOffset?: number, backfillAck = 0, signal?: AbortSignal, firstCopy = false, tz?: string) =>
    request<SyncResponse>('POST', '/api/v1/sync', {
      device, cursor, ops, ...(tzOffset === undefined ? {} : { tzOffset, tz }),
      features: firstCopy ? [...SYNC_FEATURES, FIRST_COPY_FEATURE] : SYNC_FEATURES, ...(backfillAck > 0 ? { backfillAck } : {}),
    }, false, { signal }),
  // Project sharing: membership is server-side authorization data, changed only through these routes.
  // Keep a project away from AI assistants (agent-planning-fields D9).
  getProjectAgentAccess: (projectId: string) => request<{ kept_away: boolean; inherited_from: string | null }>('GET', `/api/v1/projects/${encodeURIComponent(projectId)}/agent-access`),
  setProjectAgentAccess: (projectId: string, keptAway: boolean) => request<{ kept_away: boolean; inherited_from: string | null }>('PUT', `/api/v1/projects/${encodeURIComponent(projectId)}/agent-access`, { kept_away: keptAway }),
  listMembers: (projectId: string) => request<Membership>('GET', `/api/v1/projects/${encodeURIComponent(projectId)}/members`),
  /**
   * 201 with the membership, or 202 `{pending: true}` when the person is asked first (member-add-consent).
   * `subprojects` also adds them to the sub-projects the caller may share, or records that on the invitation (share-sub-projects).
   */
  addMember: (projectId: string, email: string, role: ProjectRole, subprojects = false) =>
    request<Membership | PendingAnswer>('POST', `/api/v1/projects/${encodeURIComponent(projectId)}/members`, { email, role, ...(subprojects ? { subprojects } : {}) }),
  cancelProjectInvitation: (projectId: string, invitationId: string) =>
    request<void>('DELETE', `/api/v1/projects/${encodeURIComponent(projectId)}/member-invitations/${encodeURIComponent(invitationId)}`),
  // Membership invitations sent to this account (member-add-consent).
  // Habit partners (habit-partners): server state, every answer the caller's whole list.
  listHabitPartners: () => request<HabitPartners>('GET', '/api/v1/habit-partners'),
  inviteHabitPartner: (habitId: string, email: string, mode: HabitPartnerMode) =>
    request<{ pending: true }>('POST', `/api/v1/habits/${encodeURIComponent(habitId)}/partners`, { email, mode }),
  acceptHabitPartner: (id: string, habitId?: string) =>
    request<HabitPartners>('POST', `/api/v1/habit-partners/${encodeURIComponent(id)}/accept`, habitId ? { habit_id: habitId } : {}),
  endHabitPartner: (id: string) => request<HabitPartners>('DELETE', `/api/v1/habit-partners/${encodeURIComponent(id)}`),
  sendHabitCheer: (id: string, message: HabitMessage) => request<HabitPartners>('POST', `/api/v1/habit-partners/${encodeURIComponent(id)}/cheers`, message),
  thankHabitCheer: (id: string, cheerId: string) =>
    request<HabitPartners>('POST', `/api/v1/habit-partners/${encodeURIComponent(id)}/cheers/${encodeURIComponent(cheerId)}/thanks`),
  listMemberInvitations: () => request<{ invitations: MemberInvitation[] }>('GET', '/api/v1/me/member-invitations'),
  acceptMemberInvitation: (id: string) =>
    request<{ kind: MemberInvitation['kind']; targetId: string; role: MemberInvitation['role'] }>('POST', `/api/v1/me/member-invitations/${encodeURIComponent(id)}/accept`, {}),
  declineMemberInvitation: (id: string) => request<void>('POST', `/api/v1/me/member-invitations/${encodeURIComponent(id)}/decline`, {}),
  setMemberRole: (projectId: string, userId: string, role: ProjectRole) =>
    request<Membership>('PATCH', `/api/v1/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`, { role }),
  /** With `subprojects`, also removes the person's direct grant from the sub-projects and answers what it reached. */
  removeMember: (projectId: string, userId: string, subprojects = false) =>
    request<{ subprojects?: SubprojectsResult } | void>('DELETE', `/api/v1/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}${subprojects ? '?subprojects=true' : ''}`),
  transferProject: (projectId: string, userId: string) =>
    request<Membership>('POST', `/api/v1/projects/${encodeURIComponent(projectId)}/transfer`, { userId }),
  // Trash and history (OpenSpec change `trash-and-history`): history is read live, never cached.
  history: (entity: 'task' | 'project' | 'note', id: string, before?: number) =>
    request<HistoryPage>('GET', `/api/v1/${entity}s/${encodeURIComponent(id)}/history${before ? `?before=${before}` : ''}`),
  purge: (entity: 'task' | 'project' | 'note', id: string) =>
    request<{ purged: PurgeCounts }>('DELETE', `/api/v1/${entity}s/${encodeURIComponent(id)}/purge`),
  // A Trash of thousands of items takes longer than an ordinary request: a timeout would queue it again.
  emptyTrash: () => request<{ purged: PurgeCounts }>('POST', '/api/v1/trash/purge', undefined, false, { timeoutMs: timeouts.transfer }),
  // Activity (comments-and-activity): older events than the device keeps, newest first.
  activity: (entity: 'task' | 'project', id: string, before?: string) =>
    request<ActivityPage>('GET', `/api/v1/${entity}s/${encodeURIComponent(id)}/activity${before ? `?before=${encodeURIComponent(before)}` : ''}`),
  // Activity feed (activity-feed): events across the caller's shared projects, newest first.
  feed: (opts: { cursor?: string; project?: string; actor?: string; kind?: string } = {}) => {
    const q = new URLSearchParams()
    for (const k of ['cursor', 'project', 'actor', 'kind'] as const) if (opts[k]) q.set(k, opts[k] as string)
    const s = q.toString()
    return request<ActivityPage>('GET', `/api/v1/activity${s ? `?${s}` : ''}`)
  },
  // A workspace's activity (workspace-activity): every actor's events in its projects and Inbox the caller can read.
  workspaceActivity: (id: string, opts: { cursor?: string; project?: string; actor?: string; kind?: string; from?: number; to?: number } = {}) => {
    const q = new URLSearchParams()
    for (const k of ['cursor', 'project', 'actor', 'kind', 'from', 'to'] as const) if (opts[k] !== undefined && opts[k] !== '') q.set(k, String(opts[k]))
    const s = q.toString()
    return request<ActivityPage>('GET', `/api/v1/workspaces/${encodeURIComponent(id)}/activity${s ? `?${s}` : ''}`)
  },
  // Web push (OpenSpec change `reminders`). 404 when the operator turned push off.
  pushKey: (device?: string) =>
    request<{ publicKey: string; subscription?: PushSubscriptionStatus | null }>(
      'GET', `/api/v1/push/vapid-key${device ? `?device=${encodeURIComponent(device)}` : ''}`,
    ),
  pushSubscribe: (body: { deviceId: string; endpoint: string; keys: { p256dh: string; auth: string }; includeContent: boolean; notify?: PushNotify }) =>
    request<{ subscription: PushSubscriptionStatus }>('POST', '/api/v1/push/subscriptions', body),
  pushUnsubscribe: (id: string) => request<void>('DELETE', `/api/v1/push/subscriptions/${encodeURIComponent(id)}`),
  // The iPhone app's registration with the push relay (OpenSpec change ios-push-relay); without dueToken it renews.
  applePushRegister: (body: { deviceId: string; token: string; environment: string; dueToken?: string; includeContent: boolean }) =>
    request<{ registration: { id: string; notify?: PushNotify } }>('POST', '/api/v1/push/apple', body),
  // The kinds of notice the iPhone gets besides reminders, with the app closed (OpenSpec change iphone-notices).
  applePushNotify: (id: string, notify: PushNotify) =>
    request<{ registration: { id: string; notify: PushNotify } }>('PUT', `/api/v1/push/apple/${encodeURIComponent(id)}/notify`, notify),
  applePushSchedule: (id: string, body: { cursor: number; until: number }) => request<{ renew: boolean }>('PUT', `/api/v1/push/apple/${encodeURIComponent(id)}/schedule`, body),
  applePushRemove: (id: string) => request<void>('DELETE', `/api/v1/push/apple/${encodeURIComponent(id)}`),
  pushTest: (deviceId: string) => request<PushTestResponse>('POST', '/api/v1/push/test', { deviceId }),
  // In-app notifications (task-assignment): server-side account data, cached locally.
  listNotifications: () => request<{ notifications: AppNotification[]; unread: number }>('GET', '/api/v1/notifications'),
  readNotification: (id: string) => request<void>('POST', `/api/v1/notifications/${encodeURIComponent(id)}/read`),
  listTokens: () => request<{ tokens: ApiToken[] }>('GET', '/api/v1/tokens'),
  /** scope `read` tokens are refused on every write route (mcp-server). */
  createToken: (name: string, scope?: TokenScope, workspaces?: string[]) =>
    request<{ token: ApiToken; secret: string }>('POST', '/api/v1/tokens', { name, ...(scope ? { scope } : {}), ...(workspaces ? { workspaces } : {}) }),
  // AI assistants (mcp-server): status for everyone, the toggle for the owner.
  getMcpSettings: () => request<McpStatus>('GET', '/api/v1/settings/mcp'),
  setMcpSettings: (enabled: boolean) => request<McpStatus>('PUT', '/api/v1/settings/mcp', { enabled }),
  /** Owner only: "AI assistants may make changes" (mcp-write-tools). */
  setMcpWrites: (writesEnabled: boolean) => request<McpStatus>('PUT', '/api/v1/settings/mcp', { writes_enabled: writesEnabled }),
  // OAuth clients for the MCP endpoint (mcp-oauth): an app that cannot take a
  // pasted token signs in instead. The secret comes back once, on creation.
  getMcpOAuthClients: () => request<McpOAuthClients>('GET', '/api/v1/settings/mcp/clients'),
  /** `target`: a platform's addresses, or one exact custom address; without it, Google's preset. */
  createMcpOAuthClient: (name: string, scope: 'read' | 'agent', target?: McpOAuthTarget) =>
    request<{ client: McpOAuthClient; secret: string }>('POST', '/api/v1/settings/mcp/clients', { name, scope, ...target }),
  deleteMcpOAuthClient: (id: string) => request<void>('DELETE', `/api/v1/settings/mcp/clients/${encodeURIComponent(id)}`),
  /** The consent screen of an app connecting through OAuth: `query` is its authorize request. */
  getMcpConsent: (query: string) => request<McpConsentInfo>('GET', `/api/v1/me/mcp-consent?${query}`),
  answerMcpConsent: (query: string, allow: boolean, workspaces?: string[]) => request<{ redirect: string }>('POST', '/api/v1/me/mcp-consent', { query, allow, ...(workspaces ? { workspaces } : {}) }),
  /** The user's own "Allow AI assistants to make changes" switch. */
  getAgentAccess: () => request<AgentAccess>('GET', '/api/v1/me/agent-access'),
  setAgentAccess: (allowWrites: boolean) => request<AgentAccess>('PUT', '/api/v1/me/agent-access', { allow_writes: allowWrites }),
  /** The user's own "Let AI apps see my people" switch (people D8). */
  setAgentPeople: (allowPeople: boolean) => request<AgentAccess>('PUT', '/api/v1/me/agent-access', { allow_people: allowPeople }),
  /** The user's text for every AI app that connects (mcp-custom-instructions). */
  setAgentInstructions: (instructions: string) => request<AgentAccess>('PUT', '/api/v1/me/agent-access', { instructions }),
  listAgents: () => request<{ agents: import('./types').AgentAccount[] }>('GET', '/api/v1/agents'),
  createAgent: (name: string) => request<import('./types').AgentAccount>('POST', '/api/v1/agents', { name }),
  renameAgent: (id: string, name: string) => request<import('./types').AgentAccount>('PATCH', `/api/v1/agents/${encodeURIComponent(id)}`, { name }),
  disableAgent: (id: string) => request<import('./types').AgentAccount>('POST', `/api/v1/agents/${encodeURIComponent(id)}/disable`),
  reactivateAgent: (id: string) => request<import('./types').AgentAccount>('POST', `/api/v1/agents/${encodeURIComponent(id)}/reactivate`),
  deleteAgent: (id: string) => request<void>('DELETE', `/api/v1/agents/${encodeURIComponent(id)}`),
  /** The projects one of your agent accounts works in, with its role there (agent-accounts). */
  listAgentProjects: (id: string) => request<{ projects: { id: string; role: ProjectRole }[] }>('GET', `/api/v1/agents/${encodeURIComponent(id)}/projects`),
  /** Adds one of your agent accounts, or a member of the workspace's directory, by id. */
  addMemberById: (projectId: string, userId: string, role: ProjectRole) =>
    request<Membership>('POST', `/api/v1/projects/${encodeURIComponent(projectId)}/members`, { userId, role }),
  /** One of your agents in all your projects of a workspace, and the projects it is left out of (agent-project-access). */
  getAgentWorkspaceAccess: (id: string, workspaceId: string) =>
    request<AgentWorkspaceAccess>('GET', `/api/v1/agents/${encodeURIComponent(id)}/workspaces/${encodeURIComponent(workspaceId)}/access`),
  setAgentWorkspaceAccess: (id: string, workspaceId: string, body: { allProjects: boolean; leftOut?: string[] }) =>
    request<AgentWorkspaceAccess>('PUT', `/api/v1/agents/${encodeURIComponent(id)}/workspaces/${encodeURIComponent(workspaceId)}/access`, body),
  /** Leaves an agent that reaches the project through workspace access out of it, or lets it back in. */
  setAgentLeftOut: (projectId: string, agentId: string, leftOut: boolean) =>
    request<{ leftOut: boolean }>('PUT', `/api/v1/projects/${encodeURIComponent(projectId)}/agents/${encodeURIComponent(agentId)}/left-out`, { leftOut }),
  listAgentTokens: (id: string) => request<{ tokens: ApiToken[] }>('GET', `/api/v1/agents/${encodeURIComponent(id)}/tokens`),
  createAgentToken: (id: string, name: string, workspaces?: string[]) =>
    request<{ token: ApiToken; secret: string }>('POST', `/api/v1/agents/${encodeURIComponent(id)}/tokens`, workspaces ? { name, scope: 'agent', workspaces } : { name, scope: 'agent' }),
  deleteAgentToken: (id: string, tokenId: string) => request<void>('DELETE', `/api/v1/agents/${encodeURIComponent(id)}/tokens/${encodeURIComponent(tokenId)}`),
  /** The owner's A2A delegation switch (a2a-dispatch): off by default. */
  getA2ASetting: () => request<{ enabled: boolean }>('GET', '/api/v1/settings/a2a'),
  setA2ASetting: (enabled: boolean) => request<{ enabled: boolean }>('PUT', '/api/v1/settings/a2a', { enabled }),
  /** An agent account's connection to a remote A2A agent; never its credential. */
  getAgentA2A: (id: string) => request<import('./types').A2AConnection>('GET', `/api/v1/agents/${encodeURIComponent(id)}/a2a`),
  putAgentA2A: (id: string, body: { card_url?: string; token?: string; enabled?: boolean }) =>
    request<import('./types').A2AConnection>('PUT', `/api/v1/agents/${encodeURIComponent(id)}/a2a`, body),
  deleteAgentA2A: (id: string) => request<void>('DELETE', `/api/v1/agents/${encodeURIComponent(id)}/a2a`),
  // Device relay for encrypted accounts' AI connectors (mcp-device-relay).
  relayDevices: () => request<{ devices: RelayDevice[] }>('GET', '/api/v1/relay/devices'),
  relayOptIn: (device: string, label: string) => request<void>('PUT', `/api/v1/relay/devices/${encodeURIComponent(device)}`, { label }),
  relayOptOut: (device: string, reason: 'user' | 'locked' = 'user') => request<void>('DELETE', `/api/v1/relay/devices/${encodeURIComponent(device)}?reason=${reason}`),
  relayAnswer: (id: string, box: string) => request<void>('POST', `/api/v1/relay/answers/${encodeURIComponent(id)}`, { box }),
  deleteToken: (id: string) => request<void>('DELETE', `/api/v1/tokens/${id}`),
  // CalDAV (OpenSpec change `caldav`): the owner toggle and per-user app passwords.
  // End-to-end encryption (OpenSpec `e2ee`): only wrapped key material ever goes here.
  encryptionKeys: () => request<{ keys: KeyRecord }>('GET', '/api/v1/encryption/keys'),
  putEncryptionKeys: (record: KeyRecord) => request<{ keys: KeyRecord; digestDisabled?: boolean; issueConnectionsStopped?: string[] }>('PUT', '/api/v1/encryption/keys', {
    version: record.version, kdf: record.kdf, salt: record.salt, iterations: record.iterations,
    wrappedByPassphrase: record.wrappedByPassphrase, wrappedByRecovery: record.wrappedByRecovery,
    // createdAt names the enablement (e2ee-rollback D6); seal is the devices' MAC (D9).
    ...(record.createdAt ? { createdAt: record.createdAt } : {}), ...(record.seal ? { seal: record.seal } : {}),
  }),
  deleteEncryptionKeys: () => request<void>('DELETE', '/api/v1/encryption/keys'),
  purgeEncryptionHistory: () => request<{ purged: number; notice: string }>('POST', '/api/v1/encryption/purge-history'),
  caldavSwitch: ownerSwitch<CaldavSetting>('caldav'),
  /** iPhone push through the relay (OpenSpec change ios-push-relay); 404 on a server without push. */
  appleRelaySwitch: ownerSwitch<AppleRelaySetting, AppleRelaySetting>('push/apple-relay'),
  // Push to calendar apps (OpenSpec change caldav-push); available is false without web push.
  caldavPushSwitch: ownerSwitch<{ enabled: boolean; available: boolean }>('caldav/push'),
  listAppPasswords: () => request<{ appPasswords: AppPassword[] }>('GET', '/api/v1/app-passwords'),
  createAppPassword: (name: string, scope?: SyncScope, events = false) =>
    request<{ appPassword: AppPassword; secret: string }>('POST', '/api/v1/app-passwords', { name, ...(scope ? { scope } : {}), ...(events ? { events: true } : {}) }),
  /** An app password that reaches People as an address book and nothing else (people-on-phone). */
  createContactsPassword: (name: string) => request<{ appPassword: AppPassword; secret: string }>('POST', '/api/v1/app-passwords', { name, contacts: true }),
  setAppPasswordScope: (id: string, scope: SyncScope) =>
    request<{ appPassword: AppPassword }>('PATCH', `/api/v1/app-passwords/${encodeURIComponent(id)}`, { scope }),
  revokeAppPassword: (id: string) => request<void>('DELETE', `/api/v1/app-passwords/${encodeURIComponent(id)}`),
  // Email to task (OpenSpec change `email-to-task`): the caller's secret inbox address.
  emailInbox: () => request<EmailInbox>('GET', '/api/v1/email-inbox'),
  updateEmailInbox: (patch: { enabled?: boolean; allowlist?: string[] }) => request<EmailInbox>('PATCH', '/api/v1/email-inbox', patch),
  rotateEmailInbox: () => request<EmailInbox>('POST', '/api/v1/email-inbox/rotate'),
  // The weekly email digest (stats-and-review): server data, needs a connection.
  emailDigest: () => request<EmailDigest>('GET', '/api/v1/me/email-digest'),
  updateEmailDigest: (patch: EmailDigestInput) => request<EmailDigest>('PUT', '/api/v1/me/email-digest', patch),
  // Passkeys (OpenSpec change `passkeys`). Binary fields are base64url strings.
  passkeyLoginOptions: () => request<{ publicKey: RequestOptionsJSON }>('POST', '/api/v1/auth/passkey/options', {}),
  /** A passkey without user verification on an enrolled account also answers with a challenge. */
  passkeyLogin: (credential: AssertionJSON) => request<LoginResult>('POST', '/api/v1/auth/passkey', { credential }),
  passkeyRegisterOptions: () => request<{ publicKey: CreationOptionsJSON }>('POST', '/api/v1/passkeys/register/options', {}),
  passkeyRegister: (name: string, credential: RegistrationJSON) =>
    request<{ passkey: Passkey }>('POST', '/api/v1/passkeys/register', { name, credential }),
  listPasskeys: () => request<{ passkeys: Passkey[] }>('GET', '/api/v1/passkeys'),
  renamePasskey: (id: string, name: string) => request<{ passkey: Passkey }>('PATCH', `/api/v1/passkeys/${encodeURIComponent(id)}`, { name }),
  deletePasskey: (id: string) => request<void>('DELETE', `/api/v1/passkeys/${encodeURIComponent(id)}`),

  // Invitations (owner and admins, except the public preview). The link is returned once at creation.
  listInvitations: () => request<{ invitations: Invitation[] }>('GET', '/api/v1/invitations'),
  createInvitation: (input: { email?: string; expiresInHours?: number; send?: boolean } = {}) =>
    request<{ invitation: Invitation; link: string; sent?: boolean }>('POST', '/api/v1/invitations', input),
  revokeInvitation: (id: string) => request<void>('DELETE', `/api/v1/invitations/${id}`),
  previewInvitation: (token: string) => request<InvitationPreview>('GET', `/api/v1/invitations/${encodeURIComponent(token)}`),
  // Project invite links (OpenSpec `project-invite-links`): managed by the project's owner and admins; the link is returned once.
  listProjectInvites: (projectId: string) =>
    request<{ invites: ProjectInvite[] }>('GET', `/api/v1/projects/${encodeURIComponent(projectId)}/invites`),
  createProjectInvite: (projectId: string, input: { role: ProjectRole; email?: string; expiresInHours?: number; send?: boolean }) =>
    request<{ invite: ProjectInvite; link: string; newAccounts: boolean; sent?: boolean }>('POST', `/api/v1/projects/${encodeURIComponent(projectId)}/invites`, input),
  revokeProjectInvite: (projectId: string, id: string) =>
    request<void>('DELETE', `/api/v1/projects/${encodeURIComponent(projectId)}/invites/${encodeURIComponent(id)}`),
  // Public links (OpenSpec `public-links`): managed by the project's owner and admins; the link is returned once.
  listPublicLinks: (projectId: string) => request<{ links: PublicLink[] }>('GET', `/api/v1/projects/${encodeURIComponent(projectId)}/public-links`),
  createPublicLink: (projectId: string, input: { rights: 'view' | 'tick'; name?: string; layout?: 'list' | 'board'; expiresInDays?: number }) =>
    request<PublicLink & { link: string }>('POST', `/api/v1/projects/${encodeURIComponent(projectId)}/public-links`, input),
  revokePublicLink: (projectId: string, id: string) =>
    request<void>('DELETE', `/api/v1/projects/${encodeURIComponent(projectId)}/public-links/${encodeURIComponent(id)}`),
  // Task pages (OpenSpec `task-pages`): one task published as a page; the link is returned once.
  publishTaskPage: (taskId: string, input: PublishTaskPageInput) =>
    request<TaskPageCreated>('POST', `/api/v1/tasks/${encodeURIComponent(taskId)}/page`, input),
  taskPageStatus: (taskId: string) => request<TaskPageStatus>('GET', `/api/v1/tasks/${encodeURIComponent(taskId)}/page`),
  revokeTaskPage: (taskId: string) => request<void>('DELETE', `/api/v1/tasks/${encodeURIComponent(taskId)}/page`),
  myTaskPages: () => request<{ pages: OwnTaskPage[] }>('GET', '/api/v1/task-pages'),
  putTaskPageSnapshot: (taskId: string, input: { ciphertext: string; version: number; wrappedKey?: string }) =>
    request<{ ok: true }>('PUT', `/api/v1/tasks/${encodeURIComponent(taskId)}/page/snapshot`, input),
  taskPageReplies: (taskId: string) =>
    request<{ replies: { id: string; ciphertext: string; createdAt: number }[] }>('GET', `/api/v1/tasks/${encodeURIComponent(taskId)}/page/replies`),
  confirmTaskPageReply: (taskId: string, replyId: string) =>
    request<void>('DELETE', `/api/v1/tasks/${encodeURIComponent(taskId)}/page/replies/${encodeURIComponent(replyId)}`),
  previewProjectInvite: (token: string) => request<ProjectInvitePreview>('GET', `/api/v1/project-invites/${encodeURIComponent(token)}`),
  acceptProjectInvite: (token: string) =>
    request<{ projectId: string; role: ProjectRole }>('POST', `/api/v1/project-invites/${encodeURIComponent(token)}/accept`, {}),
  projectInvitesSwitch: ownerSwitch<{ membersCanInviteNewPeople: boolean }>('project-invites', 'membersCanInviteNewPeople'),

  // User administration (OpenSpec `user-management`): owner and admins. Every
  // mutating route is a sensitive one (reauth_required is answered by the
  // ReauthDialog). Results stay in component state, never in IndexedDB.
  listUsers: () => request<{ users: AdminUser[] }>('GET', '/api/v1/users'),
  setUserRole: (id: string, role: Exclude<AccountRole, 'owner'>) =>
    request<{ user: AdminUser }>('PUT', `/api/v1/users/${encodeURIComponent(id)}/role`, { role }),
  deactivateUser: (id: string) => request<{ user: AdminUser }>('POST', `/api/v1/users/${encodeURIComponent(id)}/deactivate`, {}),
  reactivateUser: (id: string) => request<{ user: AdminUser }>('POST', `/api/v1/users/${encodeURIComponent(id)}/reactivate`, {}),
  /** Permanent. `confirmEmail` must be the account's email. */
  deleteUser: (id: string, confirmEmail: string) =>
    request<void>('DELETE', `/api/v1/users/${encodeURIComponent(id)}`, { confirmEmail }),
  /** The link is returned once; nothing is emailed. */
  issuePasswordReset: (id: string, expiresInHours?: number) =>
    request<{ expiresAt: number; link: string }>('POST', `/api/v1/users/${encodeURIComponent(id)}/password-reset`,
      expiresInHours === undefined ? {} : { expiresInHours }),
  /** Mails the reset link to the account (outgoing email); the administrator never sees it. */
  sendPasswordReset: (id: string) =>
    request<{ expiresAt: number; sent: true }>('POST', `/api/v1/users/${encodeURIComponent(id)}/password-reset`, { send: true }),
  transferOwnership: (id: string, password: string) =>
    request<{ user: AdminUser }>('POST', `/api/v1/users/${encodeURIComponent(id)}/transfer-ownership`, { password }),
  /**
   * Signs out every session (this one too), forgets remembered browsers and
   * revokes API tokens and app passwords (route-authorization-policy).
   */
  signOutEverywhere: () => request<void>('POST', '/api/v1/me/sign-out-everywhere'),
  /** Every signed-in user: signs out the other sessions, keeps this one. */
  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>('POST', '/api/v1/me/password', { currentPassword, newPassword }),
  // Outgoing email (OpenSpec `outgoing-email`): owner settings, the forgot-password request and verified sign-up.
  smtpSettings: () => request<SmtpSettings>('GET', '/api/v1/settings/smtp'),
  saveSmtpSettings: (input: SmtpSettingsInput) => request<SmtpSettings>('PUT', '/api/v1/settings/smtp', input),
  testSmtp: () => request<SmtpTestResult>('POST', '/api/v1/settings/smtp/test', {}),
  /** Always answers the same way, whether or not the address has an account. */
  requestPasswordReset: (email: string) => request<{ ok: true }>('POST', '/api/v1/auth/password-reset', { email }),
  verifyPreview: (token: string) => request<PendingSignup>('GET', `/api/v1/auth/verify/${encodeURIComponent(token)}`),
  verifyComplete: (token: string) => request<{ user: User }>('POST', `/api/v1/auth/verify/${encodeURIComponent(token)}`, {}),
  // Reset links: public, no session needed.
  previewPasswordReset: (token: string) => request<ResetPreview>('GET', `/api/v1/password-resets/${encodeURIComponent(token)}`),
  resetPassword: (token: string, password: string) =>
    request<void>('POST', `/api/v1/password-resets/${encodeURIComponent(token)}`, { password }),

  // Backups (owner only). Secrets are write-only: responses carry presence flags.
  backupStatus: () => request<BackupStatus>('GET', '/api/v1/backups'),
  backupSettings: () => request<{ settings: BackupSettings; secrets: BackupSecretFlags }>('GET', '/api/v1/backups/settings'),
  saveBackupSettings: (settings: BackupSettings, secrets: BackupSecretUpdate) =>
    request<{ settings: BackupSettings; secrets: BackupSecretFlags }>('PUT', '/api/v1/backups/settings', { settings, secrets }),
  runBackup: () => request<{ status: string }>('POST', '/api/v1/backups/run'),
  testBackupDestination: () => request<{ ok: boolean }>('POST', '/api/v1/backups/test'),
  // Web restore (backup-restore-web). Confirm and safety-copy delete are fresh
  // routes: a stale session gets the re-authentication prompt, then one retry.
  backupArchives: () => request<{ destination: string; archives: RestoreArchive[] }>('GET', '/api/v1/backups/archives'),
  restoreState: () => request<RestoreState>('GET', '/api/v1/backups/restore'),
  prepareRestore: (source: RestoreSource, passphrase?: string) =>
    request<StagedRestore>('POST', '/api/v1/backups/restore/prepare', { source, ...(passphrase ? { passphrase } : {}) }),
  cancelRestore: (id: string) => request<void>('DELETE', `/api/v1/backups/restore/${encodeURIComponent(id)}`),
  confirmRestore: (id: string) => request<{ status: 'restarting' | 'restart_required' }>('POST', '/api/v1/backups/restore', { id, confirm: 'RESTORE' }),
  deleteSafetyCopy: (name: string) => request<void>('DELETE', `/api/v1/backups/restore/safety-copies/${encodeURIComponent(name)}`),
  uploadRestoreArchive: (file: Blob, onProgress?: (fraction: number) => void) => uploadArchive(file, onProgress),
  // Attachments (OpenSpec attachments D4). Metadata is ops; only the bytes and the
  // owner's settings travel over these routes.
  uploadAttachment: (id: string, blob: Blob, onProgress?: (fraction: number) => void) => uploadAttachmentContent(id, blob, onProgress),
  attachmentSettings: () => request<AttachmentSettings>('GET', '/api/v1/settings/attachments'),
  storageStatus: (signal?: AbortSignal) => request<StorageStatus>('GET', '/api/v1/settings/storage', undefined, false, { signal }),
  // Instance branding (instance-branding): the owner's name and logo.
  brandingSettings: () => request<Branding>('GET', '/api/v1/settings/branding'),
  putBrandingName: (name: string) => request<Branding>('PUT', '/api/v1/settings/branding', { name }),
  putBrandingLogo: (logo: Blob) => sendRaw<Branding>('PUT', '/api/v1/settings/branding/logo', logo),
  deleteBrandingLogo: () => request<Branding>('DELETE', '/api/v1/settings/branding/logo'),
  // The instance's default theme and themes (theme-instance-default D2); members read them in lib/theme/instance.ts.
  instanceThemes: () => request<unknown>('GET', '/api/v1/themes/instance'),
  putThemeDefault: (d: { light: string; dark: string }) => request<unknown>('PUT', '/api/v1/settings/themes/default', d),
  putInstanceTheme: (id: string, doc: unknown) => request<unknown>('PUT', `/api/v1/settings/themes/instance/${encodeURIComponent(id)}`, doc),
  deleteInstanceTheme: (id: string) => request<unknown>('DELETE', `/api/v1/settings/themes/instance/${encodeURIComponent(id)}`),
  // The server's "Click a task to" default (click-default D2); members read it in auth/status.
  putRowClickDefault: (value: 'select' | 'open') => request<{ default: string }>('PUT', '/api/v1/settings/row-click', { default: value }),
  // Calendar feeds (OpenSpec calendar-feeds).
  calendarFeedsSwitch: ownerSwitch('calendar-feeds'),
  calendarSubscriptions: () => request<{ subscriptions: CalendarSubscription[] }>('GET', '/api/v1/calendar-feeds/subscriptions'),
  createCalendarSubscription: (body: { url: string; name?: string; color?: string; workspaceId?: string | null }) =>
    request<{ subscription: CalendarSubscription }>('POST', '/api/v1/calendar-feeds/subscriptions', body),
  updateCalendarSubscription: (id: string, body: { url?: string; name?: string; color?: string; enabled?: boolean; workspaceId?: string | null }) =>
    request<{ subscription: CalendarSubscription }>('PATCH', `/api/v1/calendar-feeds/subscriptions/${encodeURIComponent(id)}`, body),
  deleteCalendarSubscription: (id: string) => request<void>('DELETE', `/api/v1/calendar-feeds/subscriptions/${encodeURIComponent(id)}`),
  refreshCalendarSubscription: (id: string) =>
    request<{ subscription: CalendarSubscription }>('POST', `/api/v1/calendar-feeds/subscriptions/${encodeURIComponent(id)}/refresh`),
  calendarEvents: (from: string, to: string) =>
    request<{ events: CalendarEvent[]; subscriptions: CalendarSubscription[] }>('GET', `/api/v1/calendar-feeds/events?from=${from}&to=${to}`),
  // Event edits of connected calendars (calendar-event-edits D4): server data, never ops.
  updateCalendarEvent: (connectionId: string, eventId: string, body: CalendarEventPatch & { rev: string }) =>
    request<{ event: CalendarEvent; replaces: string }>('PATCH', `${eventPath(connectionId, eventId)}`, body),
  deleteCalendarEvent: (connectionId: string, eventId: string, rev: string) =>
    request<void>('DELETE', `${eventPath(connectionId, eventId)}?rev=${encodeURIComponent(rev)}`),
  undoCalendarEvent: (connectionId: string, eventId: string) =>
    request<{ event: CalendarEvent; replaces: string }>('POST', `${eventPath(connectionId, eventId)}/undo`),
  calendarFeed: () => request<{ feed: CalendarFeed | null }>('GET', '/api/v1/calendar-feeds/feed'),
  rotateCalendarFeed: () => request<{ feed: CalendarFeed; url: string }>('POST', '/api/v1/calendar-feeds/feed'),
  setCalendarFeedHabits: (includeHabits: boolean) => request<{ feed: CalendarFeed }>('PATCH', '/api/v1/calendar-feeds/feed', { includeHabits }),
  revokeCalendarFeed: () => request<void>('DELETE', '/api/v1/calendar-feeds/feed'),
  // Calendar sync (OpenSpec change calendar-two-way): connections are server data, never ops.
  calendarSyncSwitch: ownerSwitch<{ enabled: boolean; google: boolean; microsoft?: boolean; max_connections: number }, { enabled: boolean }>('calendar-sync'),
  getGoogleClient: () => request<GoogleClientSetting>('GET', '/api/v1/settings/calendar-sync/google'),
  putGoogleClient: (body: { client_id: string; client_secret?: string }) => request<GoogleClientSetting>('PUT', '/api/v1/settings/calendar-sync/google', body),
  listCalendarConnections: () => request<{ connections: CalendarConnection[] }>('GET', '/api/v1/calendar-sync/connections'),
  createCalendarConnection: (body: { server_url: string; username: string; password: string; name?: string }) =>
    request<{ connection: CalendarConnection }>('POST', '/api/v1/calendar-sync/connections', body),
  patchCalendarConnection: (id: string, body: CalendarConnectionPatch) =>
    request<{ connection: CalendarConnection }>('PATCH', `/api/v1/calendar-sync/connections/${encodeURIComponent(id)}`, body),
  deleteCalendarConnection: (id: string) => request<void>('DELETE', `/api/v1/calendar-sync/connections/${encodeURIComponent(id)}`),
  readContacts: (from: AddressBook) => request<{ contacts: PersonInput[] }>('POST', '/api/v1/people/contacts', from),
  syncCalendarConnection: (id: string) =>
    // A sync reads the calendars and writes a cycle (up to 2 min, calsync.CycleTimeout): more than a request's 30 s (#3871).
    request<{ ok: boolean; reason?: string; run?: CalendarSyncRun; connection: CalendarConnection }>('POST', `/api/v1/calendar-sync/connections/${encodeURIComponent(id)}/sync`, undefined, false, { timeoutMs: 3 * 60_000 }),
  startGoogleCalendar: (connectionId?: string) =>
    request<{ url: string }>('POST', '/api/v1/calendar-sync/google/start', connectionId ? { connection_id: connectionId } : {}),
  getMicrosoftClient: () => request<MicrosoftClientSetting>('GET', '/api/v1/settings/calendar-sync/microsoft'),
  putMicrosoftClient: (body: { client_id: string; tenant: string; client_secret?: string }) =>
    request<MicrosoftClientSetting>('PUT', '/api/v1/settings/calendar-sync/microsoft', body),
  startMicrosoftCalendar: (connectionId?: string) =>
    request<{ url: string }>('POST', '/api/v1/calendar-sync/microsoft/start', connectionId ? { connection_id: connectionId } : {}),
  // Issue import (OpenSpec issue-connections): connections are server data, never ops.
  /** Maps (task-locations): address search and reverse search through the server's map proxy. */
  mapSearch: (q: string, lang: string, near?: { lat: number; lon: number }) =>
    request<{ results: MapResult[]; attribution?: MapAttribution }>('GET', `/api/v1/maps/search?q=${encodeURIComponent(q)}&lang=${encodeURIComponent(lang)}&limit=5${near ? `&near=${near.lat.toFixed(2)},${near.lon.toFixed(2)}` : ''}`),
  mapReverse: (lat: number, lon: number, lang: string) =>
    request<{ result: MapResult | null }>('GET', `/api/v1/maps/reverse?lat=${lat}&lon=${lon}&lang=${encodeURIComponent(lang)}`),
  /** The map style the app loads (task-locations), fetched once to try the owner's provider (settings-see-and-try D6). */
  mapStyle: () => request<unknown>('GET', '/api/v1/maps/style'),
  getMapsSetting: () => request<MapsSetting>('GET', '/api/v1/settings/maps'),
  putMapsSetting: (s: { enabled: boolean; tiles_url?: string; geocoder_url?: string; geocoder?: 'photon' | 'geoapify'; geocoder_key?: string }) => request<MapsSetting>('PUT', '/api/v1/settings/maps', s),
  /** Automation rules (automation-rules): the server's state, run log and switches; the rules themselves sync. */
  myRules: () => request<RulesStatus>('GET', '/api/v1/me/rules'),
  ruleRuns: (id: string) => request<{ runs: RuleRun[] }>('GET', `/api/v1/rules/${encodeURIComponent(id)}/runs`),
  /** Routines (routines-engine): run one now, undo one of its runs. */
  runRoutine: (id: string, body: { run_id: string; task_id?: string; note_id?: string; test?: boolean; call_ai?: boolean; device?: string }) =>
    request<{ run: { run_id: string; outcome: string; writes: number; reason?: string }; writes: number; test: boolean; device_run?: RoutineRunRequest }>('POST', `/api/v1/rules/${encodeURIComponent(id)}/run`, body),
  /** Device runs of an encrypted account (routines-ai-step D8): the result as ciphertext, or the failure. */
  commitDeviceRun: (runId: string, body: DeviceCommit) =>
    request<{ run: { run_id: string; outcome: string; writes: number; reason?: string } }>('POST', `/api/v1/me/rules/runs/${encodeURIComponent(runId)}/commit`, body),
  failDeviceRun: (runId: string, body: { step: number; code: string; steps?: DeviceStepRecord[]; duration_ms?: number; tokens?: number }) =>
    request<{ run: { run_id: string; outcome: string } }>('POST', `/api/v1/me/rules/runs/${encodeURIComponent(runId)}/fail`, body),
  routinesDeviceOptIn: (device: string, label: string) => request<void>('PUT', `/api/v1/relay/devices/${encodeURIComponent(device)}/routines`, { label }),
  routinesDeviceOptOut: (device: string) => request<void>('DELETE', `/api/v1/relay/devices/${encodeURIComponent(device)}/routines`),
  undoRoutineRun: (id: string, runId: string) =>
    request<{ restored: number; kept: number; not_undoable: string[] }>('POST', `/api/v1/rules/${encodeURIComponent(id)}/runs/${encodeURIComponent(runId)}/undo`, {}),
  /** Routines (routines-editor): the catalogue, tests of drafts, one run, all runs, the Inbox card. */
  routineCatalogue: () => request<{ steps: RoutineCatalogueEntry[] }>('GET', '/api/v1/me/rules/catalogue'),
  /** Describe it (routines-describe-it): the assistant drafts a routine from one sentence; nothing is saved. */
  draftRoutine: (text: string) => request<DraftAnswer>('POST', '/api/v1/assistant/routine-draft', { text }),
  testRoutineDraft: (body: { trigger: RuleTrigger; condition?: RuleCondition | null; steps: RoutineStep[]; task_id?: string; note_id?: string; call_ai?: boolean; project_id?: string; workspace_id?: string }) =>
    request<RoutineTestResult>('POST', '/api/v1/rules/test', body),
  /** A routine's address (routine-webhook-trigger D5): the URL only when it is made. */
  routineHook: (id: string) => request<{ hook: RoutineHook | null }>('GET', `/api/v1/rules/${encodeURIComponent(id)}/hook`),
  makeRoutineHook: (id: string) => request<{ hook: RoutineHook; url: string }>('POST', `/api/v1/rules/${encodeURIComponent(id)}/hook`),
  removeRoutineHook: (id: string) => request<void>('DELETE', `/api/v1/rules/${encodeURIComponent(id)}/hook`),
  testRoutine: (id: string, body: { run_id: string; task_id?: string; note_id?: string; call_ai?: boolean }) =>
    request<RoutineTestResult>('POST', `/api/v1/rules/${encodeURIComponent(id)}/run`, { ...body, test: true }),
  routineRun: (id: string, runId: string) => request<RoutineRun>('GET', `/api/v1/rules/${encodeURIComponent(id)}/runs/${encodeURIComponent(runId)}`),
  routineRuns: (q: { rule?: string; outcome?: string; source?: string; before?: number; limit?: number } = {}) => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))
    return request<{ runs: RoutineRun[]; before?: number }>('GET', `/api/v1/me/rules/runs${p.size ? `?${p}` : ''}`)
  },
  routineInbox: (since: number) => request<{ runs: RoutineInboxRun[]; seen_at: number; hide_successes: boolean }>('GET', `/api/v1/me/rules/runs?for=inbox&since=${Math.max(0, Math.floor(since))}`),
  /** Routines' AI steps (routines-ai-step): proposals, and a routine's AI usage and mode. */
  routineProposals: () => request<{ proposals: RoutineProposal[] }>('GET', '/api/v1/me/rules/proposals'),
  routineProposal: (id: string) => request<RoutineProposal>('GET', `/api/v1/me/rules/proposals/${encodeURIComponent(id)}`),
  applyRoutineProposal: (id: string, items: string[]) => request<RoutineProposalApplied>('POST', `/api/v1/me/rules/proposals/${encodeURIComponent(id)}/apply`, { items }),
  /** An encrypted proposal: the ticked items as ciphertext changes (routines-ai-step D3). */
  applyEncryptedProposal: (id: string, body: Omit<DeviceCommit, 'steps' | 'proposal' | 'outcome'> & { skipped: number; changed: number }) =>
    request<RoutineProposalApplied>('POST', `/api/v1/me/rules/proposals/${encodeURIComponent(id)}/apply`, body),
  dismissRoutineProposal: (id: string) => request<void>('DELETE', `/api/v1/me/rules/proposals/${encodeURIComponent(id)}`),
  routineAIUsage: (id: string) => request<RoutineAIUsage>('GET', `/api/v1/rules/${encodeURIComponent(id)}/ai-usage`),
  dismissRoutineRun: (id: string, runId: string) => request<void>('POST', `/api/v1/rules/${encodeURIComponent(id)}/runs/${encodeURIComponent(runId)}/dismiss`, {}),
  pauseRules: (paused: boolean) => request<{ enabled: boolean; paused: boolean }>('PUT', '/api/v1/me/rules/paused', { paused }),
  automationsSwitch: ownerSwitch<AutomationsSetting>('automations'),
  issuesSwitch: ownerSwitch('issues'),
  // desk-switch-settings: the owner switch desks.enabled (desk-forms D7).
  desksSwitch: ownerSwitch('desks'),
  listIssueConnections: () => request<{ connections: IssueConnection[] }>('GET', '/api/v1/issues/connections'),
  createIssueConnection: (body: IssueConnectionInput) => request<{ connection: IssueConnection }>('POST', '/api/v1/issues/connections', body),
  patchIssueConnection: (id: string, body: IssueConnectionInput) =>
    request<{ connection: IssueConnection }>('PATCH', `/api/v1/issues/connections/${encodeURIComponent(id)}`, body),
  deleteIssueConnection: (id: string) => request<void>('DELETE', `/api/v1/issues/connections/${encodeURIComponent(id)}`),
  testIssueConnection: (id: string) => request<IssueActionResult>('POST', `/api/v1/issues/connections/${encodeURIComponent(id)}/test`),
  syncIssueConnection: (id: string) => request<IssueActionResult>('POST', `/api/v1/issues/connections/${encodeURIComponent(id)}/sync`),
  saveAttachmentSettings: (s: AttachmentSettings) => request<AttachmentSettings>('PUT', '/api/v1/settings/attachments', s),
  // Audit log (owner only, except personal activity). Always fetched live and kept in
  // component state only: audit data is never written to IndexedDB or any cache.
  listAudit: (filters: AuditFilters = {}, cursor?: number | null, limit?: number) => {
    const q = auditQuery(filters)
    if (cursor) q.set('cursor', String(cursor))
    if (limit) q.set('limit', String(limit))
    const qs = q.toString()
    return request<{ events: AuditEvent[]; cursor: number | null }>('GET', `/api/v1/audit${qs ? `?${qs}` : ''}`)
  },
  getAuditSettings: () => request<AuditSettings>('GET', '/api/v1/settings/audit'),
  updateAuditSettings: (patch: Partial<AuditSettings>) => request<AuditSettings>('PUT', '/api/v1/settings/audit', patch),
  myActivity: () => request<{ events: AuditEvent[] }>('GET', '/api/v1/me/activity'),
  // Profile (settings-refresh D10): server account data, every call needs a connection.
  profile: () => request<Profile>('GET', '/api/v1/me/profile'),
  renameProfile: (name: string) => request<Profile>('PATCH', '/api/v1/me/profile', { name }),
  changeEmail: (email: string) => request<Profile>('POST', '/api/v1/me/email', { email }),
  cancelEmailChange: () => request<Profile>('DELETE', '/api/v1/me/email'),
  confirmEmail: (token: string) => request<Profile>('POST', '/api/v1/me/email/confirm', { token }),
  putAvatar: (picture: Blob) => sendRaw<Profile>('PUT', '/api/v1/me/avatar', picture),
  deleteAvatar: () => request<Profile>('DELETE', '/api/v1/me/avatar'),
  // A request form's logo (desk-form-look D2): the picture as the body; the answer is its version.
  putFormLogo: (formId: string, picture: Blob) => sendRaw<{ logo: number }>('PUT', `/api/v1/forms/${encodeURIComponent(formId)}/logo`, picture),
  deleteFormLogo: (formId: string) => request<void>('DELETE', `/api/v1/forms/${encodeURIComponent(formId)}/logo`),
  // Speech to text (settings-refresh D7): the owner's service, and one phrase through it.
  speechSettings: () => request<SpeechSettings>('GET', '/api/v1/settings/stt'),
  updateSpeechSettings: (input: SpeechSettingsInput) => request<SpeechSettings>('PUT', '/api/v1/settings/stt', input),
  testSpeechSettings: (draft: SpeechSettingsInput) => request<{ ok: boolean; text?: string; error?: string }>('POST', '/api/v1/settings/stt/test', draft),
  transcribe: (phrase: Blob, language: string, seconds: number, via: 'server' | 'own' = 'server') =>
    sendRaw<{ text: string }>('POST', `/api/v1/voice/transcribe?language=${encodeURIComponent(language)}&seconds=${Math.ceil(seconds)}${via === 'own' ? '&via=own' : ''}`, phrase, via === 'own' ? 90_000 : 40_000),

  // Import runs on the server (docs/import.md): preview is a dry run, start returns a running job.
  previewImport: (file: Blob, filename: string, options: ImportOptions) =>
    upload<ImportPreview>('/api/v1/import/preview', file, filename, options),
  startImport: (file: Blob, filename: string, options: ImportOptions) =>
    upload<{ job: ImportJob }>('/api/v1/import', file, filename, options),
  /** Todoist's sync answer for an API token (todoist-api-import), imported like a file. */
  fetchTodoist: (token: string) => request<Record<string, unknown>>('POST', '/api/v1/import/todoist', { token }),
  listImportJobs: () => request<{ jobs: ImportJob[] }>('GET', '/api/v1/import/jobs'),
  getImportJob: (id: string) => request<{ job: ImportJob }>('GET', `/api/v1/import/jobs/${encodeURIComponent(id)}`),
  undoImport: (id: string) => request<{ job: ImportJob }>('POST', `/api/v1/import/jobs/${encodeURIComponent(id)}/undo`),
  /** Gives the tasks a past import created the default reminder (import-default-reminders D3). */
  addImportReminders: (id: string) => request<{ tasks: number }>('POST', `/api/v1/import/jobs/${encodeURIComponent(id)}/reminders`),
  /** What a job wrote, ids and kinds only (encrypted-reimport D3): the device writes the file's content to them. */
  importJobItems: (id: string) => request<{ items: ImportItem[] }>('GET', `/api/v1/import/jobs/${encodeURIComponent(id)}/items`),

  // Webhooks (per user). The secret is returned once, in the create response.
  listWebhooks: () => request<{ webhooks: Webhook[]; events: WebhookEvent[] }>('GET', '/api/v1/webhooks'),
  createWebhook: (input: WebhookInput) => request<{ webhook: Webhook }>('POST', '/api/v1/webhooks', input),
  updateWebhook: (id: string, input: WebhookInput) =>
    request<{ webhook: Webhook }>('PATCH', `/api/v1/webhooks/${encodeURIComponent(id)}`, input),
  deleteWebhook: (id: string) => request<void>('DELETE', `/api/v1/webhooks/${encodeURIComponent(id)}`),
  testWebhook: (id: string) =>
    request<{ ok: boolean; delivery: WebhookDelivery }>('POST', `/api/v1/webhooks/${encodeURIComponent(id)}/test`),
  listDeliveries: (id: string) =>
    request<{ deliveries: WebhookDelivery[] }>('GET', `/api/v1/webhooks/${encodeURIComponent(id)}/deliveries`),
  redeliver: (id: string, deliveryId: string) =>
    request<{ delivery: WebhookDelivery }>(
      'POST', `/api/v1/webhooks/${encodeURIComponent(id)}/deliveries/${encodeURIComponent(deliveryId)}/redeliver`,
    ),
  // Owner-only policy: allow webhook targets on private networks (Home Assistant, n8n on the LAN).
  getWebhookPolicy: () => request<{ allowPrivate: boolean }>('GET', '/api/v1/settings/webhooks'),
  setWebhookPolicy: (allowPrivate: boolean) =>
    request<{ allowPrivate: boolean }>('PUT', '/api/v1/settings/webhooks', { allowPrivate }),
  // In-app assistant (OpenSpec `in-app-assistant`): owner settings (keys go in,
  // only presence flags come back), the user's consent and own key, usage.
  getAssistantSettings: () => request<AssistantOwnerSettings | AssistantMemberSettings>('GET', '/api/v1/settings/assistant'),
  saveAssistantSettings: (input: AssistantSettingsInput) => request<AssistantOwnerSettings>('PUT', '/api/v1/settings/assistant', input),
  /** Tests a provider with the on-screen values; absent fields use the saved settings (assistant-test-unsaved-settings). */
  testAssistant: (provider: string, draft: AssistantTestDraft = {}) => request<AssistantTestResult>('POST', '/api/v1/settings/assistant/test', { provider, ...draft }),
  getMyAssistant: () => request<AssistantStatus>('GET', '/api/v1/me/assistant'),
  /** Built-in assistant skills (assistant-skills); empty when the assistant is not available to you. */
  assistantSkills: () => request<{ skills: AssistantSkill[] }>('GET', '/api/v1/assistant/skills'),
  setMyAssistant: (input: MyAssistantInput) => request<AssistantStatus>('PUT', '/api/v1/me/assistant', input),
  /** Got it on the notice that the disclosure is now complete (assistant-disclosure-notice). */
  assistantDisclosureSeen: () => request<AssistantStatus>('POST', '/api/v1/me/assistant/disclosure-seen'),
  /** Your own provider's "Test connection" (assistant-member-provider; sessions only, rate limited). */
  testMyAssistant: (draft: MyAssistantTestDraft = {}) => request<AssistantTestResult>('POST', '/api/v1/me/assistant/test', draft),
  assistantUsage: () => request<AssistantUsage>('GET', '/api/v1/me/assistant/usage'),
}

function auditQuery(f: AuditFilters): URLSearchParams {
  const q = new URLSearchParams()
  if (f.name) q.set('name', f.name)
  if (f.actor?.trim()) q.set('actor', f.actor.trim())
  if (f.target?.trim()) q.set('target', f.target.trim())
  if (f.outcome) q.set('outcome', f.outcome)
  if (f.from) q.set('from', String(Math.floor(f.from)))
  if (f.to) q.set('to', String(Math.floor(f.to)))
  return q
}

/** Download URL of the audit log export (NDJSON) carrying the same filters as the list. */
export function auditExportUrl(filters: AuditFilters = {}): string {
  const qs = auditQuery(filters).toString()
  return `/api/v1/audit/export${qs ? `?${qs}` : ''}`
}

/**
 * Where the browser goes to sign in with the provider. With a session the same
 * route links the provider to the signed-in account instead.
 */
export const OIDC_START_URL = '/api/v1/auth/oidc/start'

/**
 * The same route from Settings or a re-authentication, where a session exists.
 * A browser decides by that session alone; the Android and iPhone apps run the
 * provider step in the system browser, which has none, so `mode=link` tells
 * them to start the flow as a link (OpenSpec app-sso-system-browser D3).
 */
export const OIDC_LINK_URL = `${OIDC_START_URL}?mode=link`

/** True for failures that mean "no server reachable" rather than a server answer. */
export function isNetworkError(err: unknown): boolean {
  return !(err instanceof ApiError)
}

/** A load's error (null when there is none) that means the server could not be reached. */
export const isUnreachable = (err: unknown): boolean => err !== null && isNetworkError(err)

/**
 * The guest side of a public link (OpenSpec `public-links`, design D8): no
 * cookies are sent, even from a browser that holds a session, so the answer is
 * the same for everyone.
 */
export const publicApi = {
  list: async (token: string): Promise<PublicList> =>
    parse<PublicList>(await fetchWithTimeout(`/api/v1/public/${encodeURIComponent(token)}`, { credentials: 'omit', cache: 'no-store' })),
  tick: async (token: string, taskId: string, completed: boolean): Promise<{ taskId: string; completed_at: number | null }> =>
    parse(await fetchWithTimeout(`/api/v1/public/${encodeURIComponent(token)}/tick`, {
      method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ taskId, completed }),
    })),
}

