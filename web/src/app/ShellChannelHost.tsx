// The web app's side of the version 2 channel while signed in (bridge-contract tasks 3.3):
// the `counts` view and the events `ready`, `locked`, `unlocked`, `navigated`,
// `server-upgraded` and `signed-out` (design D7, D8), and `theme` (native-kit D2). For the
// native frame (native-chrome-android D3): the `frame` event in, `chrome` and `frame-setting`
// out, `navigated` with depth, step and paint, and the intents `navigate`, `back`, `tab`,
// `open-drawer` and `open-quick-add`. Loaded lazily by ShellChannelGate, only in a shell
// that opens the channel.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ShellCounts, ShellFrame, ShellNavigate, ShellTabPress } from '../generated/bridge'
import { appearanceNow, effectiveSide, onAppearanceApplied, tabBarDestinations } from '../lib/appearance'
import { useUpdateReason } from '../lib/appUpdate'
import { useEncryption } from '../lib/e2ee'
import { useLiveTasks } from '../lib/liveTasks'
import { LIST_READY } from '../lib/perfMarks'
import { useUserPrefsRow } from '../lib/localData'
import { shell } from '../lib/shell'
import { openShellChannel, resetShellChannel, type ShellChannel } from '../lib/shellChannel'
import { shellTitlesEnabled } from '../lib/shellPublish'
import { nativeTheme, probeRoles } from '../lib/theme/nativeRoles'
import { frameActions, setFrameOut, setFrameState } from './nativeFrame'
import { routeDepth } from './pageTransition'
import { navigate, parseRoute, routePath, routeStep, useRoute } from './router'
import { shellCounts, useTabCounts } from './tabCounts'
import { useToday } from './useViews'

/** The `counts` view, live: null until the tasks are loaded. Re-read each minute for the next timed task. */
export function useShellCounts(): ShellCounts | null {
  const live = useLiveTasks()
  const tab = useTabCounts()
  const today = useToday()
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
  const order = tabBarDestinations(useUserPrefsRow()).join()
  const [titles, setTitles] = useState(false)
  useEffect(() => {
    let on = true
    void shellTitlesEnabled().then((v) => { if (on) setTitles(v) })
    return () => { on = false }
  }, [])
  const [minute, setMinute] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setMinute(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])
  return useMemo(
    () => (live === undefined ? null : shellCounts(tab, live, today, new Date(minute), { locked, titles: titles && !enc.enabled, tabs: order.split(',') as ShellCounts['tabs'], encrypted: enc.enabled })),
    [live, tab, today, minute, locked, titles, enc.enabled, order],
  )
}

// The lists a launch can open on: the frame's cold-start picture is one of them (native-chrome-android D5).
const LIST_VIEWS = new Set(['inbox', 'today', 'upcoming', 'someday', 'anytime', 'completed', 'assigned', 'project', 'label', 'place'])
const FIRST_LIST_WAIT_MS = 1000

const listReadyMarked = (): boolean => {
  try { return performance.getEntriesByName(LIST_READY).length > 0 } catch { return true }
}

/**
 * For the native frame, whether the list the app opened on has drawn its rows (LIST_READY), or
 * it opened elsewhere, or a second passed: `ready` waits for it, so the cold start's picture
 * never fades into a list with no rows yet (OnePlus 6 check, native-chrome-android D5).
 */
function useFirstListDrawn(framed: boolean, view: string): boolean {
  const [drawn, setDrawn] = useState(() => !framed || !LIST_VIEWS.has(view) || listReadyMarked())
  useEffect(() => {
    if (drawn) return
    const done = () => setDrawn(true)
    if (listReadyMarked()) return done()
    const timer = setTimeout(done, FIRST_LIST_WAIT_MS)
    let observer: PerformanceObserver | undefined
    try {
      observer = new PerformanceObserver((list) => { if (list.getEntriesByName(LIST_READY).length > 0) done() })
      observer.observe({ type: 'mark' })
    } catch {
      // No observer for marks: the timer.
    }
    return () => { clearTimeout(timer); observer?.disconnect() }
  }, [drawn])
  return drawn
}

export default function ShellChannelHost(): null {
  const counts = useShellCounts()
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
  const route = useRoute()
  const upgrade = useUpdateReason()
  const [channel, setChannel] = useState<ShellChannel | null>(null)
  const latest = useRef<{ value: ShellCounts | null; emits: Set<(d: Record<string, unknown>) => void> }>({ value: null, emits: new Set() })

  useEffect(() => {
    const ch = openShellChannel(shell())
    if (!ch) return
    const s = latest.current
    ch.view('counts', (emit) => {
      s.emits.add(emit)
      if (s.value) emit(s.value as unknown as Record<string, unknown>)
      return () => void s.emits.delete(emit)
    })
    const offFrame = frame(ch, shell()?.capabilities.includes('frame') ?? false)
    setChannel(ch)
    return () => {
      offFrame()
      // Unmounted with the signed-in app: sign-out, or another account.
      ch.event('signed-out')
      resetShellChannel()
    }
  }, [])

  useEffect(() => {
    const s = latest.current
    s.value = counts
    if (counts) for (const emit of s.emits) emit(counts as unknown as Record<string, unknown>)
  }, [counts])

  const listDrawn = useFirstListDrawn(shell()?.capabilities.includes('frame') ?? false, route.view)
  const loaded = counts !== null && listDrawn
  useEffect(() => {
    if (channel && loaded) channel.event('ready')
  }, [channel, loaded])

  // The theme after `ready`, then on every appearance the app applies, when anything in it changed.
  useEffect(() => {
    if (!channel || !loaded) return
    let sent = ''
    const send = () => {
      const now = appearanceNow()
      if (!now) return
      const { mode, density } = now.appearance
      const theme = nativeTheme({ themes: now.themes, mode, density: density ?? 'comfortable', shown: effectiveSide(mode), probe: (side) => probeRoles(side) })
      if (theme.id === sent) return
      sent = theme.id
      channel.event('theme', theme)
    }
    send()
    return onAppearanceApplied(send)
  }, [channel, loaded])

  const wasLocked = useRef(locked)
  useEffect(() => {
    if (!channel || wasLocked.current === locked) return
    wasLocked.current = locked
    channel.event(locked ? 'locked' : 'unlocked')
  }, [channel, locked])

  // An encrypted account's page titles can name its tasks: like the counts, they stay out (D1).
  const secret = useRef(enc.enabled)
  useLayoutEffect(() => { secret.current = enc.enabled })
  const path = routePath(route)
  useEffect(() => {
    if (!channel) return
    const step = routeStep()
    let frame = 0
    const send = (painted: boolean) => channel.event('navigated', { route: path, ...(document.title && !secret.current ? { title: document.title } : {}), canGoBack: history.length > 1, depth: routeDepth(parseRoute(path)), step, painted })
    // After the route's own effects set the title; then again once the page has drawn it (the frame's reveal, D1).
    const id = setTimeout(() => {
      send(false)
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => send(true)) })
    }, 0)
    return () => { clearTimeout(id); cancelAnimationFrame(frame) }
  }, [channel, path])

  useEffect(() => {
    if (channel && upgrade === 'release') channel.event('server-upgraded')
  }, [channel, upgrade])

  return null
}

const done = async () => ({ status: 'applied' as const })

/**
 * The native frame's side of the channel (native-chrome-android D3): its state in, the
 * tab bar's state and the setting out, and the requests that move the page. Returns the stop.
 */
export function frame(ch: ShellChannel, available: boolean): () => void {
  if (!available) return () => {}
  setFrameState({ available: true, setting: false, hosted: false, insetBottom: 0 })
  const off = ch.on('frame', (d) => {
    const f = d as unknown as ShellFrame | undefined
    if (f) setFrameState({ available: true, setting: f.setting === true, hosted: f.hosted === true, insetBottom: Math.max(0, f.insetBottom ?? 0) })
  })
  const offOut = setFrameOut({ chrome: (c) => ch.event('chrome', { ...c }), setting: (on) => ch.event('frame-setting', { on }) })
  // Only the frame decides where Back goes: one step back through the page's history (D3).
  ch.intent('back', async () => { history.back(); return done() })
  ch.intent('navigate', async (args) => { navigate(parseRoute((args as unknown as ShellNavigate).route)); return done() })
  const act = async (fn: (a: NonNullable<ReturnType<typeof frameActions>>) => void) => {
    const a = frameActions()
    if (!a) return { error: 'not-found' as const, message: 'no hosted chrome' }
    fn(a)
    return done()
  }
  ch.intent('tab', (args) => { const p = args as unknown as ShellTabPress; return act((a) => a.tab(p.tab, p.hold === true)) })
  ch.intent('open-drawer', () => act((a) => a.openDrawer()))
  ch.intent('open-quick-add', () => act((a) => a.openQuickAdd()))
  return () => {
    off()
    offOut()
    setFrameState({ available: false, setting: false, hosted: false, insetBottom: 0 })
  }
}
