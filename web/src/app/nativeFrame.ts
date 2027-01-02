// The native frame (native-chrome-android D3): in an app that draws the phone's tab bar,
// add button and Back itself, the web app is hosted inside it and leaves those out, as it
// leaves out its page transitions and edge swipe. This module is the flag and the few
// hand-offs between the shell's channel host (lazy) and the shell's chrome. In a browser
// nothing ever sets it, so nothing changes there.
import { useSyncExternalStore } from 'react'
import { resettable } from '../lib/moduleState'
import { has, shell } from '../lib/shell'
import type { ShellTab } from '../generated/bridge'

export interface FrameState {
  /** The app offers the frame (it lists `frame`), so Settings shows its switch. */
  available: boolean
  /** Native screens is on, on this device. */
  setting: boolean
  /** The frame draws the chrome now: on, and the window narrow enough. */
  hosted: boolean
  /** The room the native bar takes at the bottom of the page, in CSS pixels. */
  insetBottom: number
  /** The frame draws the sidebar beside the page (native-tablet-android D1): the page leaves out its own. */
  sidebar?: boolean
  /** The room the frame's tablet rail keeps over the page at its start and end edges, in CSS pixels (#3622). */
  insetStart?: number
  insetEnd?: number
}

const OFF: FrameState = { available: false, setting: false, hosted: false, insetBottom: 0 }
let state = OFF
const listeners = new Set<() => void>()

/** What the hosted chrome needs from the shell: set by the Shell while it is mounted. */
export interface FrameActions {
  /** A tab of the native bar, or a place of the person's bar (`item`, tab-bar-places D6), by its id. */
  tab(id: ShellTab | string, hold: boolean, text?: string): void
  openDrawer(): void
  openQuickAdd(): void
}
let actions: FrameActions | null = null
/** What the channel host sends: set by the host while the channel is open. */
let out: { chrome(c: FrameChrome): void; setting(on: boolean): void } | null = null

resettable('nativeFrame', () => { state = OFF; actions = null; out = null; listeners.clear() })

/** The Android app lays the page over its own screen a moment after the drawer opens (drawer-over-native), and answers `covered` with `frame`; the iPhone's does so at once. */
export function answersDrawer(): boolean {
  return has('frame-drawer') && shell()?.platform === 'android'
}

/** How long an opening drawer waits for the app's answer. */
const DRAWER_WAIT_MS = 150

/** The phone's drawer opened: it stays out until the app has answered, so its first frames are not lost under the app's screen. The return ends the wait. */
export function drawerWaits(): (() => void) | undefined {
  if (!state.hosted || state.sidebar || !answersDrawer()) return
  const root = document.documentElement
  const end = () => root.removeAttribute('data-drawer-waits')
  root.setAttribute('data-drawer-waits', '')
  const timer = setTimeout(end, DRAWER_WAIT_MS)
  return () => { clearTimeout(timer); end() }
}

/** The state now, outside React (settings search, tests). */
export function frameState(): FrameState {
  return state
}

/** Whether the page is hosted in the native frame now. */
export function isFramed(): boolean {
  return state.hosted
}

export function setFrameState(next: FrameState): void {
  if (next.available === state.available && next.setting === state.setting && next.hosted === state.hosted && next.insetBottom === state.insetBottom && !!next.sidebar === !!state.sidebar
    && (next.insetStart ?? 0) === (state.insetStart ?? 0) && (next.insetEnd ?? 0) === (state.insetEnd ?? 0)) return
  state = next
  for (const fn of listeners) fn()
}

export function useFrameState(): FrameState {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => void listeners.delete(fn) }, () => state, () => OFF)
}

export function setFrameActions(a: FrameActions | null): () => void {
  actions = a
  return () => { if (actions === a) actions = null }
}

export function frameActions(): FrameActions | null {
  return actions
}

export function setFrameOut(o: typeof out): () => void {
  out = o
  return () => { if (out === o) out = null }
}

/** What the frame's tab bar shows, by the web app's rules: the bar, minimised, the add button. */
/** `addTask`: the add button adds a task here, not a note (native-quick-add D4). */
/** `projects`: the bar ends with Projects and Search is in the page's header (calm-mobile D2). */
export interface FrameChrome { shown: boolean; minimised: boolean; add: boolean; addTask?: boolean; projects?: boolean }

/** Tells the frame what its bar shows now (sent while hosted only). */
export function reportChrome(c: FrameChrome): void {
  if (state.hosted) out?.chrome(c)
}

/** The person turned Native screens on or off in Settings. */
export function requestFrameSetting(on: boolean): void {
  out?.setting(on)
}
