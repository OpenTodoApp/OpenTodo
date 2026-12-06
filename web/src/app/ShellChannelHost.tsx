// The web app's side of the version 2 channel while signed in (bridge-contract tasks 3.3):
// the `counts` view and the events `ready`, `locked`, `unlocked`, `navigated`,
// `server-upgraded` and `signed-out` (design D7, D8), and `theme` (native-kit D2). Loaded lazily by ShellChannelGate,
// only in a shell that opens the channel.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ShellCounts } from '../generated/bridge'
import { appearanceNow, effectiveSide, onAppearanceApplied } from '../lib/appearance'
import { useUpdateReason } from '../lib/appUpdate'
import { useEncryption } from '../lib/e2ee'
import { useLiveTasks } from '../lib/liveTasks'
import { shell } from '../lib/shell'
import { openShellChannel, resetShellChannel, type ShellChannel } from '../lib/shellChannel'
import { shellTitlesEnabled } from '../lib/shellPublish'
import { nativeTheme, probeRoles } from '../lib/theme/nativeRoles'
import { routePath, useRoute } from './router'
import { shellCounts, useTabCounts } from './tabCounts'
import { useToday } from './useViews'

/** The `counts` view, live: null until the tasks are loaded. Re-read each minute for the next timed task. */
export function useShellCounts(): ShellCounts | null {
  const live = useLiveTasks()
  const tab = useTabCounts()
  const today = useToday()
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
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
    () => (live === undefined ? null : shellCounts(tab, live, today, new Date(minute), { locked, titles: titles && !enc.enabled })),
    [live, tab, today, minute, locked, titles, enc.enabled],
  )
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
    setChannel(ch)
    return () => {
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

  const loaded = counts !== null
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

  const path = routePath(route)
  useEffect(() => {
    if (!channel) return
    // After the route's own effects set the title.
    const id = setTimeout(() => channel.event('navigated', { route: path, ...(document.title ? { title: document.title } : {}), canGoBack: history.length > 1 }), 0)
    return () => clearTimeout(id)
  }, [channel, path])

  useEffect(() => {
    if (channel && upgrade === 'release') channel.event('server-upgraded')
  }, [channel, upgrade])

  return null
}
