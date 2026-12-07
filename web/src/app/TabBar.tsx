// The phone navigation (OpenSpec change ux-overhaul, app-shell "Phone navigation"):
// below 768 px a bottom tab bar with Inbox, Today and Upcoming in the user's
// destination order, then Search, and a floating add button that opens quick add as a
// bottom sheet; the drawer opens from the top bar's menu button (precision-phone D3).
// Both hide while a sheet is open and on the task page; tabs are 56 px tall (`TAB_HEIGHT`)
// and sit above the bottom safe area. While the list scrolls down the bar drops its
// labels to 40 px of icons and the button slides out (phone-v2 D6). The current tab
// is marked in the strong text tone, not the accent, as the sidebar marks its current
// page (precision-phone D3). The room the shell keeps under the content follows the
// bar's real height as it minimises and returns (`--tab-bar-h`, issue #1908).
import { Icon, type IconName } from '../ui'
import { forwardRef, useEffect, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { tabBarDestinations } from '../lib/appearance'
import { t, msg, translatedList } from '../lib/i18n'
import { useUserPrefsRow } from '../lib/localData'
import { playHaptic } from '../lib/haptics'
import { useOpenTasks } from '../lib/liveTasks'
import { logicalToday } from '../lib/dates'
import { fromStartEdge } from '../lib/direction'
import { beginSwipe, SWIPE } from './rowSwipe'
import { requestQuickAddSheet } from './QuickAddSheet'
import { nextTimedToday, useTabCounts } from './tabCounts'
import { openTaskPage } from './taskTrail'
import { navigate, type Route } from './router'
import { TAB_FRAME, TAB_HEIGHT, tabBarFrame } from './phoneFrame'
import { type FrameChrome, reportChrome, setFrameActions } from './nativeFrame'

/** The bar's height (a 56 px tab and its 4 px padding each side) and the 8 px it floats above the safe area. */
export const TAB_BAR_HEIGHT_REM = 4
const TAB_BAR_LIFT_REM = 0.5
/** The room under the content: from the bar's top to the screen's bottom as measured, the full bar until it is. */
export const TAB_BAR_ROOM = `var(--tab-bar-h, calc(${TAB_BAR_HEIGHT_REM + TAB_BAR_LIFT_REM}rem + var(--safe-bottom)))`

/**
 * Publishes the bar's height, safe area included, as `--tab-bar-h` on the root, frame
 * by frame while it minimises or returns, so rows stay visible up to its edge.
 */
function useTabBarRoom(bar: { current: HTMLElement | null }): void {
  useLayoutEffect(() => {
    const el = bar.current
    if (!el) return
    const root = document.documentElement.style
    // From the bar's top to the screen's bottom: the bar floats, so its own height leaves out the gap under it.
    // A bar that is not drawn (hidden from 48 rem up) takes no room: its box is empty, and its top of 0 would read as the whole screen.
    const publish = () => { const r = el.getBoundingClientRect(); root.setProperty('--tab-bar-h', r.height ? `${Math.max(0, innerHeight - r.top)}px` : '0px') }
    publish()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(publish) : null
    observer?.observe(el, { box: 'border-box' })
    return () => { observer?.disconnect(); root.removeProperty('--tab-bar-h') }
  }, [bar])
}

const TABS: { id: string; label: string; icon: IconName; route?: Route }[] = translatedList<{ id: string; label: string; icon: IconName; route?: Route }, 'label'>([
  { id: 'inbox', label: msg('Inbox'), icon: 'inbox', route: { view: 'inbox' } },
  { id: 'today', label: msg('Today'), icon: 'sun', route: { view: 'today' } },
  { id: 'upcoming', label: msg('Upcoming'), icon: 'calendar-days', route: { view: 'upcoming' } },
  { id: 'search', label: msg('Search'), icon: 'search' },
], 'label')
const TAB_BY_ID = Object.fromEntries(TABS.map((item) => [item.id, item]))

/** How long a press on a tab is held before it does the tab's hold (phone-delight D7). */
export const TAB_HOLD_MS = 450
/** Keep the start away from Android's system Back strip. */
const SIDEBAR_SWIPE_INSET = 32

/**
 * The hold of a tab (phone-delight D7): after TAB_HOLD_MS without the finger moving away it
 * plays a tick and runs `act`; the click that ends the press is then not the tab's tap.
 */
function useTabHold() {
  const held = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const origin = useRef({ x: 0, y: 0 })
  const cancel = () => clearTimeout(timer.current)
  return {
    held,
    cancel,
    props: (act: (() => void) | undefined) => act ? {
      onPointerDown: (e: ReactPointerEvent) => {
        held.current = false
        if (e.button !== 0) return
        cancel()
        origin.current = { x: e.clientX, y: e.clientY }
        timer.current = setTimeout(() => { held.current = true; playHaptic('tick'); act() }, TAB_HOLD_MS)
      },
      onPointerMove: (e: ReactPointerEvent) => {
        if (Math.abs(e.clientX - origin.current.x) >= SWIPE.lockX || Math.abs(e.clientY - origin.current.y) >= SWIPE.lockY) cancel()
      },
      onPointerUp: cancel, onPointerLeave: cancel, onPointerCancel: cancel,
      // The system's long-press menu would cover what the hold opens.
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    } : {},
  }
}

/**
 * A tab's name: at most two lines broken at spaces only (`break-keep` also for Chinese and Japanese),
 * balanced, with an ellipsis when a word does not fit. As wide as its tab and 0.75 px into the 2 px gap
 * on each side, so a name that just fits ("Demnächst", "Aujourd’hui", "Rechercher") is not cut by a
 * fraction of a pixel, and stays clear of the next tab's.
 */
const TAB_LABEL = 'w-[calc(100%+1.5px)] shrink-0 text-center whitespace-normal break-keep text-balance line-clamp-2 text-ellipsis leading-[1.1]'

/**
 * What each tab does (app-shell "Phone navigation"): a tap opens its list or Search, a hold
 * on Today opens the day's next timed task (else Today) and on Inbox opens the Inbox with
 * quick add. The web tab bar and the native frame's (native-chrome-android D4) share it.
 */
export function useTabActions(onSearch: () => void): { tap: (id: string) => void; holds: Record<string, (() => void) | undefined> } {
  const open = useOpenTasks()
  return {
    tap: (id) => { const route = TAB_BY_ID[id]?.route; if (route) navigate(route); else onSearch() },
    holds: {
      today: () => { const next = nextTimedToday(open, logicalToday(), new Date()); if (next) openTaskPage(next.id, { from: '/today', label: t('Today') }); else navigate({ view: 'today' }) },
      inbox: () => { navigate({ view: 'inbox' }); setTimeout(() => requestQuickAddSheet(), 0) },
    },
  }
}

export function TabBar({ route, onSearch, minimised = false, withAdd = false, sidebarSwipe }: {
  route: Route; onSearch: () => void; minimised?: boolean; withAdd?: boolean
  sidebarSwipe?: { open: () => void; ready: () => boolean }
}) {
  // Search is not a destination: it stays last, whatever order the three lists are in.
  const tabs = [...tabBarDestinations(useUserPrefsRow()).map((id) => TAB_BY_ID[id]), TAB_BY_ID.search]
  const nav = useRef<HTMLElement>(null)
  useTabBarRoom(nav)
  const counts = useTabCounts()
  const hold = useTabHold()
  const { tap: tapTab, holds } = useTabActions(onSearch)
  const stopSwipe = useRef<(() => void) | null>(null)
  useEffect(() => () => stopSwipe.current?.(), [])
  const startSidebarSwipe = (e: ReactPointerEvent<HTMLElement>) => {
    if (!sidebarSwipe || minimised || !e.isPrimary || e.pointerType !== 'touch' || fromStartEdge(e.clientX) < SIDEBAR_SWIPE_INSET) return
    const bar = e.currentTarget
    if (!bar.querySelector('[data-tab]')?.contains(e.target as Node)) return
    const ready = () => bar.isConnected && !bar.hasAttribute('data-minimised') && sidebarSwipe.ready()
    if (!ready()) return
    stopSwipe.current?.()
    stopSwipe.current = beginSwipe(e, {
      canStart: () => ready() && (!holds[tabs[0].id] || !hold.held.current),
      onLock: hold.cancel,
      onMove: () => {},
      onEnd: (action) => { if (action === 'right' && ready()) sidebarSwipe.open() },
    })
  }
  return (
    <>
    {/* The content fades into the page under the bar, so a row's text does not show through it (phone-calm D8). */}
    <div aria-hidden data-tab-fade className="pointer-events-none fixed inset-x-0 bottom-0 z-panel h-[calc(var(--tab-bar-h,5rem)+1.5rem)] bg-linear-to-t from-canvas via-canvas/80 to-transparent md:hidden" />
    <nav ref={nav} aria-label={t('Primary destinations')} data-tab-bar data-minimised={minimised || undefined} data-drag-id="bottom-tab-sidebar" onPointerDown={startSidebarSwipe}
      className={tabBarFrame(withAdd && !minimised)}>
      {tabs.map((item, i) => {
        const swipeStart = i === 0 && sidebarSwipe && !minimised
        const active = !!item.route && route.view === item.route.view
        const onClick = () => { if (hold.held.current) { hold.held.current = false; return } tapTab(item.id) }
        // The current tab's screen lists its tasks: no count there (phone-calm D8).
        const count = active ? 0 : item.id === 'inbox' ? counts.inbox : item.id === 'today' ? counts.today : 0
        return (
          <button key={item.id} type="button" onClick={onClick} {...hold.props(holds[item.id])} data-tab={item.id} data-focus-key={`tab-${item.id}`} aria-current={active ? 'page' : undefined}
            aria-haspopup={item.id === 'search' ? 'dialog' : undefined}
            className={`${TAB_FRAME} ${swipeStart ? 'relative touch-pan-y' : ''} text-hint transition-[min-height] duration-(--duration-ui) press-selected select-none [-webkit-touch-callout:none] ${minimised ? 'min-h-10' : TAB_HEIGHT} ${active ? 'bg-selected text-strong' : 'text-muted'}`}>
            {swipeStart && <span aria-hidden data-sidebar-swipe-handle className="pointer-events-none absolute inset-x-0 top-0.5 mx-auto h-0.5 w-4 rounded-full bg-muted" />}
            <span className="relative flex">
              <Icon name={item.icon} size="md" />
              {/* Open tasks there: one accent dot on the icon, never a filled count (state-fixes); the name says the number. */}
              {count > 0 && <span aria-hidden data-tab-count={count} data-dot className="absolute -top-0.5 -end-1 h-1.5 w-1.5 rounded-full bg-accent" />}
            </span>
            {/* Minimised, the word stays the tab's name for assistive technology. As wide as the tab: a name
                too long for it (a large text size, a long translation) wraps at a space to two lines, and a
                word too long for the tab ends in an ellipsis inside it. */}
            <span data-tab-label className={minimised ? 'sr-only' : TAB_LABEL}>{item.label}</span>
            {count > 0 && <span className="sr-only">{`, ${t('{n, plural, one {# task} other {# tasks}}', { n: count })}`}</span>}
          </button>
        )
      })}
    </nav>
    </>
  )
}

/** The floating add button above the tab bar; the sheet it opens is anchored to it. */
/** On the Notes page it starts a note (`note`, notes-home): the one add of that phone screen. */
export const AddButton = forwardRef<HTMLButtonElement, { onClick: () => void; open: boolean; away?: boolean; note?: boolean }>(function AddButton({ onClick, open, away = false, note = false }, ref) {
  return (
    <button ref={ref} type="button" onClick={onClick} aria-label={note ? t('New note') : t('Add task')} aria-haspopup={note ? undefined : 'dialog'} aria-expanded={note ? undefined : open} data-add-button data-focus-key="add-button"
      data-away={away || undefined} tabIndex={away ? -1 : undefined} aria-hidden={away || undefined}
      className={`fixed inset-e-[calc(0.75rem+var(--safe-end))] z-bar flex h-16 w-16 items-center justify-center rounded-full bg-accent text-on-accent shadow-3 press-accent-hover transition-transform duration-(--duration-ui) md:hidden ${away ? 'pointer-events-none translate-y-[calc(100%+6rem)]' : ''}`}
      style={{ bottom: `calc(${TAB_BAR_LIFT_REM}rem + var(--safe-bottom))` }}>
      <Icon name="plus" size="lg" />
    </button>
  )
})

/**
 * In the native frame (native-chrome-android D3, D4) the app draws the tab bar and the add
 * button: this hands it what the web ones do, reports the bar's minimising from the page's
 * scroll, and keeps the room the native bar takes under the last row (`--tab-bar-h`).
 */
export function FramedChrome({ onSearch, onDrawer, onQuickAdd, chrome, insetBottom }: { onSearch: () => void; onDrawer: () => void; onQuickAdd: () => void; chrome: FrameChrome; insetBottom: number }) {
  const { tap, holds } = useTabActions(onSearch)
  const latest = useRef({ tap, holds, onDrawer, onQuickAdd })
  latest.current = { tap, holds, onDrawer, onQuickAdd }
  useLayoutEffect(() => setFrameActions({
    tab: (id, hold) => { const l = latest.current; const act = hold ? l.holds[id] : undefined; if (act) act(); else l.tap(id) },
    openDrawer: () => latest.current.onDrawer(),
    openQuickAdd: () => latest.current.onQuickAdd(),
  }), [])
  const { shown, minimised, add } = chrome
  useLayoutEffect(() => { reportChrome({ shown, minimised, add }) }, [shown, minimised, add])
  // The room under the last row: the native bar's, where it is shown.
  useLayoutEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--tab-bar-h', `${shown ? insetBottom : 0}px`)
    return () => void root.removeProperty('--tab-bar-h')
  }, [shown, insetBottom])
  return null
}
