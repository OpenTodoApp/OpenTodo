// The web app's side of the version 2 channel while signed in (bridge-contract tasks 3.3):
// the `counts` view and the events `ready`, `locked`, `unlocked`, `navigated`,
// `server-upgraded` and `signed-out` (design D7, D8), and `theme` (native-kit D2). For the
// native frame (native-chrome-android D3): the `frame` event in, `chrome` and `frame-setting`
// out, `navigated` with depth, step and paint, and the intents `navigate`, `back`, `tab`,
// `open-drawer` and `open-quick-add`. For the native Today (native-today-android D1, D2): the
// `today` view, while a surface subscribes, and the `task` and `undo` intents. Loaded lazily
// by ShellChannelGate, only in a shell that opens the channel.
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ShellCounts, ShellFindQuery, ShellFrame, ShellListView, ShellNavigate, ShellQuickAdd, ShellQuickAddLine, ShellSearchResults, ShellBarIcon, ShellBarPress, ShellShortcut, ShellSidebarView, ShellTabPress, ShellProjectIntent, ShellTaskIntent, ShellTaskPage, ShellTaskSheet, ShellUndo } from '../generated/bridge'
import { lazy } from '../lib/lazy'
import { quickScheduleUndoable } from './undoable'
import { appearanceNow, effectiveSide, onAppearanceApplied, tabBarDestinations } from '../lib/appearance'
import { useUpdateReason } from '../lib/appUpdate'
import { encryptionSnapshot, useEncryption } from '../lib/e2ee'
import { useLiveTasks } from '../lib/liveTasks'
import type { Task } from '../lib/types'
import type { ProjectViewMode } from '../lib/sections'
import { toggleCollapsed } from './task-list/collapsedRows'
import { useProjectLayoutRead } from '../lib/liveData'
import { requestRowMenu, requestRowPicker, requestSelect, useFrameDrawer, useListCovered } from '../lib/surfaceRequests'
import type { TodayFeed } from './surfaces/TodayViewHost'
import type { ListFeed } from './surfaces/ListViewHost'
import type { SidebarFeed } from './surfaces/SidebarViewHost'
import type { QuickAddFeed } from './surfaces/QuickAddHost'
import type { TaskSheetFeed } from './surfaces/TaskSheetHost'
import type { SearchFeed } from './surfaces/SearchHost'
import type { TaskPageFeed } from './surfaces/TaskPageHost'
import { isNativeProjects } from './surfaces/projectsRoute'
import { findTasks } from './surfaces/findQuery'
import { switchWorkspace, workspaceOfSwitchPath } from './workspaceNav'
import { useOverlayDepth } from '../ui'
import { logWinRequest } from './signals'
import { syncNow, syncStarted } from '../lib/sync'
import { LIST_READY } from '../lib/perfMarks'
import { useProjects, useUserPrefsRow, useWorkspaceState } from '../lib/localData'
import { has, shell } from '../lib/shell'
import { pendingCompleteLink } from '../lib/shellActions'
import { openShellChannel, resetShellChannel, type ShellChannel } from '../lib/shellChannel'
import { shellTitlesEnabled } from '../lib/shellPublish'
import { nativeTheme, probeRoles } from '../lib/theme/nativeRoles'
import { readPriorityCircleStyle } from '../lib/priorityCircleStyle'
import { TEXT_SCALE, useTextSize } from '../lib/textSize'
import { answersDrawer, frameActions, setFrameOut, setFrameState } from './nativeFrame'
import { routeDepth } from './pageTransition'
import { navigate, parseRoute, routePath, routeStep, useRoute, type Route } from './router'
import { openTaskPage } from './taskTrail'
import { shellCounts, useTabCounts } from './tabCounts'
import { currentPlace, genericPlaceName, useTabBarPlaces } from './tabBarPlaces'
import { placesChosen } from '../lib/tabBar'
import { useToday } from './useViews'
import { launchOpens, launchPending, launchRoute } from './startView'
import { runShortcut } from './shortcuts/dispatch'

/** The `counts` view, live: null until the tasks are loaded. Re-read each minute for the next timed task. */
export function useShellCounts(): ShellCounts | null {
  const live = useLiveTasks()
  const tab = useTabCounts()
  const today = useToday()
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
  const row = useUserPrefsRow()
  const order = tabBarDestinations(row).join()
  // Combined places must also reach frames that would otherwise use their built-in bar.
  const places = useTabBarPlaces()
  const sendBar = !!useWorkspaceState().all || placesChosen(row)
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
    () => {
      if (live === undefined) return null
      const counts = shellCounts(tab, live, today, new Date(minute), { locked, titles: titles && !enc.enabled, tabs: order.split(',') as ShellCounts['tabs'], encrypted: enc.enabled })
      // A view's or a project's name can say what the account holds: an encrypted account sends the generic one (D1).
      return sendBar ? { ...counts, bar: places.map((p) => ({ id: p.id, icon: barIcon(p.id), name: enc.enabled && p.id.includes(':') ? genericPlaceName(p.id) : p.label })) } : counts
    },
    [live, tab, today, minute, locked, titles, enc.enabled, order, sendBar, places],
  )
}

/** The native icon of a place (tab-bar-places D5). */
function barIcon(id: string): ShellBarIcon {
  // Nearby (nearby-tasks D4) and Search (#3763) have no native icon of their own yet: the frames draw a saved view's.
  return id.startsWith('view:') || id === 'nearby' || id === 'search' ? 'view' : id.startsWith('project:') ? 'project' : id as ShellBarIcon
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

const TodayViewHost = lazy(() => import('./surfaces/TodayViewHost'))
const ListViewHost = lazy(() => import('./surfaces/ListViewHost'))
const QuickAddHost = lazy(() => import('./surfaces/QuickAddHost'))
const SidebarViewHost = lazy(() => import('./surfaces/SidebarViewHost'))
const TaskSheetHost = lazy(() => import('./surfaces/TaskSheetHost'))
const SearchHost = lazy(() => import('./surfaces/SearchHost'))
const TaskPageHost = lazy(() => import('./surfaces/TaskPageHost'))
const NO_TASKS: readonly Task[] = []

/** A project's layout from a native list's menu (native-lists-polish D5), saved as the web menu saves it. */
function saveLayout(path: string, layout: string): boolean {
  const r = parseRoute(path)
  if (r.view !== 'project' || !['list', 'board', 'timeline', 'calendar'].includes(layout)) return false
  void import('../lib/sections').then((m) => m.saveViewMode(r.id, layout as ProjectViewMode))
  return true
}

/** A web sheet over the native screen (native-today-android D3, D5): the row's date sheet, or the web list's selection. */
function openSheet(sheet: NonNullable<ShellTaskIntent['sheet']>, ids: readonly string[], view?: string) {
  if (sheet === 'date' && ids.length === 1) void import('./task-list/RowSwipe').then((m) => m.openRowSchedule(ids[0]))
  else if (sheet === 'select' && view) requestSelect(view, ids)
  else if (sheet === 'win') logWinRequest.request('today')
  // The row's project picker, over the list (native-lists-android D4).
  else if ((sheet === 'move' || sheet === 'labels' || sheet === 'edit-title') && ids.length === 1) requestRowPicker(ids[0], sheet)
  else if (sheet === 'priority' && ids.length === 1) void import('./task-list/RowSwipe').then((m) => m.openRowPriority(ids[0]))
  // The web list's display panel, as its phone menu opens it (native-lists-polish D5).
  else if (sheet === 'display') void import('./views/DisplayPanel').then((m) => m.requestDisplayOptions())
}

/**
 * Tells the shell when the page shows something over its list (native-today-android D5): an
 * overlay of the stack (a sheet, a dialog, a menu, the drawer) or a list selecting or editing a row. A
 * native screen standing in for the list steps aside meanwhile, except behind the phone drawer
 * alone (#3642): then `drawer` is true and the page draws only the drawer, over a clear background.
 */
function CoveredReport({ channel }: { channel: ShellChannel }) {
  const depth = useOverlayDepth()
  const listCovered = useListCovered()
  const typing = useTypingInList()
  const frameDrawer = useFrameDrawer()
  const covered = depth > 0 || listCovered || typing
  const drawer = covered && frameDrawer && has('frame-drawer') && depth === 1 && !listCovered && !typing
  const sent = useRef({ covered: false, drawer: false })
  useEffect(() => {
    if (covered === sent.current.covered && drawer === sent.current.drawer) return
    // Uncovered a moment later: a menu that closes into a field (Rename, Add a section) keeps the page shown (native-list-menus D3).
    const send = () => {
      sent.current = { covered, drawer }
      channel.event('covered', drawer ? { covered, drawer } : { covered })
      // The Android app first takes a picture of a screen the page draws itself: its answer comes below.
      if (!drawer || !answersDrawer()) clearDrawn(drawer)
    }
    if (covered) return send()
    const id = setTimeout(send, UNCOVER_MS)
    return () => clearTimeout(id)
  }, [channel, covered, drawer])
  useEffect(() => channel.on('frame', () => {
    if (!sent.current.drawer || !answersDrawer()) return
    clearDrawn(true)
    document.documentElement.removeAttribute('data-drawer-waits')
  }), [channel])
  // The page turned under the open drawer: the app's picture of it no longer fits, so it draws itself again.
  useEffect(() => {
    let width = innerWidth
    const turned = () => { if (innerWidth !== width) { width = innerWidth; if (answersDrawer()) clearDrawn(false) } }
    addEventListener('resize', turned)
    return () => removeEventListener('resize', turned)
  }, [])
  useEffect(() => () => clearDrawn(false), [])
  return null
}

/** The page draws only the drawer (#3642), until a moment after the shell was told otherwise, so the native list is back in front first. */
function clearDrawn(on: boolean): void {
  const root = document.documentElement
  if (on) return void root.setAttribute('data-frame-drawer', '')
  if (!root.hasAttribute('data-frame-drawer')) return
  // The drawer may be back before the second frame: then the attribute is its again, and stays.
  root.setAttribute('data-frame-drawer', 'ends')
  requestAnimationFrame(() => requestAnimationFrame(() => { if (root.getAttribute('data-frame-drawer') === 'ends') root.removeAttribute('data-frame-drawer') }))
}

/** How long the page waits before it says it is uncovered. */
const UNCOVER_MS = 150

/** A field of the list page (not of an overlay) that the person types in: a project's or a section's name, a new section, a project's note. */
function isListField(el: Element | null): boolean {
  if (!(el instanceof HTMLElement) || !el.closest('[data-phone-screen="list"], [data-page-body]')) return false
  if (el instanceof HTMLTextAreaElement || el.isContentEditable) return true
  return el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(el.type)
}

/**
 * Whether the person is typing in a field of the list page (native-list-menus D3): a menu's
 * Rename or Add a section opens a field in the web list, which a native list must step aside for.
 */
function useTypingInList(): boolean {
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    const read = () => setTyping(isListField(document.activeElement))
    // Focus moves after focusout: read once it has landed.
    const later = () => setTimeout(read, 0)
    document.addEventListener('focusin', read)
    document.addEventListener('focusout', later)
    read()
    return () => { document.removeEventListener('focusin', read); document.removeEventListener('focusout', later) }
  }, [])
  return typing
}

export default function ShellChannelHost() {
  const counts = useShellCounts()
  const enc = useEncryption()
  const locked = enc.enabled && !enc.unlocked
  const route = useRoute()
  const upgrade = useUpdateReason()
  const [channel, setChannel] = useState<ShellChannel | null>(null)
  const latest = useRef<{ value: ShellCounts | null; emits: Set<(d: Record<string, unknown>) => void> }>({ value: null, emits: new Set() })

  // The `today` view's feed: its subscribers, the last view and the day order (TodayViewHost).
  const [today] = useState<TodayFeed>(() => ({ emits: new Set(), last: null, dayOrder: NO_TASKS, fold: () => false, step: async () => null, move: async () => undefined }))
  const [todayWanted, setTodayWanted] = useState(false)
  // The `list` view's feeds, one per route (native-lists-android D1): a ListViewHost per route while it has subscribers.
  const [lists] = useState(() => new Map<string, ListFeed>())
  const [listRoutes, setListRoutes] = useState<readonly string[]>([])
  // The native quick-add sheet's engine (native-quick-add D1): mounted at its first question and kept.
  const [quickAdd] = useState<QuickAddFeed>(() => ({ engine: null, waiting: [] }))
  const [quickAddWanted, setQuickAddWanted] = useState(false)
  // The tablet's native sidebar (native-tablet-android D2): a SidebarViewHost while it has subscribers.
  const [sidebar] = useState<SidebarFeed>(() => ({ emits: new Set(), last: null, fold: () => false }))
  const [sidebarWanted, setSidebarWanted] = useState(false)
  // The iPhone's quick task sheets (native-task-sheet D1): a TaskSheetHost while one is open.
  const [taskSheets] = useState<TaskSheetFeed>(() => ({ subs: new Set(), added: () => {} }))
  const [taskSheetWanted, setTaskSheetWanted] = useState(false)
  const [searches, searchWanted, setSearchWanted] = useSearchFeed()
  // The iPhone's native task pages (native-task-page D1): a TaskPageHost while one is open.
  const [taskPages] = useState<TaskPageFeed>(() => ({ subs: new Set(), changed: () => {} }))
  const [taskPageWanted, setTaskPageWanted] = useState(false)
  const live = useLiveTasks()
  const liveRef = useRef(live)
  liveRef.current = live
  const projects = useProjects()
  const projectsRef = useRef(projects)
  projectsRef.current = projects

  useEffect(() => {
    const ch = openShellChannel(shell())
    if (!ch) return
    ch.view('today', (emit) => {
      const send = emit as unknown as (view: ShellListView) => void
      today.emits.add(send)
      if (today.last) send(today.last)
      setTodayWanted(true)
      return () => {
        today.emits.delete(send)
        if (today.emits.size === 0) setTodayWanted(false)
      }
    })
    ch.view('list', (emit, args) => {
      const route = typeof args?.route === 'string' ? args.route : ''
      const send = emit as unknown as (view: ShellListView) => void
      let feed = lists.get(route)
      if (!feed) { feed = { emits: new Set(), last: null, fold: () => false, reorder: async () => null, step: async () => null, gather: async () => null }; lists.set(route, feed) }
      const f = feed
      f.emits.add(send)
      if (f.last) send(f.last)
      setListRoutes([...lists.keys()])
      return () => {
        f.emits.delete(send)
        if (f.emits.size === 0 && lists.get(route) === f) { lists.delete(route); setListRoutes([...lists.keys()]) }
      }
    })
    ch.view('sidebar', (emit) => {
      const send = emit as unknown as (view: ShellSidebarView) => void
      sidebar.emits.add(send)
      if (sidebar.last) send(sidebar.last)
      setSidebarWanted(true)
      return () => {
        sidebar.emits.delete(send)
        if (sidebar.emits.size === 0) setSidebarWanted(false)
      }
    })
    // One answer per line, at once when the engine is there (a query: no subscription is kept).
    ch.view('quick-add', (emit, args) => {
      let live = true
      const line = args as unknown as ShellQuickAddLine
      const answer = () => { if (live && quickAdd.engine) emit(quickAdd.engine.preview(line) as unknown as Record<string, unknown>) }
      if (quickAdd.engine) answer()
      else { quickAdd.waiting.push(answer); setQuickAddWanted(true) }
      return () => { live = false }
    })
    serveTaskSheets(ch, taskSheets, setTaskSheetWanted)
    serveTaskPages(ch, taskPages, setTaskPageWanted)
    serveSearch(ch, searches, setSearchWanted)
    // The native Projects tab's actions (native-projects D2, D3).
    ch.intent('project', (args) => import('./surfaces/projectIntent').then((m) => m.runProjectIntent(args as unknown as ShellProjectIntent)))
    // Siri's task intents (app-intents-engine D1): the open tasks a query names, from the local rows, at once.
    ch.view('find', (emit, args) => {
      const enc = encryptionSnapshot()
      emit(findTasks((args ?? {}) as ShellFindQuery, liveRef.current ?? NO_TASKS, projectsRef.current, enc.enabled && !enc.unlocked) as unknown as Record<string, unknown>)
      return () => {}
    })
    ch.intent('quick-add-preset', (args) => import('../lib/shellQuickAddPreset').then((m) => m.preparePresetPath(args?.path)))
    ch.intent('quick-add', async (args) => {
      if (!quickAdd.engine) {
        setQuickAddWanted(true)
        await new Promise<void>((resolve) => quickAdd.waiting.push(resolve))
      }
      return quickAdd.engine!.add(args as unknown as ShellQuickAdd)
    })
    const fold = (route: string | undefined, section: string, open: boolean) => (route === undefined ? today : route === 'sidebar' ? sidebar : lists.get(route))?.fold(section, open) ?? false
    const reorder = (route: string, id: string, above?: string, below?: string, section?: string) => lists.get(route)?.reorder(id, above, below, section) ?? Promise.resolve(null)
    const gather = (route: string, ids: readonly string[], above?: string, below?: string, section?: string) => lists.get(route)?.gather(ids, above, below, section) ?? Promise.resolve(null)
    const step = (route: string | undefined, id: string, by: -1 | 1) => (route === undefined ? today : lists.get(route))?.step(id, by) ?? Promise.resolve(null)
    const ctx = { tasks: () => liveRef.current ?? NO_TASKS, dayOrder: () => today.dayOrder, reorder, gather, step, quickSchedule: quickScheduleUndoable, todayMove: (...a: Parameters<TodayFeed['move']>) => today.move(...a), rowMenu: (id: string) => requestRowMenu(id), openSheet, openPage: (path: string) => navigate(parseRoute(path)), fold, foldRow: (id: string, open: boolean) => toggleCollapsed(id, !open), layout: saveLayout }
    ch.intent('task', (args) => import('../lib/intents/tasks').then((m) => m.runTaskIntent(args as unknown as ShellTaskIntent, ctx)))
    ch.intent('undo', (args) => import('../lib/intents/tasks').then((m) => m.runUndo(args as unknown as ShellUndo)))
    // A native list's pull (native-today-android): the sync the web list's pull runs; the answer once it ends.
    ch.intent('sync', async () => {
      if (!syncStarted()) return { status: 'queued' }
      await syncNow()
      return { status: navigator.onLine === false ? 'queued' : 'applied' }
    })
    // A key command of the shell (the iPad's shortcut overlay, tablet-shells D1): the page's own shortcut by its registry id.
    ch.intent('shortcut', async (args) => runShortcut((args as unknown as ShellShortcut).id) ? { status: 'applied' as const } : { error: 'not-found' as const, message: 'no such shortcut here' })
    const s = latest.current
    ch.view('counts', (emit) => {
      s.emits.add(emit)
      if (s.value) emit(s.value as unknown as Record<string, unknown>)
      return () => void s.emits.delete(emit)
    })
    const offFrame = frame(ch, shell()?.capabilities.includes('frame') ?? false)
    // A page the web view kept and shows again (Back from another origin's sign-in page) would never
    // say `ready` or `chrome` to the app, which forgot the old page, so every tap would wait: it loads anew (#4198).
    const restored = (e: PageTransitionEvent) => { if (e.persisted) location.reload() }
    window.addEventListener('pageshow', restored)
    setChannel(ch)
    return () => {
      window.removeEventListener('pageshow', restored)
      offFrame()
      // Unmounted with the signed-in app: sign-out, or another account.
      ch.event('signed-out')
      resetShellChannel()
    }
  }, [today, lists, quickAdd, sidebar, taskSheets, taskPages, searches, setSearchWanted])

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

  // The theme after `ready`, then on every appearance the app applies and every text size this
  // device picks, when anything in it changed. Default leaves the native screens on the system's size.
  const textSize = useTextSize()
  // Priority circles (#4109): the native rows fill P1 and P2 unless Settings says Outline.
  const priorityOutline = readPriorityCircleStyle(useUserPrefsRow()) === 'outline'
  useEffect(() => {
    if (!channel || !loaded) return
    let sent = ''
    const send = () => {
      const now = appearanceNow()
      if (!now) return
      const { mode, density } = now.appearance
      const textScale = textSize === 'default' ? undefined : TEXT_SCALE[textSize]
      const theme = nativeTheme({ themes: now.themes, mode, density: density ?? 'comfortable', shown: effectiveSide(mode), probe: (side) => probeRoles(side), textScale, priorityOutline })
      if (theme.id === sent) return
      sent = theme.id
      channel.event('theme', theme)
    }
    send()
    return onAppearanceApplied(send)
  }, [channel, loaded, textSize, priorityOutline])

  const wasLocked = useRef(locked)
  useEffect(() => {
    if (!channel || wasLocked.current === locked) return
    wasLocked.current = locked
    channel.event(locked ? 'locked' : 'unlocked')
  }, [channel, locked])

  // An encrypted account's page titles can name its tasks: like the counts, they stay out (D1).
  const secret = useRef(enc.enabled)
  useLayoutEffect(() => { secret.current = enc.enabled })
  // A workspace switch can change which place is current without changing the address.
  const item = currentPlace(useTabBarPlaces(), route)
  const lastSent = useRef<string | null>(null)
  const path = routePath(route)
  // The route is a list the `list` view draws (native-lists-android D5): a project only in its List layout.
  // A project's `navigated` waits for its layout, so a board never says it is a list for a moment.
  const projectId = route.view === 'project' ? route.id : null
  const layout = useProjectLayoutRead(projectId)
  const layoutKnown = !projectId || layout?.projectId === projectId
  const isList = isNativeProjects(route) || route.view === 'inbox' || route.view === 'upcoming' || route.view === 'label' || (!!projectId && layoutKnown && (layout?.mode === 'list' || (layout?.mode === 'board' && has('board-native'))))
  // What a launch opens, asked again at each route (a start view changed in Settings is seen at the next one).
  const launch = useRef<string | 'last' | null>(null)
  // The route's last `navigated`, sent again when the answer comes after it and changes the flag
  // (a start view just changed: the page would otherwise be kept, or not, on the old one's word).
  const resend = useRef<{ launch: boolean | undefined; send: () => void } | null>(null)
  useEffect(() => {
    let live = true
    void launchRoute().then((l) => {
      if (!live) return
      launch.current = l
      const last = resend.current
      if (last && last.launch !== launchOpens(path, l)) last.send()
    }, () => {})
    return () => { live = false }
  }, [path])
  useEffect(() => {
    if (!channel || !layoutKnown) return
    const step = lastSent.current === path ? 'replace' : routeStep()
    let frame = 0
    const send = (painted: boolean) => {
      const opens = launchOpens(path, launch.current)
      resend.current = painted ? { launch: opens, send: () => send(true) } : null
      lastSent.current = path
      channel.event('navigated', { route: path, ...(document.title && !secret.current ? { title: document.title } : {}), canGoBack: history.length > 1, depth: routeDepth(parseRoute(path)), step, painted, ...withLaunch(opens), ...(isList ? { list: true } : {}), ...(item ? { barItem: item } : {}) })
    }
    let live = true
    const go = () => {
      send(false)
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => send(true)) })
    }
    // After the route's own effects set the title; then again once the page has drawn it (the frame's reveal, D1).
    // At the root while the launch's start view resolves, the Inbox shown is not the launch's screen: the
    // frame hears of it only if it stays (a cold start on the last list kept its picture, native-lists-android 3.2).
    const id = setTimeout(() => {
      const wait = location.pathname === '/' ? launchPending() : null
      if (wait) void wait.then(() => { if (live && location.pathname === '/') go() }, () => { if (live) go() })
      else go()
    }, 0)
    return () => { live = false; clearTimeout(id); cancelAnimationFrame(frame); resend.current = null }
  }, [channel, path, isList, layoutKnown, item])

  useEffect(() => {
    if (channel && upgrade === 'release') channel.event('server-upgraded')
  }, [channel, upgrade])

  return (
    <>
      {channel && <CoveredReport channel={channel} />}
      {todayWanted && <Suspense fallback={null}><TodayViewHost feed={today} /></Suspense>}
      {quickAddWanted && <Suspense fallback={null}><QuickAddHost feed={quickAdd} /></Suspense>}
      {sidebarWanted && <Suspense fallback={null}><SidebarViewHost feed={sidebar} /></Suspense>}
      {taskSheetWanted && <Suspense fallback={null}><TaskSheetHost feed={taskSheets} /></Suspense>}
      {searchWanted && <Suspense fallback={null}><SearchHost feed={searches} /></Suspense>}
      {taskPageWanted && <Suspense fallback={null}><TaskPageHost feed={taskPages} /></Suspense>}
      {listRoutes.map((r) => { const feed = lists.get(r); return feed && <Suspense key={r} fallback={null}><ListViewHost route={r} feed={feed} /></Suspense> })}
    </>
  )
}

/** The `task-page` view (native-task-page D1): one subscriber per open page, a TaskPageHost while any is. */
/** The iPhone's quick task sheets (native-task-sheet D1), and whether a TaskSheetHost answers them. */
function serveTaskSheets(ch: ShellChannel, feed: TaskSheetFeed, wanted: (on: boolean) => void): void {
  ch.view('task-sheet', (emit, args, fail) => {
    const sub = { id: typeof args?.id === 'string' ? args.id : '', emit: emit as unknown as (view: ShellTaskSheet) => void, fail: fail ?? (() => {}) }
    feed.subs.add(sub)
    wanted(true)
    feed.added()
    return () => {
      feed.subs.delete(sub)
      if (feed.subs.size === 0) wanted(false)
    }
  })
}

function serveTaskPages(ch: ShellChannel, feed: TaskPageFeed, wanted: (on: boolean) => void): void {
  ch.view('task-page', (emit, args, fail) => {
    const sub = { id: typeof args?.id === 'string' ? args.id : '', emit: emit as unknown as (view: ShellTaskPage) => void, fail: fail ?? (() => {}) }
    feed.subs.add(sub)
    wanted(true)
    feed.changed()
    return () => {
      feed.subs.delete(sub)
      feed.changed()
      if (feed.subs.size === 0) wanted(false)
    }
  })
}

/** The iPhone's native search's questions (native-search D1), and whether a SearchHost answers them. */
function useSearchFeed(): [SearchFeed, boolean, (on: boolean) => void] {
  const [feed] = useState<SearchFeed>(() => ({ subs: new Set(), added: () => {} }))
  const [wanted, setWanted] = useState(false)
  return [feed, wanted, setWanted]
}

/** The iPhone's native search (native-search D1): a SearchHost while a question is open. */
function serveSearch(ch: ShellChannel, feed: SearchFeed, wanted: (on: boolean) => void): void {
  ch.view('search', (emit, args) => {
    const sub = { text: typeof args?.text === 'string' ? args.text : '', emit: emit as unknown as (view: ShellSearchResults) => void }
    feed.subs.add(sub)
    wanted(true)
    feed.added()
    return () => {
      feed.subs.delete(sub)
      if (feed.subs.size === 0) wanted(false)
    }
  })
}

/**
 * Opens a route a native list, sidebar or tile asked for. A task opens as it does from the web
 * list under the native one, which it remembers, so its Back returns there (task-back-returns D1).
 */
function openRoute(route: Route, replace: boolean): void {
  // A second link can reuse the page while an earlier NFC question is still open.
  if (route.view === 'task') pendingCompleteLink.set(null)
  const overTask = parseRoute(location.pathname).view === 'task'
  if (route.view === 'task' && !route.asTask && replace === overTask) openTaskPage(route.id, undefined, replace)
  else navigate(route, { replace })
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
    if (!f) return
    const room = (n: number | undefined) => Math.min(Math.max(0, n ?? 0), 400)
    setFrameState({ available: true, setting: f.setting === true, hosted: f.hosted === true, insetBottom: Math.max(0, f.insetBottom ?? 0), ...(f.sidebar === true ? { sidebar: true } : {}),
      ...(room(f.insetStart) ? { insetStart: room(f.insetStart) } : {}), ...(room(f.insetEnd) ? { insetEnd: room(f.insetEnd) } : {}) })
  })
  const offOut = setFrameOut({ chrome: (c) => ch.event('chrome', { ...c }), setting: (on) => ch.event('frame-setting', { on }) })
  // Only the frame decides where Back goes: one step back through the page's history (D3).
  ch.intent('back', async () => { history.back(); return done() })
  // A second task in the tablet's detail pane takes the first one's place (native-tablet-android D3).
  ch.intent('navigate', async (args) => {
    const a = args as unknown as ShellNavigate
    // The native sidebar's workspace entries (#3537): switch as the web switcher does.
    const ws = workspaceOfSwitchPath(a.route)
    if (ws !== null) { await switchWorkspace(ws, parseRoute(location.pathname), true); return done() }
    openRoute(parseRoute(a.route), a.replace === true)
    return done()
  })
  const act = async (fn: (a: NonNullable<ReturnType<typeof frameActions>>) => void) => {
    const a = frameActions()
    if (!a) return { error: 'not-found' as const, message: 'no hosted chrome' }
    fn(a)
    return done()
  }
  ch.intent('tab', (args) => { const p = args as unknown as ShellTabPress; return act((a) => a.tab(p.tab, p.hold === true, p.text)) })
  // A place of the person's bar (tab-bar-places D6): what its tab does in the web bar.
  ch.intent('item', (args) => { const p = args as unknown as ShellBarPress; return act((a) => a.tab(p.id, p.hold === true)) })
  ch.intent('open-drawer', () => act((a) => a.openDrawer()))
  ch.intent('open-quick-add', () => act((a) => a.openQuickAdd()))
  return () => {
    off()
    offOut()
    setFrameState({ available: false, setting: false, hosted: false, insetBottom: 0 })
  }
}

/** The `launch` field only when known (an answer still pending leaves it out, as an older web app does). */
function withLaunch(l: boolean | undefined): { launch?: boolean } {
  return l === undefined ? {} : { launch: l }
}
