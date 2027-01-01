package app.opentodo.frame

import android.animation.ValueAnimator
import android.app.Activity
import android.graphics.Bitmap
import android.os.SystemClock
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.animation.PathInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import app.opentodo.Bridge
import app.opentodo.Prefs
import app.opentodo.SurfaceChannel
import app.opentodo.DrawerPull
import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellChrome
import app.opentodo.contract.ShellCounts
import app.opentodo.contract.ShellCovered
import app.opentodo.contract.ShellFrame
import app.opentodo.contract.ShellNavigated
import app.opentodo.contract.ShellTab
import app.opentodo.contract.ShellBarPress
import app.opentodo.contract.ShellTabPress
import androidx.compose.ui.unit.dp
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.Tokens
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.opentodo.surfaces.add.QuickAddSheet
import app.opentodo.surfaces.add.QuickAddSurface
import app.opentodo.surfaces.list.ListScreen
import app.opentodo.surfaces.list.ListSurface
import app.opentodo.surfaces.sidebar.SidebarScreen
import app.opentodo.surfaces.sidebar.SidebarSurface
import org.json.JSONObject
import kotlin.math.abs
import java.time.LocalDate

/**
 * The native frame (native-chrome-android): with Native screens on, in a window under 600 dp,
 * the app draws the phone's tab bar and add button over the one web view, and moves between
 * screens itself: a push slides the new page in over a picture of the old one, Back (the
 * gesture, its predictive preview, the left-edge swipe) slides the page off over a picture of
 * the one below. The web app is told with the `frame` event and leaves its own out (D3).
 *
 * [page] is the view that holds the web view; the frame adds its layers to [root] around it.
 */
class Frame(private val activity: Activity, private val root: FrameLayout, private val page: View, private val prefs: Prefs, private val cold: ColdStart) {
    val ui = FrameUi()
    private var server: String? = null
    private var counts: ShellCounts? = null
    /** The last screen's picture is drawn over the page until the page has painted (D5). */
    private var coldShown = false
    private val main = android.os.Handler(android.os.Looper.getMainLooper())
    private val coldMax = Runnable { endColdStart() }
    /** The web app said `ready`: its tasks are loaded, so its lists show them (not their empty state). */
    private var loaded = false
    /** An Add task from outside the app (the launcher shortcut, the tile) waiting for the web app (#3596). */
    private var addPending = false
    /** The list a widget's + named (#3644), where the sheet opens instead of the screen on top. */
    private var addRoute: String? = null
    /** The web app sent its first `chrome`; the cold start's placeholder chrome is not it (#3643). */
    private var chromeSeen = false
    private val stack = NavStack<Bitmap>(PICTURES)
    /** The picture under the page (the screen below, while it slides). */
    private val under = layer()
    /** The picture over the page (the screen leaving, while it slides off). */
    private val over = layer()
    private val bar = ComposeView(activity).apply { setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnDetachedFromWindow) }
    /** The native quick-add sheet (native-quick-add D3, D4): over every screen while it is open. */
    val quickAdd = QuickAddSurface()
    private val addLayer = ComposeView(activity).apply {
        setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnDetachedFromWindow)
        visibility = View.GONE
    }
    /** The native Today (native-today-android): over the page while the frame shows Today. */
    val today = ListSurface()
    /** The other native lists by route, the most recent last (native-lists-android D6): their last views draw at once on return. */
    private val lists = LinkedHashMap<String, ListSurface>()
    /** The native list on screen now, if any; the layer draws it. */
    private var current by mutableStateOf<ListSurface?>(null)
    /** The page says its route is a list the `list` view draws (D5). */
    private var topList = false
    /** When a place of the bar was last pressed (not held): its screen starts the history over (android-back-tab-start-over). */
    private var barPressedAt: Long? = null
    /** The route whose own page the person asked for over its native list (its note): the page shows until the route changes. */
    private var peek: String? = null
    /** The launch drew a native list from its kept view; it stays until the page says where it is. */
    private var coldList: ListSurface? = null
    /** The route the launch's picture shows, until the page's first screen says where it opened. */
    private var coldRoute: String? = null
    /** Whether a launch opens the screen on top, as the web app last said; null when it did not say. */
    private var topLaunch: Boolean? = null
    /** The page shows a sheet, a dialog, a menu or selection over its list: the native Today steps aside. */
    private var covered = false
    /** [covered] is a former document's word: it holds until the new one has its tasks, for that may be a sign-in page. */
    private var coveredBefore = false
    /** Only the page's phone drawer covers its list (#3642): the native list stays, the page with its drawer over it. */
    private var drawerOnly = false
    private enum class Through { OFF, ASKED, ON, LEAVING }
    /** The page over the frame's screen: told to leave its content out, lying over it, or drawing its content again. */
    private var through = Through.OFF
    /** The page took too long to leave its content out: it shows as it is until it has. */
    private var throughLate = false
    /** Counts the changes of [through], so a late answer of the page belongs to none. */
    private var throughTurn = 0
    /** A screen the page draws itself, as a picture with its bar, while the drawer is over it; and its route. */
    // Never stretched: it has the page's size, and one that no longer has is about to go.
    private val behind = layer().apply { scaleType = ImageView.ScaleType.MATRIX }
    private var behindRoute: String? = null
    private var picturing = false
    /** Counts what makes a picture still being taken worthless: a lock, a new page, another size, the drawer coming in. */
    private var pictures = 0
    /** The page opened its drawer and has not uncovered its list since: a dialog over the drawer, or in its place, counts too. */
    private var drawerShown = false
    /** The app's own lock covers the window: what a screen reader skips is the lock's to say. */
    private var appLocked = false
    /** The chrome from before the drawer opened: the page takes its bar away, the frame keeps it behind the drawer. */
    private var keptChrome: ShellChrome? = null
    /** When the page last changed its width (the phone turned). */
    private var turnedAt = 0L
    /** The kept theme, for a launch that draws before the page's bridge exists. */
    private val coldTheme by lazy { app.opentodo.kit.KitTheme(object : app.opentodo.kit.ThemeStore {
        override fun load() = prefs.theme
        override fun save(json: String) { prefs.theme = json }
    }) }
    private val todayLayer = ComposeView(activity).apply {
        setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnDetachedFromWindow)
        // A touch the screen does not use stays here, never reaching the page under it.
        isClickable = true
        visibility = View.GONE
    }
    private var bridge: Bridge? = null
    private var onServerPage = true
    private var webPage: () -> View? = { null }
    /** The frame's `counts` subscription: held only while it draws the bar. */
    private var countsSub: String? = null
    private var chrome = ShellChrome(shown = false, minimised = false, add = false)
    private var lastCapture = 0L
    private var animator: ValueAnimator? = null
    /** A push waiting for its page to be painted, and the time it gives up waiting. */
    private var revealDue: Runnable? = null
    /** Back's cover, and the time it gives up waiting for `navigated`. */
    private var coverDue: Runnable? = null
    /** A Back in progress (predictive or the edge swipe): how far, and whether the page is hidden under its picture. */
    private var dragging = false
    private var edge: EdgeSwipe? = null
    /** The page's drawer under the finger (drawer-follows-finger), and the touch it is read from. */
    var pull: DrawerPull? = null
    private var speed: android.view.VelocityTracker? = null
    private var downX = 0f
    private var lastX = 0f
    private var fingers = 0

    /** The cold start's picture is still over the page (for the instrumented tests). */
    internal val coldShowing: Boolean get() = coldShown

    /** The native list on screen, by its route ("today" for Today), and whether it has a view to draw (for the instrumented tests). */
    internal val shownList: String? get() = if (todayLayer.visibility == View.VISIBLE) current?.let { it.route ?: "today" } else null

    /** The frame draws the chrome now. */
    var hosted = false
        private set

    /** The tablet's native sidebar (native-tablet-android D2), followed while the window is 600 dp or wider: a drawer from the rail's menu (calm-mobile). */
    val sidebar = SidebarSurface()
    private val sidebarLayer = ComposeView(activity).apply {
        setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnDetachedFromWindow)
        isClickable = true
        visibility = View.GONE
    }
    /** The tablet's rail (calm-mobile "Tablet bar and panel"): floats on the leading edge. */
    private val railLayer = ComposeView(activity).apply {
        setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnDetachedFromWindow)
        visibility = View.GONE
    }
    /** A tap outside the drawer or the task's panel closes it; it dims nothing, as on the web. */
    private val scrim = View(activity).apply {
        visibility = View.GONE
        setOnClickListener { if (drawerOpen) closeDrawer() else if (detail) back() }
    }
    /** The sidebar is open as a drawer over the page (tablet only). */
    private var drawerOpen = false
    /** The frame draws the tablet layout now: the sidebar beside the page and the native lists (D1). */
    var tablet = false
        private set
    /** A task shows in the panel that floats over its native list (D3, calm-mobile). */
    internal var detail = false
        private set
    /** Routes the page said are native lists, so the list below a task in the pane is known (D3). */
    private val listRoutes = HashSet<String>()
    /**
     * Lays the tablet frame out (calm-mobile "Tablet bar and panel"): the rail floats on the
     * leading edge and the native list or the page takes the rest; a task opened from a native
     * list shows in a panel that floats over the trailing side, the list visible beside it. The
     * sidebar is a drawer from the rail's menu. On a phone, or with the frame off, every layer
     * fills the window as before.
     */
    private fun layout() {
        val density = activity.resources.displayMetrics.density
        val widthDp = activity.resources.configuration.screenWidthDp
        val top = stack.top
        val below = stack.below
        val side = if (tablet) RAIL_ROOM_DP else 0
        detail = tablet && top != null && below != null && top.depth > 0L && below.depth == 0L &&
            top.route.startsWith(TASK_ROUTE) && (FrameUi.tabOf(below.route) == ShellTab.TODAY || below.route in listRoutes)
        if (!tablet) drawerOpen = false
        railLayer.visibility = if (tablet) View.VISIBLE else View.GONE
        sidebarLayer.visibility = if (tablet && drawerOpen) View.VISIBLE else View.GONE
        scrim.visibility = if (tablet && (drawerOpen || detail)) View.VISIBLE else View.GONE
        scrim.translationZ = (if (drawerOpen) 15 else 1) * density
        fun place(v: View, startDp: Int, widthDp: Int?, inset: Int = 0) {
            val lp = v.layoutParams as? FrameLayout.LayoutParams ?: return
            val w = widthDp?.let { (it * density).toInt() } ?: ViewGroup.LayoutParams.MATCH_PARENT
            val start = (startDp * density).toInt()
            val y = (inset * density).toInt()
            if (lp.marginStart == start && lp.width == w && lp.topMargin == y && lp.bottomMargin == y) return
            lp.marginStart = start
            lp.width = w
            lp.topMargin = y
            lp.bottomMargin = y
            v.layoutParams = lp
        }
        place(sidebarLayer, 0, if (tablet) app.opentodo.surfaces.sidebar.FULL_DP else 0)
        place(todayLayer, side, null)
        // The panel: 480 dp, or less on a narrow window, 12 dp in from the end, the top and the bottom.
        val panelDp = minOf(PANEL_DP, widthDp - side - PANEL_ROOM_DP)
        val pageStart = if (detail) widthDp - PANEL_INSET_DP - panelDp else side
        val pageWidth = if (detail) panelDp else null
        val inset = if (detail) PANEL_INSET_DP else 0
        place(page, pageStart, pageWidth, inset)
        place(under, pageStart, pageWidth, inset)
        place(over, pageStart, pageWidth, inset)
        floatPage(detail, density)
        // The row of the task in the pane is marked in its list.
        val open = if (detail) top?.route else null
        today.openRoute = open
        for (l in lists.values) l.openRoute = open
    }

    init {
        // The page draws its content again when its width changes under the open drawer (the phone turned): the picture no longer fits.
        page.addOnLayoutChangeListener { _, l, _, r, _, ol, _, or, _ -> if (r - l != or - ol) { turnedAt = SystemClock.uptimeMillis(); page.post { dropPicturing(); leaveBehind() } } }
        root.addView(under, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.addView(todayLayer, root.indexOfChild(page) + 1, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        wire(today)
        // On a tablet the layers stack by elevation, which also orders their touches: the list,
        // the scrim, the task's panel, the rail, then the drawer (with the scrim over the rest
        // while it is open); the quick-add sheet over everything.
        val dp = activity.resources.displayMetrics.density
        root.addView(scrim, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        scrim.translationZ = 1 * dp
        railLayer.translationZ = 13 * dp
        sidebarLayer.translationZ = 16 * dp
        addLayer.translationZ = 20 * dp
        root.addView(railLayer, FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.START or Gravity.CENTER_VERTICAL).apply { marginStart = (12 * activity.resources.displayMetrics.density).toInt() })
        root.addView(sidebarLayer, FrameLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.START))
        sidebar.changed = { update() }
        // A pick in the drawer closes it.
        sidebar.opening = { capture(force = true); if (drawerOpen) closeDrawer() }
        root.addView(behind, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        behind.translationZ = 11 * dp
        behind.visibility = View.GONE
        // Over the page only until the page is raised: no tap reaches what the picture hides meanwhile.
        behind.isClickable = true
        root.addView(over, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.addView(bar, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))
        root.addView(addLayer, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        quickAdd.changed = {
            addLayer.visibility = if (quickAdd.shown) View.VISIBLE else View.GONE
            showChrome()
        }
        // A locked account or an older web app: the web sheet, as before (D4, D5).
        quickAdd.fallback = { intent("open-quick-add") }
        // The layers sit inside the root's padding (the system bars), as the page does.
        under.visibility = View.GONE
        over.visibility = View.GONE
    }

    /** A list's callbacks into the frame. */
    private fun wire(s: ListSurface) {
        s.changed = {
            showToday()
            // Every tenth view is kept too, so a crash does not lose the day (2.4).
            if (s === current && s.received % KEEP_EVERY == 0 && todayLayer.visibility == View.VISIBLE) keepToday()
        }
        s.leaving = { capture(force = true) }
        s.pulled = { pulledFromList() }
        // Beside a task in the pane, another row takes its place (D3).
        s.replacing = { detail && s === current }
        // A sheet of the native list covers the tab bar, as the page's own sheets do (3.2).
        s.menuChanged = { showChrome() }
        s.pageWanted = { peek = s.route; showToday() }
        // A section's "+": the native sheet over this list, for that section (native-lists-polish D4).
        s.addWanted = { section -> if (channel() != null) openQuickAdd(s.route ?: "/today", section) }
    }

    /** The surface of the list at [route], made (and attached) on first use; the least recent beyond [LISTS] go. */
    private fun listFor(route: String): ListSurface {
        lists.remove(route)?.let { lists[route] = it; return it }
        val s = ListSurface(route)
        wire(s)
        s.attach(bridge?.channel)
        lists[route] = s
        while (lists.size > LISTS) {
            val (_, gone) = lists.entries.first { it.value !== current }.also { lists.remove(it.key) }
            gone.stop()
        }
        return s
    }

    private fun layer() = ImageView(activity).apply { scaleType = ImageView.ScaleType.FIT_XY; isClickable = false; importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }

    /** A new bridge (a server, a new web view): its channel's messages drive the frame. */
    fun attach(b: Bridge, server: String, web: () -> View?) {
        if (this.server != null && this.server != server) cold.forget()
        this.server = server
        bridge = b
        webPage = web
        loaded = false
        chromeSeen = false
        stack.clear()
        val ch = b.channel ?: return
        // `ready` comes once the tasks are loaded, after the first `navigated`: the stack stays.
        ch.on("ready") {
            loaded = true
            pull?.pageReady()
            if (coveredBefore) { coveredBefore = false; covered = false }
            update(force = true)
            // The sheet's words and dates are there before the first tap.
            if (hosted) quickAdd.warm()
            addFromOutsideNow()
            // The cold start's picture stays until the lists are drawn with their tasks.
            if (coldShown) afterWebDraw { endColdStart() }
        }
        covered = false
        coveredBefore = false
        endDrawer()
        ch.on("covered") { d ->
            val said = read(d) { ShellCovered.fromJson(it) } ?: return@on
            // Back at the drawer from a dialog over it: a picture would show the drawer too, so the page keeps its content.
            val before = covered && !coveredBefore
            coveredBefore = false
            covered = said.covered
            drawerOnly = covered && said.drawer == true
            drawerShown = covered && (drawerShown || drawerOnly)
            if (drawerOnly) dropPicturing()
            showToday()
            if (drawerOnly && !before) pictureBehind()
            if (through == Through.OFF && !picturing) keptChrome = null
            showChrome()
        }
        ch.on("frame-setting") { d -> d?.let { prefs.nativeScreens = it.optBoolean("on"); update() } }
        // A web app that says nothing of `projects` is from before calm-mobile: its bar ends with Search.
        ch.on("chrome") { d -> read(d) { ShellChrome.fromJson(it) }?.let { c ->
            // The bar goes: `covered` says next whether it is the drawer, behind which it stays.
            if (chrome.shown && !c.shown && !covered && hosted && !tablet) {
                keptChrome = chrome
                main.postDelayed({ if (!drawerOnly) { keptChrome = null; showChrome() } }, COVERED_WAIT_MS)
            }
            chrome = c
            chromeSeen = true
            ui.projects = c.projects == true
            showChrome()
            addFromOutsideNow()
        } }
        ch.on("navigated") { d ->
            read(d) { ShellNavigated.fromJson(it) }?.let(::navigated)
            // Settings may have changed the language, and with it the side the drawer is on.
            if (loaded) pull?.pageReady()
        }
        // A locked or signed-out account leaves no picture of its pages behind (D5).
        ch.on("locked") { accountGone() }
        // The page that said what covers its list went with the account.
        ch.on("signed-out") { covered = false; accountGone() }
        countsSub = null
        today.attach(ch)
        for (s in lists.values) s.attach(ch)
        quickAdd.attach(ch)
        sidebar.attach(ch)
        sidebarLayer.setContent {
            ProvideKit(b.theme) { SidebarScreen(sidebar, rail = false, addLabel = androidx.compose.ui.res.stringResource(app.opentodo.R.string.frame_add_task), onAdd = { closeDrawer(); add() }) }
        }
        railLayer.setContent {
            ProvideKit(b.theme) { FrameTabletRail(ui, onMenu = { openDrawer() }, onTap = { tab(it, hold = false) }, onAdd = { add() }, onItem = { item(it) }) }
        }
        addLayer.setContent { ProvideKit(b.theme) { QuickAddSheet(quickAdd) } }
        todayLayer.setContent {
            ProvideKit(b.theme) { current?.let { s -> key(s) { ListScreen(s, TAB_BAR_ROOM_DP.dp, search = headerSearch()) } } }
        }
        bar.setContent {
            ProvideKit(b.theme) {
                FrameTabBar(ui, reduceMotion(), onTap = { tab(it, hold = false) }, onHold = { hold(it) }, onAdd = { add() }, onItem = { item(it) })
            }
        }
    }

    /** A locked or signed-out account: nothing of it stays, neither pictures nor the lists' last views, and an open drawer ends. */
    private fun accountGone() {
        forgetLists()
        cold.forget()
        endColdStart()
        coldList = null
        quickAdd.forget()
        endDrawer()
        showToday()
        showChrome()
    }

    private fun forgetLists() {
        forgetPictures()
        today.forget()
        for (s in lists.values) s.forget()
    }

    /** A new document loads: what the last one was asked to leave out went with it. A list it covered stays away until the new one is `ready`. */
    fun pageStarted() {
        edge = null
        // The first document has nothing to end, and the launch may still hold the page back.
        if (!loaded && !covered) return
        coveredBefore = covered
        // Whoever signs in there may be someone else: what the lists last showed is not theirs.
        if (covered) forgetLists()
        endDrawer()
        showToday()
        showChrome()
    }

    /** The app's own lock covers the window, or no longer does. */
    fun appLocked(on: Boolean) {
        appLocked = on
        if (!on) showToday()
    }

    /** Whether the web view shows the server's own pages (not a login wall or another site). */
    fun serverPage(on: Boolean) {
        if (onServerPage == on) return
        onServerPage = on
        // A launch's native list waits for the shell; a page without one never sends it (#3527).
        if (!on) coldList = null
        update()
    }

    /** The window's width or the setting changed: work out the frame again, and tell the page. */
    fun update(force: Boolean = false) {
        val widthDp = activity.resources.configuration.screenWidthDp
        val wide = NavStack.tablet(prefs.nativeScreens, widthDp, onServerPage)
        // The sidebar's view is followed while the window could take it; the layout waits for its first view.
        if (wide) sidebar.start() else sidebar.stop()
        val tabletNow = wide && sidebar.view != null && !sidebar.unavailable
        val now = NavStack.framed(prefs.nativeScreens, widthDp, onServerPage) || tabletNow
        val changed = now != hosted || tabletNow != tablet
        hosted = now
        tablet = tabletNow
        ui.tablet = tabletNow
        layout()
        // Another layout has no such edge, or another one: a swipe under way ends.
        if (changed) { edge = null; pull?.cancel() }
        if (!now) { settle(); endColdStart() }
        // Hosted now: a picture of the screen as it is, for the cold start and the first push.
        if (changed && now) page.postDelayed({ captureSoon() }, Tokens.Duration.EMPHASIS.toLong())
        follow(now)
        showChrome()
        showToday()
        if (changed || force) tellFrame()
    }

    private fun tellFrame() {
        channel()?.event("frame", ShellFrame(setting = prefs.nativeScreens, hosted = hosted, insetBottom = if (hosted && !tablet) TAB_BAR_ROOM_DP.toLong() else 0L, sidebar = if (tablet) true else null).toJson())
    }

    /** The counts for the bar, subscribed while the frame is hosted. */
    private fun follow(on: Boolean) {
        val ch = bridge?.channel ?: return
        if (on && countsSub == null) {
            countsSub = ch.subscribe("counts") { d ->
                read(d) { ShellCounts.fromJson(it) }?.let { c ->
                    counts = c
                    if (c.encrypted == true) cold.forget()
                    // An encrypted account's line is not kept beyond the open sheet (D5).
                    quickAdd.keepDraft = c.encrypted != true
                    ui.inbox = c.inbox
                    ui.today = c.today
                    ui.tabs = c.tabs ?: FrameUi.DEFAULT_TABS
                    ui.bar = c.bar
                }
            }
        } else if (!on) countsSub?.let { ch.unsubscribe(it); countsSub = null; counts = null }
    }

    /** `memory-low`, a lock, a sign-out: the pictures go, the screens stay. */
    fun forgetPictures() {
        dropPicturing()
        stack.forgetPictures()
        if (!dragging && animator == null) { under.setImageDrawable(null); over.setImageDrawable(null) }
    }

    /**
     * A launch (D5): the last list's picture over the page, the bar with its counts, until the page
     * reports it painted. Returns whether it drew, so the launch screen can go at once.
     */
    fun coldStart(server: String): Boolean {
        val widthDp = activity.resources.configuration.screenWidthDp
        if (!NavStack.framed(prefs.nativeScreens, widthDp, onServerPage = true)) return false
        val (picture, last) = cold.load(server, LocalDate.now().toString()) ?: return false
        this.server = server
        coldRoute = cold.route
        hosted = true
        val kept = cold.loadView(server)?.let { try { JSONObject(it) } catch (e: org.json.JSONException) { null } }
        if (kept != null) {
            // The native list itself, from its kept view: it takes touches at once, and the
            // intents wait in the channel for the page (2.4); a list's view is kept with its route.
            val s = if (kept.optString("view") == ListSurface.LIST) coldRoute?.let(::listFor) else today
            s?.restore(kept)
            if (s?.view != null) {
                coldList = s
                current = s
                todayLayer.setContent { ProvideKit(coldTheme) { current?.let { c -> key(c) { ListScreen(c, TAB_BAR_ROOM_DP.dp, search = headerSearch()) } } } }
                todayLayer.visibility = View.VISIBLE
                chrome = ShellChrome(shown = true, minimised = false, add = true)
                last?.let { ui.inbox = it.inbox; ui.today = it.today; ui.tabs = it.tabs ?: FrameUi.DEFAULT_TABS; ui.bar = it.bar }
                showChrome()
                return true
            }
        }
        over.setImageBitmap(picture)
        over.translationX = 0f
        over.alpha = 1f
        // Nothing under it takes a touch before the page is there.
        over.isClickable = true
        over.visibility = View.VISIBLE
        coldShown = true
        // On the main looper, not the page: nothing about the page can keep the picture up longer.
        main.postDelayed(coldMax, COLD_MAX_MS)
        chrome = ShellChrome(shown = true, minimised = false, add = true)
        last?.let { ui.inbox = it.inbox; ui.today = it.today; ui.tabs = it.tabs ?: FrameUi.DEFAULT_TABS; ui.bar = it.bar }
        showChrome()
        return true
    }

    /** The page painted (or failed): the picture fades into it. */
    fun endColdStart() {
        if (!coldShown) return
        coldShown = false
        main.removeCallbacks(coldMax)
        over.isClickable = false
        over.animate().alpha(0f).setDuration(Tokens.Duration.UI.toLong()).withEndAction {
            if (!coldShown && !dragging && animator == null) { over.visibility = View.GONE; over.setImageDrawable(null); over.alpha = 1f }
        }.start()
    }

    /** The app goes to the background: a fresh picture of the screen, which [stopped] keeps. */
    fun paused() = capture(force = true)

    /** The app stops: the list on screen is kept for the next launch, if it may be (D5). */
    fun stopped() {
        val s = server ?: return
        val top = stack.top ?: return
        if (ColdStart.mayKeep(hosted, top.depth, counts)) {
            // A screen a launch does not open (Today, when the app starts on Inbox) would show
            // for a moment and then give way to another: no picture, and none older (3.2).
            if (topLaunch == false) { cold.forget(); return }
            val picture = top.picture ?: return
            val day = if (FrameUi.tabOf(top.route) == ShellTab.TODAY) LocalDate.now().toString() else null
            cold.keep(picture, s, counts!!, top.route, day)
            keepToday()
        }
    }

    /** The native list's view, kept with the picture while it is the screen shown; else none (2.4). */
    private fun keepToday() {
        val top = stack.top
        val shown = todayLayer.visibility == View.VISIBLE && top != null && topLaunch != false && ColdStart.mayKeep(hosted, top.depth, counts)
        cold.keepView(if (shown) current?.view?.toJson()?.toString() else null)
    }

    /** The native list for the screen on top: Today on Today, a list's own for a route the page says is a list (D5). */
    private fun wantedList(): ListSurface? {
        coldList?.let { return it }
        val top = stack.top ?: return null
        // Beside a task in the detail pane: the list it was opened from (D3).
        if (detail) stack.below?.let { b -> return if (FrameUi.tabOf(b.route) == ShellTab.TODAY) today else listFor(b.route) }
        if (!hosted || !onServerPage || top.depth != 0L || peek == top.route) return null
        return when {
            FrameUi.tabOf(top.route) == ShellTab.TODAY -> today
            topList -> listFor(top.route)
            else -> null
        }
    }

    /**
     * A native list stands in for the web list while the frame is hosted, the page is on the
     * list with nothing above it, and the web app sends its view (not locked, drawn natively).
     * It steps aside while the page covers its list (a sheet, a dialog, selection), which it then
     * shows. The web view under it is hidden from screen readers meanwhile. Only the list shown
     * follows its view; the others keep their last one for a return.
     */
    private fun showToday() {
        val wanted = wantedList()
        if (wanted !== today) today.stop()
        for (s in lists.values) if (s !== wanted) s.stop()
        wanted?.start()
        if (wanted != null) current = wanted
        val waiting = wanted != null && wanted.waiting
        val drawable = wanted != null && (wanted.drawable || waiting)
        steerThrough(drawable)
        // The page draws its content again: what stands behind it stays until then.
        val shown = if (through == Through.LEAVING) todayLayer.visibility == View.VISIBLE else drawable && (!covered || (through != Through.OFF && !throughLate))
        if (shown && through != Through.LEAVING) dropBehind()
        // A list still waiting for its first view: the page shows if none comes in time.
        if (waiting) page.postDelayed({ showToday() }, ListSurface.WAIT_MS)
        todayLayer.visibility = if (shown) View.VISIBLE else View.GONE
        // Beside the detail pane the page is the task, read with the list (D3).
        val over = through == Through.ON || through == Through.LEAVING
        if (!appLocked) for (v in listOf(todayLayer, bar)) v.importantForAccessibility = if (over) View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS else View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
        webPage()?.importantForAccessibility = if (shown && !detail && !over) View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS else View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
        if (wanted?.menu != null) showChrome()
    }

    // --- The page's drawer over the frame's screen (drawer-over-native) ------------------------

    /**
     * While the drawer is open the page lies over the frame's own screen and draws only the
     * drawer, so the native list and the bar stay as they are behind it and its scrim (#3642).
     * The page changes only while it is under the frame's screen, or once it draws the same
     * thing: neither change shows. [list]: a native list is the screen now.
     */
    private fun steerThrough(list: Boolean) {
        val want = drawerOnly && hosted && !tablet && webPage() is android.webkit.WebView && (list || (behindRoute != null && behindRoute == stack.top?.route))
        when {
            want && (through == Through.OFF || through == Through.LEAVING) -> layPageOver(list)
            want || through == Through.OFF -> {}
            // The native list is over the page again at once; the page fills itself in under it.
            !covered && list -> lowerPage()
            through != Through.LEAVING -> pageDrawsAgain()
        }
    }

    /** `frame` once more is the word a page with its drawer open waits for: it leaves its content out, and the drawer comes in. */
    private fun layPageOver(list: Boolean) {
        val turn = ++throughTurn
        webPage()?.setBackgroundColor(android.graphics.Color.TRANSPARENT)
        // The page is what shows (back at the drawer from a dialog): over the list first, then without its content.
        if (through == Through.LEAVING || (list && todayLayer.visibility != View.VISIBLE)) {
            raisePage()
            tellFrame()
            return
        }
        through = Through.ASKED
        tellFrame()
        main.postDelayed({
            if (turn == throughTurn && through == Through.ASKED) { throughLate = true; behind.visibility = View.GONE; showToday() }
        }, THROUGH_MAX_MS)
        oncePage(through = true, turn) { raisePage(); showToday() }
    }

    private fun raisePage() {
        through = Through.ON
        throughLate = false
        if (behindRoute != null) behind.visibility = View.VISIBLE
        val dp = activity.resources.displayMetrics.density
        bar.translationZ = 0f
        under.translationZ = 11 * dp
        page.translationZ = 12 * dp
        over.translationZ = 13 * dp
    }

    /** Something else covers the page, or it moved to a screen it draws itself: what stands behind it goes once it has drawn that. */
    private fun pageDrawsAgain() {
        val turn = ++throughTurn
        val asked = through == Through.ASKED
        through = Through.LEAVING
        // The page's content is drawn a frame or two before the page is lowered: the bar stays over it.
        if (!covered) {
            keptChrome = null
            bar.translationZ = 12.5f * activity.resources.displayMetrics.density
            showChrome()
        }
        val lower = { lowerPage(); showToday(); showChrome() }
        // Never raised: the page is under what stands in for it, which only has to go.
        if (asked) return lower()
        main.postDelayed({ if (turn == throughTurn) lower() }, LEAVE_MAX_MS)
        oncePage(through = false, turn, lower)
    }

    /** The layers as they were. */
    private fun lowerPage() {
        throughTurn++
        throughLate = false
        if (through == Through.OFF) return
        through = Through.OFF
        keptChrome = null
        for (v in listOf(under, page, over, bar)) v.translationZ = 0f
        // The theme's own colour, for the moments the page has not painted (a reload), dark ones too.
        webPage()?.setBackgroundColor((root.background as? android.graphics.drawable.ColorDrawable)?.color ?: android.graphics.Color.WHITE)
        dropBehind()
    }

    /** The drawer is over as far as the frame goes (a new page, a lock, a sign-out): the layers as they were, at once. */
    private fun endDrawer() {
        drawerShown = false
        drawerOnly = false
        keptChrome = null
        dropPicturing()
        lowerPage()
        dropBehind()
    }

    /** Runs [block] once the page has its content left out (or back) and has drawn that, while [turn] lasts. */
    private fun oncePage(through: Boolean, turn: Int, block: () -> Unit) {
        val web = webPage() as? android.webkit.WebView ?: return
        web.evaluateJavascript("document.documentElement.hasAttribute('data-frame-drawer')") { answer ->
            when {
                turn != throughTurn -> {}
                answer == through.toString() -> afterWebDraw { if (turn == throughTurn) block() }
                else -> main.postDelayed({ if (turn == throughTurn) oncePage(through, turn, block) }, if (throughLate) 100L else 8L)
            }
        }
    }

    /** The drawer opens over a screen the page draws itself: its picture, with the bar, stands in for it. */
    private fun pictureBehind() {
        val route = stack.top?.route
        if (through != Through.OFF || picturing || behindRoute != null || !hosted || tablet || route == null || webPage() == null) return
        // Just turned, the page is still laying itself out: it keeps its content behind the drawer instead.
        if (SystemClock.uptimeMillis() - turnedAt < TURNED_MS) return
        picturing = true
        val taken = pictures
        Snapshot.capture(activity.window, page, scale = 1f) { b ->
            if (taken != pictures) return@capture
            picturing = false
            if (b != null && b.width == page.width && b.height == page.height && drawerOnly && through == Through.OFF && stack.top?.route == route) {
                behind.setImageBitmap(b)
                behind.visibility = View.VISIBLE
                behindRoute = route
                showToday()
            }
            if (through == Through.OFF) { dropBehind(); keptChrome = null }
            showChrome()
        }
    }

    /** A picture still being taken is not kept: it shows what is no longer there, or may no longer be shown. */
    private fun dropPicturing() {
        pictures++
        if (!picturing) return
        picturing = false
        if (through == Through.OFF) keptChrome = null
        showChrome()
    }

    /** The picture behind the drawer goes once the page has drawn its content again, so nothing blank shows between. */
    private fun leaveBehind() {
        if (behindRoute == null) return
        behindRoute = null
        if (through == Through.OFF) dropBehind()
        showToday()
    }

    private fun dropBehind() {
        behindRoute = null
        behind.visibility = View.GONE
        behind.setImageDrawable(null)
    }

    /** Back closes the quick-add sheet (its tool's options first), then a sheet of the native list. */
    fun closeSheet(): Boolean {
        if (quickAdd.shown) {
            if (quickAdd.tool != null) quickAdd.closeTool() else quickAdd.close()
            return true
        }
        return todayLayer.visibility == View.VISIBLE && current?.closeMenu() == true
    }

    private fun showChrome() {
        val chrome = keptChrome ?: chrome
        ui.shown = hosted && !tablet && chrome.shown && !quickAdd.shown && !(todayLayer.visibility == View.VISIBLE && current?.menu != null)
        ui.minimised = chrome.minimised
        ui.add = chrome.add
    }

    /** Search in a phone list's header (#3793): not on a tablet, whose rail has it, nor for a web app whose bar still ends with Search. */
    private fun headerSearch(): (() -> Unit)? = if (!ui.tablet && ui.projects) ({ tab(ShellTab.SEARCH, hold = false) }) else null

    private fun tab(t: ShellTab, hold: Boolean) {
        capture(force = true)
        barPressedAt = if (hold || t == ShellTab.SEARCH) null else SystemClock.uptimeMillis()
        channel()?.intent("tab", ShellTabPress(tab = t, hold = if (hold) true else null).toJson()) {}
    }

    /** A place of the person's bar that is not a built-in tab (tab-bar-places D6): the web app opens it. */
    private fun item(id: String) {
        capture(force = true)
        barPressedAt = SystemClock.uptimeMillis()
        channel()?.intent("item", ShellBarPress(id = id).toJson()) {}
    }

    /** The add button: the native sheet over the list on screen where it adds a task, else the web app's own (D4). */
    internal fun add() {
        if (chrome.addTask == true && channel() != null) openQuickAdd(stack.top?.route ?: "/") else intent("open-quick-add")
    }

    /** The Inbox hold: to the Inbox, with the native sheet over it, on a web app that has the sheet's view (D4). */
    internal fun hold(t: ShellTab) {
        if (t != ShellTab.INBOX || chrome.addTask == null || channel() == null) return tab(t, hold = true)
        tab(t, hold = false)
        openQuickAdd("/")
    }

    /**
     * Add task from outside the app (the launcher shortcut, the quick settings tile, #3596): the
     * native sheet, as the + opens it, where native screens are on. False where they are off or
     * the page is not the web app, and the caller opens the web app's `?add=` as before. On a
     * cold start the sheet waits for the web app to be ready; a web app without the native sheet
     * then opens its own.
     */
    fun addFromOutside(cold: Boolean, route: String? = null): Boolean {
        if (!prefs.nativeScreens) return false
        if (!cold && !(loaded && hosted && channel() != null)) return false
        addPending = true
        addRoute = route
        if (!cold) addFromOutsideNow()
        return true
    }

    private fun addFromOutsideNow() {
        if (!addPending || !loaded || channel() == null) return
        // `chrome` comes with the first screen; until it does, the next event decides. The
        // cold start's placeholder chrome (shown, no `addTask`) must not decide early (#3643).
        val decision = addOutside(hosted, chromeSeen, chrome.addTask)
        if (decision == AddOutside.WAIT) return
        addPending = false
        val route = addRoute
        addRoute = null
        if (decision == AddOutside.NATIVE) openQuickAdd(route ?: stack.top?.route ?: "/") else intent("open-quick-add")
    }

    private fun openQuickAdd(route: String, section: String? = null) {
        current?.closeMenu()
        quickAdd.open(route, section)
    }

    private fun intent(name: String) {
        capture(force = true)
        channel()?.intent(name) {}
    }

    private fun channel(): SurfaceChannel? = bridge?.channel?.takeIf { it.connected }

    // --- Moving between screens -------------------------------------------------------------

    private fun navigated(n: ShellNavigated) {
        val leaving = stack.top?.picture
        val move = stack.navigated(n.route, n.depth ?: 0L, n.step)
        // A place chosen in the bar starts Back over from it: the screens and the web view's history before it go.
        if (NavStack.startsOver(barPressedAt, SystemClock.uptimeMillis(), n.step, n.depth ?: 0L, n.barItem != null || FrameUi.tabOf(n.route) != null)) {
            stack.startOver()
            (webPage() as? android.webkit.WebView)?.let { w -> w.post { w.clearHistory() } }
        }
        barPressedAt = null
        // The launch opened another screen than the one pictured (a start view changed while on
        // Settings): this launch has shown it, the next one will not (3.2).
        coldRoute?.let { if ((n.depth ?: 0L) == 0L && n.route != it) cold.forget() }
        // The page is on another screen than the launch's picture: the picture would show the wrong one.
        if (coldShown && n.route != (coldRoute ?: stack.top?.route)) endColdStart()
        coldRoute = null
        // An older web app says nothing: its screen is kept as before.
        topLaunch = n.launch
        ui.current = FrameUi.tabOf(n.route)
        ui.barItem = n.barItem
        coldList = null
        topList = n.list == true
        if (topList) listRoutes.add(n.route)
        if (peek != n.route) peek = null
        layout()
        showToday()
        if (n.painted == true) {
            // The page has drawn in the web app; the web view shows it a few frames later (the
            // push's ghost on a OnePlus 6): reveal once the web view itself has drawn it.
            afterWebDraw {
                if (loaded) endColdStart()
                // What the page looks like now, for the screen above it to slide over later:
                // once it has slid in, or now if nothing slides.
                if (!reveal { captureSoon() }) captureSoon()
            }
            return
        }
        if (!hosted || tablet || dragging || reduceMotion()) { if (coverDue != null) settle(); return }
        when (move) {
            Move.PUSH -> if (leaving != null) push(leaving)
            Move.POP -> if (leaving != null) pop(leaving)
            Move.NONE -> {}
        }
    }

    /**
     * Runs [block] once the web view has drawn what its page shows now, or after [WEB_DRAW_MAX_MS]
     * if it does not say so (a web view that is not drawing never answers: the picture over it stayed).
     */
    private fun afterWebDraw(block: () -> Unit) {
        val web = webPage() as? android.webkit.WebView ?: return block()
        var done = false
        val once = Runnable { if (!done) { done = true; block() } }
        main.postDelayed(once, WEB_DRAW_MAX_MS)
        web.postVisualStateCallback(0, object : android.webkit.WebView.VisualStateCallback() {
            // One frame more: the web view's drawn frame reaches the screen with the next one.
            override fun onComplete(requestId: Long) { page.postOnAnimation { page.postOnAnimation { main.removeCallbacks(once); once.run() } } }
        })
    }

    /** The new page slides in from the end over the old one, once it is painted, or after 250 ms. */
    private fun push(leaving: Bitmap) {
        settle()
        under.setImageBitmap(leaving)
        under.translationX = 0f
        under.alpha = 1f
        under.visibility = View.VISIBLE
        page.translationX = width()
        val due = Runnable { reveal() }
        revealDue = due
        page.postDelayed(due, REVEAL_WAIT_MS)
    }

    /** The pushed page slides in; [then] once it is in place. False when no push waits. */
    private fun reveal(then: () -> Unit = {}): Boolean {
        val due = revealDue ?: return false
        revealDue = null
        page.removeCallbacks(due)
        animate(Tokens.Duration.EMPHASIS.toLong(), from = page.translationX / width(), to = 0f, onStep = { f ->
            page.translationX = f * width()
            under.translationX = -(1 - f) * width() * PARALLAX
            under.alpha = 1 - (1 - f) * DIM
        }) { settle(); then() }
        return true
    }

    /** The leaving page, as a picture, slides off to the end over the page below. */
    private fun pop(leaving: Bitmap) {
        settle()
        over.setImageBitmap(leaving)
        over.translationX = 0f
        showOver()
        animate(Tokens.Duration.EMPHASIS.toLong(), from = 0f, to = 1f, onStep = { f -> over.translationX = f * width() }) { settle() }
    }

    // --- Back in progress: the predictive back gesture and the left-edge swipe -------------------

    /** Whether Back now goes to a screen of the frame (else the app goes to the background). */
    fun canGoBack(): Boolean = hosted && (drawerOpen || stack.below != null)

    /** A Back gesture starts: the page shows as its picture over the picture of the screen below. */
    fun backStarted() {
        // Back closes the quick-add sheet first: the page under it stays.
        // The page's drawer too: it closes over the same page, which goes nowhere.
        if (!canGoBack() || tablet || reduceMotion() || quickAdd.shown || drawerShown) return
        val current = stack.top?.picture ?: return
        settle()
        dragging = true
        over.setImageBitmap(current)
        over.translationX = 0f
        showOver()
        under.setImageBitmap(stack.below?.picture)
        under.translationX = -width() * PARALLAX
        under.alpha = 1 - DIM
        under.visibility = View.VISIBLE
        page.alpha = 0f
    }

    /** How far the Back gesture went, 0 to 1. */
    fun backProgress(fraction: Float) {
        if (!dragging) return
        val f = fraction.coerceIn(0f, 1f)
        over.translationX = f * width()
        under.translationX = -(1 - f) * width() * PARALLAX
        under.alpha = 1 - (1 - f) * DIM
    }

    /** A native sheet is open: Back closes it, and the drawer stays. */
    val sheetShown: Boolean get() = quickAdd.shown || (todayLayer.visibility == View.VISIBLE && current?.menu != null)

    /** The system's own left-edge gesture has this touch: the frame's edge swipe lets go of it. */
    fun yieldEdge() {
        val e = edge ?: return
        edge = null
        if (e.back) backCancelled()
    }

    /** The gesture let go short: everything returns. */
    fun backCancelled() {
        if (!dragging) return
        animate(Tokens.Duration.UI.toLong(), from = over.translationX / width(), to = 0f, onStep = ::backProgress) { dragging = false; settle() }
    }

    /** Back: the page leaves (from where the gesture left it), and the web app goes back. */
    fun back() {
        if (drawerOpen) return closeDrawer()
        if (!dragging) {
            // The web app goes back at once: its picture covers it until `navigated` slides it off
            // (else the screen below shows for a frame first).
            cover()
            goBack()
            return
        }
        animate(Tokens.Duration.UI.toLong(), from = over.translationX / width(), to = 1f, onStep = ::backProgress) {
            dragging = false
            // The page below shows as its picture until the web app reports it painted.
            revealDue = Runnable { settle() }.also { page.postDelayed(it, REVEAL_WAIT_MS) }
            over.visibility = View.GONE
        }
        goBack()
    }

    /** The page's picture over the page, while Back reaches the web app; gone after a moment if no `navigated` comes. */
    private fun cover() {
        if (!hosted || reduceMotion() || stack.below == null || drawerShown) return
        val picture = stack.top?.picture ?: return
        settle()
        over.setImageBitmap(picture)
        over.translationX = 0f
        showOver()
        coverDue = Runnable { coverDue = null; settle() }.also { page.postDelayed(it, COVER_WAIT_MS) }
    }

    /** The web app goes back; before its channel is up, the web view does. */
    /** The sidebar as a drawer over the page, from the rail's menu (calm-mobile). */
    private fun openDrawer() {
        drawerOpen = true
        layout()
    }

    fun closeDrawer() {
        if (!drawerOpen) return
        drawerOpen = false
        layout()
    }

    /** The page as the panel that floats over the list: rounded, raised; flat and square otherwise. */
    private fun floatPage(on: Boolean, density: Float) {
        val radius = Tokens.Radius.SURFACE * density
        for (v in listOf(page, under, over)) {
            v.clipToOutline = on
            v.outlineProvider = if (on) object : android.view.ViewOutlineProvider() {
                override fun getOutline(view: View, outline: android.graphics.Outline) = outline.setRoundRect(0, 0, view.width, view.height, radius)
            } else android.view.ViewOutlineProvider.BACKGROUND
            v.elevation = if (on) 12 * density else 0f
        }
    }

    private fun goBack() {
        val ch = channel()
        if (ch != null) ch.intent("back") {} else (webPage() as? android.webkit.WebView)?.goBack()
    }

    /**
     * The left strip: a swipe to the end pulls the page's drawer in (drawer-follows-finger). With a
     * page that does not know the drag it does what it did (D2): back on a pushed screen, the
     * menu at a tab's root. Returns true while the frame owns the touch.
     */
    fun touch(ev: MotionEvent): Boolean {
        if (ev.actionMasked == MotionEvent.ACTION_DOWN) capture(force = false)
        fingers = ev.pointerCount
        // A native sheet takes its own touches; the edge is the sheet's while it is open.
        if (!hosted || tablet || (sheetShown && edge?.owned != true)) return false
        val density = activity.resources.displayMetrics.density
        val e = edge
        if (e != null && (fingers > 1 || sheetShown)) {
            if (e.owned) dropEdge(e) else edge = null
        }
        when (ev.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                speed?.recycle()
                speed = android.view.VelocityTracker.obtain().apply { addMovement(ev) }
                downX = ev.x
                lastX = ev.x
                // Under a sheet or the open drawer the strip is the page's.
                edge = if (!covered && ev.x - root.paddingLeft <= (if (pull?.follows == true) STRIP_DP else EDGE_DP) * density) EdgeSwipe(ev.x, ev.y) else null
            }
            MotionEvent.ACTION_MOVE -> {
                speed?.addMovement(ev)
                lastX = ev.x
                if (e == null || edge == null) return false
                val dx = ev.x - e.x
                val dy = ev.y - e.y
                if (!e.owned) {
                    if (abs(dy) > SLOP_DP * density && abs(dy) > dx) { edge = null; return false }
                    if (dx < SLOP_DP * density) return false
                    e.owned = true
                    when {
                        pull?.follows == true -> { e.drawer = true; pull?.start(ev.x) }
                        // No picture to drag (none taken yet, reduced motion): Back at once.
                        canGoBack() -> { backStarted(); e.back = dragging; if (!dragging) back() }
                        else -> channel()?.intent("open-drawer") {}
                    }
                }
                if (e.drawer) pull?.move(ev.x) else if (e.back) backProgress(dx / width())
                return true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                edge = null
                if (e == null || !e.owned) return false
                if (e.drawer) {
                    if (ev.actionMasked == MotionEvent.ACTION_UP) pull?.end(ev.x, speed?.run { addMovement(ev); computeCurrentVelocity(1000); xVelocity } ?: 0f)
                    else pull?.cancelSoon()
                }
                if (e.back) {
                    val far = (ev.x - e.x) / width() > COMMIT_FRACTION
                    if (far && ev.actionMasked == MotionEvent.ACTION_UP) back() else backCancelled()
                }
                return true
            }
        }
        return false
    }

    /** Another finger, or a native sheet in the way: the swipe ends where it began, and the rest of the touch does nothing. */
    private fun dropEdge(e: EdgeSwipe) {
        if (e.drawer) pull?.cancel()
        if (e.back) backCancelled()
        e.drawer = false
        e.back = false
    }

    /** A native list leaves a drag to the drawer: the finger is the frame's from here. */
    private fun pulledFromList() {
        val p = pull ?: return
        if (!p.follows || !hosted || tablet || covered || sheetShown || fingers > 1 || edge?.owned == true) return
        edge = EdgeSwipe(downX, 0f).apply { owned = true; drawer = true }
        p.start(lastX, from = downX)
    }

    private class EdgeSwipe(val x: Float, val y: Float) {
        var owned = false
        /** The page's drawer follows it. */
        var drawer = false
        var back = false
    }

    // --- Pictures and animation -------------------------------------------------------------

    /** A picture of the page as soon as nothing moves on it (an animation, a push waiting): Back slides it off later. */
    private fun captureSoon(tries: Int = 10) {
        if (animator != null || revealDue != null || dragging || drawerInPicture()) {
            if (tries > 0) page.postDelayed({ captureSoon(tries - 1) }, CAPTURE_RETRY_MS)
            return
        }
        capture(force = true)
    }

    /** Whether a picture of the page would show its drawer, or the page with its content left out. */
    private fun drawerInPicture() = drawerShown || through != Through.OFF

    /** Keeps a picture of the page as it is now, for the screens that slide over it (at most every 300 ms unless [force]). */
    private fun capture(force: Boolean) {
        if (!hosted || dragging || animator != null || revealDue != null || drawerInPicture()) return
        val now = SystemClock.uptimeMillis()
        if (!force && now - lastCapture < CAPTURE_EVERY_MS) return
        lastCapture = now
        val view = webPage() ?: return
        val route = stack.top?.route ?: return
        val taken = pictures
        Snapshot.capture(activity.window, view) { b ->
            // A picture taken while the page moved on belongs to no screen.
            if (b != null && taken == pictures && stack.top?.route == route) stack.keep(b)
        }
    }

    /** The picture over the page shows at full strength (a cold start's fade may have left it clear). */
    private fun showOver() {
        over.animate().cancel()
        over.alpha = 1f
        over.visibility = View.VISIBLE
    }

    /** Everything back in place: the page shown, the pictures hidden. */
    private fun settle() {
        if (coldShown) return
        animator?.cancel()
        animator = null
        revealDue?.let { page.removeCallbacks(it) }
        revealDue = null
        coverDue?.let { page.removeCallbacks(it) }
        coverDue = null
        page.translationX = 0f
        page.alpha = 1f
        under.visibility = View.GONE
        over.visibility = View.GONE
        under.setImageDrawable(null)
        over.setImageDrawable(null)
    }

    private fun animate(ms: Long, from: Float, to: Float, onStep: (Float) -> Unit, done: () -> Unit) {
        animator?.cancel()
        animator = ValueAnimator.ofFloat(from, to).apply {
            duration = ms
            interpolator = EASE
            addUpdateListener { onStep(it.animatedValue as Float) }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                private var cancelled = false
                override fun onAnimationCancel(animation: android.animation.Animator) { cancelled = true }
                override fun onAnimationEnd(animation: android.animation.Animator) {
                    if (animator === animation) animator = null
                    if (!cancelled) done()
                }
            })
            start()
        }
    }

    private fun width(): Float = page.width.toFloat().coerceAtLeast(1f)

    private fun reduceMotion(): Boolean = Settings.Global.getFloat(activity.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f

    private inline fun <T> read(d: JSONObject?, parse: (JSONObject) -> T): T? = try { d?.let(parse) } catch (e: ContractException) { null }

    companion object {
        /** What an outside Add task does once the web app is ready (#3596, #3643). */
        enum class AddOutside { WAIT, NATIVE, WEB }

        /**
         * Hosted, the native sheet waits for the web app's first `chrome` (its `addTask`);
         * a `chrome` without one (an older web app) opens the web sheet, as does not hosted.
         */
        internal fun addOutside(hosted: Boolean, chromeSeen: Boolean, addTask: Boolean?): AddOutside = when {
            hosted && !chromeSeen -> AddOutside.WAIT
            hosted && addTask == true -> AddOutside.NATIVE
            else -> AddOutside.WEB
        }

        /** Every this many views, the native list's view is kept (2.4). */
        const val KEEP_EVERY = 10
        /** A task's page, which the detail pane shows (D3). */
        const val TASK_ROUTE = "/task/"
        /** Native lists kept besides Today, with their last views (native-lists-android D6). */
        const val LISTS = 4
        const val PICTURES = 8
        /** How long a push waits for the new page's paint before it slides in anyway (D1). */
        const val REVEAL_WAIT_MS = 400L
        const val CAPTURE_RETRY_MS = 100L
        /** The cold start's picture goes after this, whatever the page says. */
        const val COLD_MAX_MS = 6_000L
        /** How long the frame waits for the web view to say it has drawn. */
        const val WEB_DRAW_MAX_MS = 1_000L
        /** How long the bar waits for `covered` once the page has taken it away. */
        const val COVERED_WAIT_MS = 60L
        /** How long the page has to leave its content out before it shows as it is, under its drawer. */
        const val THROUGH_MAX_MS = 400L
        /** How long the page has to draw its content again before it takes its place anyway. */
        const val LEAVE_MAX_MS = 1_000L
        /** How long a page that changed its width is not taken as a picture behind the drawer. */
        const val TURNED_MS = 1_000L
        const val CAPTURE_EVERY_MS = 300L
        /** How long Back's cover waits for the web app's `navigated`. */
        const val COVER_WAIT_MS = 600L
        const val EDGE_DP = 20f
        /** Where the page follows the finger: as the web app's DRAWER_STRIP. */
        const val STRIP_DP = 48f
        const val SLOP_DP = 12f
        const val COMMIT_FRACTION = 0.3f
        /** The screen below moves a third of the way and is dimmed, as the platform's own pushes. */
        const val PARALLAX = 0.3f
        const val DIM = 0.15f
        /** The tablet's task panel (calm-mobile, as the web's): 480 dp wide at most, 12 dp in, and at least 112 dp of the list beside it. */
        const val PANEL_DP = 480
        const val PANEL_INSET_DP = 12
        const val PANEL_ROOM_DP = 112
        private val EASE = Tokens.Ease.CALM.let { PathInterpolator(it.x1, it.y1, it.x2, it.y2) }
    }
}
