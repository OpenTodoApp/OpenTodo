import { type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { lazy, preloadable } from '../lib/lazy'
import { Button, ErrorText, Skeleton } from '../ui'
import { AppearanceProvider } from './AppearanceProvider'
import { DateTimePrefsProvider } from './DateTimePrefsProvider'
import { LanguageProvider } from './LanguageProvider'
import { RowPersonsProvider } from './people/TaskPeople'
import { useLanguageVersion, t } from '../lib/i18n'
import { useAction } from '../lib/useAction'
import { useTouchZoom } from '../lib/touchZoom'
import { useTextScale } from '../lib/textSize'
import { api, onEnrolmentRequired } from '../lib/api'
import { consumeRestored, RESTORED_NOTICE } from '../lib/restore'
import { requestPersistentStorage } from '../lib/db'
import { adoptProfile, loadEncryptionState, useEncryption } from '../lib/e2ee'
import { currentUserId, setCurrentUserId } from '../lib/sharing'
import { has, shell, shellVisible } from '../lib/shell'
import { holdSyncForAccount, onSignOutElsewhere, setSyncAccount, startSync, stopSync, useSyncStatus } from '../lib/sync'
import { startRelay } from '../lib/relay'
import { RelayConfirm } from './RelayConfirm'
import { AppBadgeSync } from './AppBadgeSync'
import { ShellChannelGate } from './ShellChannelGate'
import type { AuthStatus, User } from '../lib/types'
import { takePendingInvite } from './pendingInvite'
import { followPendingThemeLink } from './themeLink'
import { setOutgoingEmail } from '../lib/outgoingEmail'
import { setServerRowClick } from '../lib/rowClickPref'
import { ACCOUNT_CHANGED_EVENT } from './accountChanged'
import { ReauthHost } from './ReauthDialog'
import { ENROLMENT_EVENT } from './SyncStatus'
import { cacheMfa, readCachedMfa } from './mfaCache'
import { navigate, type Route, useRoute } from './router'
import { preloadPhoneLink, Shell } from './Shell'
import { PhoneFrameSkeleton } from './phoneFrame'
import { DEMO_LIMIT_NOTICE, expireSandboxIfGone, sandboxErrorMessage, setDemo, startSandbox, useDemo } from '../lib/demo'
import { setHosted } from '../lib/hosted'
import { setBranding } from '../lib/branding'
import { rememberServerVersion } from '../lib/serverVersion'
import { PanelBoundary } from './PanelBoundary'
import { UpdateBanner } from './UpdateBanner'
import { AndroidTaskPage } from './AndroidTaskBanner'
import { DemoBanner } from './DemoBanner'
import { DemoWebsiteLink } from './DemoWebsiteLink'
import { useOauthAuthorizeReturn } from './oauthReturn'
import { OAuthConsentHost } from './OAuthConsentHost'
import { clearDeviceData, clearIfDifferentAccount, useSignOut, wipeRevokedDevice } from './signOut'
import { rememberWipeKey, REVOKED_NOTICE, wipeIfRevoked } from '../lib/revocation'

export { DemoBanner }

// Display mode (display-mode): its own chunk, fetched when a display route opens.
// The enrolment gate (mfa-totp) is the two-factor panel's wizard: loaded for the restricted session that needs it.
// Reached only from a password reset link.
const ResetScreen = lazy(() => import('./ResetScreen').then((m) => ({ default: m.ResetScreen })))
// Only an encrypted account without its key on this device sees these screens.
const UnlockScreen = lazy(() => import('./UnlockScreen').then((m) => ({ default: m.UnlockScreen })))
const RecordMissingScreen = lazy(() => import('./UnlockScreen').then((m) => ({ default: m.RecordMissingScreen })))
const EnrolmentGate = lazy(() => import('./TwoFactorPanel').then((m) => ({ default: m.EnrolmentGate })))
// Whole-page screens most visits never show (a public link, the email links, a share
// from another app): each loads when its route is opened, not with the first load.
const PublicListScreen = lazy(() => import('./PublicListScreen').then((m) => ({ default: m.PublicListScreen })))
const ForgotScreen = lazy(() => import('./EmailScreens').then((m) => ({ default: m.ForgotScreen })))
const VerifyScreen = lazy(() => import('./EmailScreens').then((m) => ({ default: m.VerifyScreen })))
const ConfirmEmailScreen = lazy(() => import('./EmailScreens').then((m) => ({ default: m.ConfirmEmailScreen })))
const ShareCapture = lazy(() => import('./ShareCapture').then((m) => ({ default: m.ShareCapture })))
// Signed in, the first load carries neither the sign-in screen nor the invite screens.
const AuthScreen = preloadable(() => import('./AuthScreen').then((m) => ({ default: m.AuthScreen })))
const InviteScreen = lazy(() => import('./InviteScreen').then((m) => ({ default: m.InviteScreen })))
const ProjectInviteScreen = lazy(() => import('./ProjectInviteScreen').then((m) => ({ default: m.ProjectInviteScreen })))
const WorkspaceInviteScreen = lazy(() => import('./WorkspaceInviteScreen').then((m) => ({ default: m.WorkspaceInviteScreen })))
const DisplayScreen = lazy(() => import('./display/DisplayScreen').then((m) => ({ default: m.DisplayScreen })))

/**
 * The weak-connection fallback (#2296) for clients that wait before opening their local copy.
 */
const START_WAIT_MS = 2_000

type Phase =
  | { kind: 'loading' }
  | { kind: 'offline-unknown' }
  | { kind: 'anonymous'; status: AuthStatus }
  // `confirmed: false`: opened from the local copy while the first status read is still
  // unanswered (#2296). Sync waits until the answer or a failure confirms the account.
  // `true`: the server answered. Absent: the read failed, so the copy is open as offline.
  | { kind: 'ready'; user: User; confirmed?: boolean }
  // The owner's policy requires a second factor this account lacks (OpenSpec `mfa-totp`).
  | { kind: 'restricted'; user: User }

/**
 * Before a signed-in account's data is stored, adopted or pulled: a device whose
 * stored account differs from the one signing in clears its local copy (an
 * expired or revoked session left it in place), and the session's account is
 * remembered so the restore reseed refuses to run under a mismatch. Together they
 * keep one account's data off another on a shared device (client-data-safety).
 */
async function prepareAccount(id: string, current: () => boolean): Promise<void> {
  await clearIfDifferentAccount(id)
  if (!current()) return
  // Stamp the owner right after the clear, before any sync, so data pulled for
  // this account is never left under a null marker (client-data-safety).
  await setCurrentUserId(id)
  if (current()) setSyncAccount(id)
}

/** Server unreachable: trust the last known account so the app still opens offline. */
async function offlinePhase(cached = localStorage.getItem('opentodo.user')): Promise<Phase> {
  await loadEncryptionState().catch(() => undefined)
  return cached ? { kind: 'ready', user: JSON.parse(cached) as User } : { kind: 'offline-unknown' }
}

// Only a visible Android page opening local content. Action URLs, account links and hidden
// runs must still wait for the usual startup checks.
function androidStart(): boolean {
  return shell()?.platform === 'android' && shellVisible() && !has('background') && !location.hash
    && /^\/(?:inbox|today|upcoming|day\/\d{4}-\d{2}-\d{2}|(?:project|views|task)\/[\w-]+|habits(?:\/[\w-]+)?)?$/.test(location.pathname)
    && (!location.search || /^\?task=[\w-]+$/.test(location.search))
}

/** A cached profile alone is insufficient on a shared device. Fail closed if local checks fail. */
async function androidCopy(cached: string | null, loaded = false): Promise<Phase> {
  if (!cached) return { kind: 'offline-unknown' }
  const user = JSON.parse(cached) as User
  if (typeof user?.id !== 'string' || !user.id || user.id !== await currentUserId()) return { kind: 'offline-unknown' }
  if (localStorage.getItem('opentodo.user') !== cached) return { kind: 'offline-unknown' }
  if (!loaded && !readCachedMfa()?.restricted) {
    const enc = await loadEncryptionState()
    if (localStorage.getItem('opentodo.user') !== cached) return { kind: 'offline-unknown' }
    // Choosing the detail can read a task. Apply the same lock as the page first.
    if (!readCachedMfa()?.restricted && (!enc.enabled || (enc.unlocked && !enc.recordMissing))) {
      void preloadPhoneLink()?.catch(() => undefined)
    }
  }
  return { kind: readCachedMfa()?.restricted ? 'restricted' : 'ready', user }
}

/**
 * Race the first status read with the local copy. Android can verify its owner now.
 * Elsewhere keep the weak-network wait (#2296). Only the latest unanswered read can
 * open an unconfirmed copy, so sync and relay wait for the real answer or a failure.
 */
function readStatus(start: boolean, current: () => boolean, open: (p: Phase) => void) {
  const android = androidStart()
  const cached = start || android ? localStorage.getItem('opentodo.user') : null
  let answered = false
  const show = (p: Phase) => {
    if (!answered && current() && p.kind === 'ready') open({ ...p, confirmed: false })
  }
  let local: Promise<Phase> | undefined
  function readLocal(copy: Promise<Phase>) {
    local = copy.catch((): Phase => ({ kind: 'offline-unknown' }))
    void local.then(show)
  }
  let wait: ReturnType<typeof setTimeout> | undefined
  if (start && cached !== null) {
    if (android) readLocal(androidCopy(cached))
    else wait = setTimeout(() => { if (current()) readLocal(offlinePhase(cached)) }, START_WAIT_MS)
  }
  const status = api.authStatus().finally(() => {
    answered = true
    clearTimeout(wait)
    // Finish the local encryption read before adopting a server profile. A late local
    // snapshot must never overwrite that profile, even if the server answers first.
    return local
  }).catch(async () => {
    if (!current()) return null
    // A logout, change of owner or new restriction during the wait also applies offline.
    // Re-check the account before enabling sync without reloading the encryption state.
    const offline = android ? await androidCopy(cached, (await local)?.kind === 'ready') : await (local ?? offlinePhase())
    if (current()) open(offline)
    return null
  })
  return { status, wait }
}

// Re-read the auth status whenever a window event fires — and, where a library
// exposes its own subscription (onEnrolmentRequired), when that calls back —
// removing both on unmount.
function useRefreshOnEvent(event: string, refresh: () => void, subscribe?: (again: () => void) => () => void) {
  useEffect(() => {
    const again = () => void refresh()
    window.addEventListener(event, again)
    const off = subscribe?.(again)
    return () => {
      window.removeEventListener(event, again)
      off?.()
    }
  }, [event, refresh, subscribe])
}

// Cold start (task-list-presentation "Skeleton loading"): rows in the row's shape until the local database answers.
// On a phone that was signed in, with the bar and the tab bar in their places (shell-first-paint).
function ColdStart({ route }: { route: Route }) {
  return (
    <PhoneFrameSkeleton route={route} signedIn={localStorage.getItem('opentodo.user') !== null}>
      <div className="w-full max-w-[62rem] px-page-gutter pt-page-top pb-6 md:max-w-[64rem]"><Skeleton shape="row" count={8} label={t('Loading your tasks')} /></div>
    </PhoneFrameSkeleton>
  )
}

/** Local startup, server confirmation and later account refreshes share one sequence of reads. */
function useAccount() {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  // Shown on the sign-in screen after a password reset (OpenSpec `user-management`).
  const [signInNotice, setSignInNotice] = useState<string | undefined>(undefined)
  // The demo sandbox of this browser was deleted (OpenSpec `demo-sandboxes`).
  const [demoExpired, setDemoExpired] = useState(false)
  const reads = useRef<{ latest: number; wait?: ReturnType<typeof setTimeout>; needsAnswer?: boolean }>({ latest: 0 })
  const refresh = useCallback(async (start = false) => {
    const id = ++reads.current.latest
    const current = () => reads.current.latest === id
    // A failed change of account can only be resolved by a real answer, even on Retry.
    const request = reads.current.needsAnswer ? { status: api.authStatus(), wait: undefined } : readStatus(start, current, setPhase)
    reads.current.wait = request.wait ?? reads.current.wait
    try {
      const status = await request.status
      if (!status || !current()) return
      // A newer read during a change of account must not confirm the outgoing copy offline.
      reads.current.needsAnswer = true
      setDemo(status.demo)
      setHosted(status.hosted)
      setBranding(status.branding)
      rememberServerVersion(status.version)
      setOutgoingEmail(status.outgoingEmail?.enabled)
      if (status.authenticated && status.user) {
        await prepareAccount(status.user.id, current)
        if (!current()) return
        localStorage.setItem('opentodo.user', JSON.stringify(status.user))
        cacheMfa(status.mfa ?? null)
        // The key a later revocation proof is checked with (revoked-device-wipe D3).
        await rememberWipeKey(status).catch(() => undefined)
        if (!current()) return
        // End-to-end encryption (OpenSpec e2ee): learn the account mode before the
        // first sync, so a new device unlocks before anything is pulled.
        await adoptProfile(status.encryption, status.minClientVersion).catch(() => undefined)
        if (!current()) return
        void import('../lib/theme/instanceSync').then((m) => m.followInstanceThemes(status.themes?.version)) // theme-instance-default D3
        setServerRowClick(status.rowClick?.default) // click-default D2
        // Ask the browser not to evict the local copy (Safari drops unpersisted
        // storage after weeks without a visit); its answer changes nothing else.
        void requestPersistentStorage()
        setPhase({ kind: status.mfa?.restricted ? 'restricted' : 'ready', user: status.user, confirmed: true })
      } else {
        // The session was revoked on purpose and the server proved it with this
        // device's key: the local copy goes (revoked-device-wipe D4).
        const wiped = await wipeIfRevoked(status, wipeRevokedDevice)
        if (!current()) return
        if (wiped) setSignInNotice(t(REVOKED_NOTICE))
        const hadSession = localStorage.getItem('opentodo.user') !== null
        // A stored session that expired: the sign-in screen is fetched while the rest settles.
        if (hadSession) AuthScreen.preload().catch(() => undefined)
        localStorage.removeItem('opentodo.user')
        cacheMfa(null)
        // A demo sandbox that is gone takes its local copy with it (the sign-out path).
        const expired = await expireSandboxIfGone(status, hadSession, clearDeviceData)
        if (!current()) return
        if (expired) setDemoExpired(true)
        // The session ended because the server was restored from a backup in this tab.
        if (consumeRestored()) setSignInNotice(t(RESTORED_NOTICE))
        setPhase({ kind: 'anonymous', status })
      }
      reads.current.needsAnswer = false
    } catch {
      // Applying a real answer failed, e.g. clearing a different account. Keep sync stopped.
      if (current()) {
        reads.current.needsAnswer = true
        setPhase({ kind: 'offline-unknown' })
      }
    }
  }, [])

  useEffect(() => {
    void refresh(true)
    // No account on this device: the sign-in screen is fetched while the status is.
    if (localStorage.getItem('opentodo.user') === null) AuthScreen.preload().catch(() => undefined)
    const r = reads.current
    return () => { clearTimeout(r.wait); r.latest++ }
  }, [refresh])

  return { phase, refresh, signInNotice, setSignInNotice, demoExpired, setDemoExpired }
}

export function App() {
  const route = useRoute()
  const sync = useSyncStatus()
  const enc = useEncryption()
  const demo = useDemo()
  // A language change re-renders the whole tree from here (app-localization D3).
  useLanguageVersion()
  useTouchZoom() // keep the page viewport in step with this device's "Allow pinch zoom" setting (#1386)
  useTextScale() // and its root font size with this device's text size and the system's (#1414)

  const { phase, refresh, signInNotice, setSignInNotice, demoExpired, setDemoExpired } = useAccount()

  // A signed-out visit to a client's /oauth/authorize comes back here with the
  // address to return to (mcp-oauth D5). Followed only once the server says signed in:
  // from the local copy alone, an expired session would be sent back here in a loop.
  useOauthAuthorizeReturn(phase.kind === 'ready' && phase.confirmed === true)

  // A request refused with mfa_enrolment_required (policy changed while signed
  // in), or a click on the sync status, re-reads the status and shows the gate.
  useRefreshOnEvent(ENROLMENT_EVENT, refresh, onEnrolmentRequired)

  // Ownership moved (Settings → People → Users): re-read the profile so the role is current.
  useRefreshOnEvent(ACCOUNT_CHANGED_EVENT, refresh)

  // The server refused this device's session: show the signed-out screen. Local
  // data is left alone, as on any expired session or password change, unless
  // the status proves the session was revoked (revoked-device-wipe), and
  // signing out explicitly clears it.
  useEffect(() => {
    if (sync.state === 'unauthenticated' && phase.kind === 'ready') void refresh()
  }, [sync.state, phase.kind, refresh])

  // Sync runs while signed in, except on the screens that work without it. The
  // effect depends on that one boolean, so moving between lists does not start
  // a new exchange (client-sync-robustness).
  const syncWanted = phase.kind === 'ready' && phase.confirmed !== false && route.view !== 'invite' && route.view !== 'reset' && route.view !== 'verify' && route.view !== 'public'
  useEffect(() => {
    if (syncWanted) return startSync()
    stopSync()
    return holdSyncForAccount()
  }, [syncWanted])
  // The device relay answers AI connectors from the syncing tab while this
  // device is opted in and unlocked (mcp-device-relay).
  useEffect(() => (syncWanted ? startRelay() : undefined), [syncWanted])

  // Another tab signed out and cleared the local data: this one reloads to the sign-in screen.
  useEffect(() => onSignOutElsewhere(() => window.location.reload()), [])

  // A visitor who went to sign in from a project invite link or a theme link (possibly
  // through the identity provider, which returns to /) comes back to it (theme-library D3).
  useEffect(() => {
    if (phase.kind !== 'ready' || route.view === 'project-invite' || route.view === 'workspace-invite') return
    const token = takePendingInvite()
    if (token) navigate(token.startsWith('otw_') ? { view: 'workspace-invite', token } : { view: 'project-invite', token }, { replace: true }); else void followPendingThemeLink()
  }, [phase.kind, route.view])

  const logout = useSignOut(refresh)

  // ReauthHost answers `reauth_required` on any screen (OpenSpec `mfa-totp`).
  return (
    <AppearanceProvider>
      <LanguageProvider>
        <DateTimePrefsProvider>
          <ReauthHost />
          <UpdateBanner />
          <AndroidTaskPage id={route.view === 'task' ? route.id : undefined}>
            <RowPersonsProvider>{screen()}</RowPersonsProvider>
          </AndroidTaskPage>
        </DateTimePrefsProvider>
      </LanguageProvider>
    </AppearanceProvider>
  )

  // A sign-in or invite screen from its own chunk: the cold-start skeleton while it loads, and a chunk error stays in its boundary.
  function authScreen(node: ReactNode) {
    return <PanelBoundary><Suspense fallback={<ColdStart route={route} />}>{node}</Suspense></PanelBoundary>
  }

  // The screen for the current phase and route; ReauthHost above serves all of them.
  function screen() {
    // A public link (public-links) needs no account and never syncs: it renders
    // before the sign-in state is even known.
    if (route.view === 'public') return <Suspense fallback={null}><PublicListScreen token={route.token} /></Suspense>
    if (phase.kind === 'loading') return <ColdStart route={route} />
    if (route.view === 'reset') {
      return (
        <Suspense fallback={null}><ResetScreen
          token={route.token}
          user={phase.kind === 'ready' || phase.kind === 'restricted' ? phase.user : null}
          onDone={() => {
            setSignInNotice(t('Your password was changed. Sign in with the new one.'))
            navigate({ view: 'inbox' }, { replace: true })
            void refresh()
          }}
          onLogout={logout}
        /></Suspense>
      )
    }
    if (route.view === 'forgot') {
      const user = phase.kind === 'ready' || phase.kind === 'restricted' ? phase.user : null
      // Unknown while the server is unreachable: show the form, which says it needs a connection.
      return <Suspense fallback={null}><ForgotScreen enabled={phase.kind === 'anonymous' ? phase.status.outgoingEmail?.enabled === true : true} user={user} /></Suspense>
    }
    if (route.view === 'verify') {
      return (
        <Suspense fallback={null}><VerifyScreen
          token={route.token}
          user={phase.kind === 'ready' || phase.kind === 'restricted' ? phase.user : null}
          onDone={() => {
            navigate({ view: 'inbox' }, { replace: true })
            void refresh()
          }}
          onLogout={logout}
        /></Suspense>
      )
    }
    // Signed out, the sign-in screen shows first and the link's screen after it.
    if (route.view === 'confirm-email' && phase.kind === 'ready') {
      return <Suspense fallback={null}><ConfirmEmailScreen token={route.token} onDone={() => void refresh()} /></Suspense>
    }
    if (phase.kind === 'restricted' && route.view !== 'invite') {
      return <Suspense fallback={null}><EnrolmentGate user={phase.user} onEnrolled={() => void refresh()} onLogout={logout} /></Suspense>
    }
    if (route.view === 'invite') {
      // The invite link works for anonymous visitors, offline visitors (it waits for
      // the network) and signed-in users (who are asked to sign out first).
      return (
        authScreen(<InviteScreen
          token={route.token}
          user={phase.kind === 'ready' || phase.kind === 'restricted' ? phase.user : null}
          status={phase.kind === 'anonymous' ? phase.status : null}
          onAccepted={() => {
            navigate({ view: 'inbox' })
            void refresh()
          }}
          onLogout={logout}
        />)
      )
    }
    if (route.view === 'workspace-invite') {
      return authScreen(<WorkspaceInviteScreen token={route.token} user={phase.kind === 'ready' ? phase.user : null}
        status={phase.kind === 'anonymous' ? phase.status : null} onAuthenticated={() => void refresh()} />)
    }
    if (route.view === 'project-invite') {
      // Project invite links (OpenSpec `project-invite-links`) work signed in
      // (join) and signed out (sign in, or create an account when allowed).
      return (
        authScreen(<ProjectInviteScreen
          token={route.token}
          user={phase.kind === 'ready' ? phase.user : null}
          status={phase.kind === 'anonymous' ? phase.status : null}
          onAuthenticated={() => void refresh()}
          onLogout={logout}
        />)
      )
    }
    if (phase.kind === 'offline-unknown') {
      return (
        <Centered>
          <p className="font-medium">{t('OpenTodo can\'t reach the server.')}</p>
          <p className="text-body text-muted">{t('Sign in once while online; after that the app works offline.')}</p>
          <Button variant="primary" className="mt-4" onClick={() => void refresh()}>{t('Retry')}</Button>
        </Centered>
      )
    }
    if (phase.kind === 'anonymous' && phase.status.demo && demoExpired) {
      return <DemoExpiredScreen onStarted={() => { setDemoExpired(false); void refresh() }} />
    }
    if (phase.kind === 'anonymous') {
      // On /share the payload waits in memory; after sign-in the route is still /share.
      const notice = route.view === 'share' ? t('Sign in to add the shared page to OpenTodo. It is kept on this screen until then.') : signInNotice
      return authScreen(<AuthScreen status={phase.status} notice={notice} onAuthenticated={() => void refresh()} />)
    }
    // The server lost the key record of an encrypted account (encryption-state-integrity).
    if (enc.enabled && enc.recordMissing) {
      return <Suspense fallback={null}><RecordMissingScreen unlocked={enc.unlocked} onLogout={logout} /></Suspense>
    }
    // Encrypted account without the key on this device (OpenSpec e2ee, design D5).
    if (enc.enabled && !enc.unlocked) {
      return <Suspense fallback={null}><UnlockScreen onLogout={logout} /></Suspense>
    }
    if (route.view === 'share') {
      return <Suspense fallback={null}><ShareCapture /></Suspense>
    }
    if (route.view === 'display') {
      // Display mode (display-mode D3): the display replaces the shell; sync keeps
      // running (started above for every signed-in route), so it stays live.
      return <PanelBoundary><Suspense fallback={null}><DisplayScreen route={route} /></Suspense></PanelBoundary>
    }
    return (
      <>
        {enc.updateRequired && (
          <div role="alert" className="border-b border-warning bg-warning-soft px-4 py-2 text-body text-on-warning-soft">
            {t('A newer version of OpenTodo is required to read your data.')}{' '}<button className="underline" onClick={() => window.location.reload()}>{t('Reload to update')}</button>
          </div>
        )}
        {demo ? (
          // The banner takes its own row so the shell still fills the rest of the screen.
          <div className="flex h-full flex-col">
            <DemoBanner notice={sync.state === 'limited' ? t(DEMO_LIMIT_NOTICE) : undefined} />
            <div className="min-h-0 flex-1"><Shell key={phase.user.id} user={phase.user} onLogout={logout} /></div>
          </div>
        ) : (
          // Another account confirmed over the cached one starts anew: no open drawer, nothing of the old one in the app's own screens.
          <Shell key={phase.user.id} user={phase.user} onLogout={logout} />
        )}
        <RelayConfirm /><OAuthConsentHost /><AppBadgeSync /><ShellChannelGate key={`channel-${phase.user.id}`} />
      </>
    )
  }
}

/** The sandbox of this browser was deleted; the local copy is already gone (OpenSpec `demo-sandboxes`). */
export function DemoExpiredScreen({ onStarted }: { onStarted: () => void }) {
  const { busy, error, run } = useAction({ describe: sandboxErrorMessage })
  const start = () => run(async () => {
    await startSandbox()
    onStarted()
  })
  return (
    <Centered>
      <div data-testid="demo-expired" className="max-w-sm">
        <p className="font-medium">{t('Your demo sandbox has expired')}</p>
        <p className="mt-1 text-body text-muted">{t('Sandboxes are deleted after 2 hours of inactivity, a day after they were created, and every night. Its data is gone from the server and from this browser.')}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button variant="primary" disabled={busy} onClick={() => void start()}>{busy ? t('Please wait…') : t('Start a new sandbox')}</Button>
          <DemoWebsiteLink />
        </div>
        {error && <ErrorText size="body" className="mt-3">{error}</ErrorText>}
      </div>
    </Centered>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex h-full flex-col items-center justify-center p-6 text-center">{children}</div>
}
