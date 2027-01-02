import UIKit
import WebKit
import XCTest
@testable import OpenTodo

/// native-chrome-ios tasks 1.1, 1.3, 1.5: the frame's screens follow the web history (the same
/// cases as the Android app's NavStackTest), the bar's order and names, and the cold start's rules.
final class NavStackTests: XCTestCase {
    private final class Pic {
        let name: String
        init(_ name: String) { self.name = name }
    }

    private var dropped: [String] = []
    private lazy var stack = NavStack<Pic>(pictures: 3) { [unowned self] in dropped.append($0.name) }

    func testTheFirstPageIsShownAsItIs() {
        XCTAssertEqual(stack.navigated("/today", depth: 0, step: .replace), .none)
        XCTAssertEqual(stack.count, 1)
    }

    /// #4197: a place of the bar keeps only its screen, so the edge at its root opens the menu.
    func testAPlaceOfTheBarStartsTheHistoryOver() {
        stack.navigated("/", depth: 0, step: .replace)
        stack.navigated("/task/1", depth: 2, step: .push)
        stack.navigated("/today", depth: 0, step: .push)
        stack.startOver()
        XCTAssertEqual(stack.count, 1)
        XCTAssertEqual(stack.top?.route, "/today")
        XCTAssertNil(stack.below)
        XCTAssertEqual(stack.navigated("/task/2", depth: 2, step: .push), .push)
        XCTAssertEqual(stack.below?.route, "/today")
    }

    func testOnlyAPlainPressOfTheBarStartsOver() {
        typealias S = NavStack<Pic>
        XCTAssertTrue(S.startsOver(pressedAt: 10, now: 10.2, step: .push, depth: 0, barPlace: true))
        XCTAssertFalse(S.startsOver(pressedAt: nil, now: 10.2, step: .push, depth: 0, barPlace: true), "no press, or a hold")
        XCTAssertFalse(S.startsOver(pressedAt: 10, now: 12, step: .push, depth: 0, barPlace: true), "too late")
        XCTAssertFalse(S.startsOver(pressedAt: 10, now: 10.2, step: .push, depth: 2, barPlace: true), "a task")
        XCTAssertFalse(S.startsOver(pressedAt: 10, now: 10.2, step: .pop, depth: 0, barPlace: true), "a step back")
        XCTAssertFalse(S.startsOver(pressedAt: 10, now: 10.2, step: .push, depth: 0, barPlace: false), "no place of the bar")
    }

    func testATaskIsPushedAndBackPopsToTheList() {
        stack.navigated("/upcoming", depth: 0, step: .replace)
        XCTAssertEqual(stack.navigated("/task/a", depth: 2, step: .push), .push)
        XCTAssertEqual(stack.below?.route, "/upcoming")
        XCTAssertEqual(stack.navigated("/upcoming", depth: 0, step: .pop), .pop)
        XCTAssertEqual(stack.count, 1)
        XCTAssertEqual(stack.top?.route, "/upcoming")
    }

    func testALinkInsideAPageIsAPushEvenToAList() {
        stack.navigated("/upcoming", depth: 0, step: .replace)
        stack.navigated("/task/a", depth: 2, step: .push)
        XCTAssertEqual(stack.navigated("/project/p", depth: 0, step: .push), .push)
        XCTAssertEqual(stack.count, 3)
    }

    func testASwitchBetweenListsHasNoMove() {
        stack.navigated("/today", depth: 0, step: .replace)
        XCTAssertEqual(stack.navigated("/upcoming", depth: 0, step: .push), .none)
        XCTAssertEqual(stack.navigated("/today", depth: 0, step: .pop), .none)
    }

    func testARepeatedReportChangesNothing() {
        stack.navigated("/today", depth: 0, step: .replace)
        stack.navigated("/task/a", depth: 2, step: .push)
        XCTAssertEqual(stack.navigated("/task/a", depth: 2, step: .push), .none)
        XCTAssertEqual(stack.count, 2)
    }

    func testAStepBackOverSeveralEntriesDropsTheirPictures() {
        stack.navigated("/today", depth: 0, step: .replace)
        stack.navigated("/settings", depth: 1, step: .push); stack.keep(Pic("settings"))
        stack.navigated("/settings/you", depth: 2, step: .push); stack.keep(Pic("you"))
        XCTAssertEqual(stack.navigated("/today", depth: 0, step: .pop), .pop)
        XCTAssertEqual(stack.count, 1)
        XCTAssertEqual(dropped.sorted(), ["settings", "you"])
    }

    func testAPopToARouteNotOnTheStackReplacesTheTop() {
        stack.navigated("/task/a", depth: 2, step: .replace)
        XCTAssertEqual(stack.navigated("/today", depth: 0, step: .pop), .pop)
        XCTAssertEqual(stack.count, 1)
        XCTAssertEqual(stack.top?.route, "/today")
    }

    func testAtMostThreePicturesAreKeptHere() {
        stack.navigated("/today", depth: 0, step: .replace); stack.keep(Pic("p0"))
        for i in 1...4 {
            stack.navigated("/task/\(i)", depth: 2, step: .push)
            stack.keep(Pic("p\(i)"))
        }
        XCTAssertEqual(dropped, ["p0", "p1"])
        XCTAssertEqual(stack.top?.picture?.name, "p4")
        // A new picture of the same screen replaces its old one.
        stack.keep(Pic("p4b"))
        XCTAssertTrue(dropped.contains("p4"))
    }

    func testForgettingPicturesKeepsTheScreens() {
        stack.navigated("/today", depth: 0, step: .replace); stack.keep(Pic("a"))
        stack.navigated("/task/1", depth: 2, step: .push); stack.keep(Pic("b"))
        stack.forgetPictures()
        XCTAssertEqual(stack.count, 2)
        XCTAssertNil(stack.top?.picture)
        stack.clear()
        XCTAssertEqual(stack.count, 0)
    }

    /// D1: an iPhone with the setting on, over the server's own pages; an iPad or a sign-in page has no frame.
    func testWhereTheFrameIsDrawn() {
        XCTAssertTrue(NavStack<Pic>.framed(setting: true, phone: true, onServerPage: true))
        XCTAssertFalse(NavStack<Pic>.framed(setting: false, phone: true, onServerPage: true))
        XCTAssertFalse(NavStack<Pic>.framed(setting: true, phone: false, onServerPage: true))
        XCTAssertFalse(NavStack<Pic>.framed(setting: true, phone: true, onServerPage: false))
    }
}

@MainActor
final class FrameBarTests: XCTestCase {
    func testTheTabOfARoute() {
        XCTAssertEqual(FrameUi.tabOf("/"), .inbox)
        XCTAssertEqual(FrameUi.tabOf("/?task=1"), .inbox)
        XCTAssertEqual(FrameUi.tabOf("/today#top"), .today)
        XCTAssertEqual(FrameUi.tabOf("/upcoming"), .upcoming)
        XCTAssertEqual(FrameUi.tabOf("/projects"), .projects)
        XCTAssertEqual(FrameUi.tabOf("/project/p"), .projects)
        XCTAssertNil(FrameUi.tabOf("/search"))
    }

    func testThePersonsOrderWithProjectsLast() {
        XCTAssertEqual(FrameUi.order(nil), [.inbox, .today, .upcoming, .projects])
        XCTAssertEqual(FrameUi.order([]), [.inbox, .today, .upcoming, .projects])
        XCTAssertEqual(FrameUi.order([.today, .upcoming, .inbox]), [.today, .upcoming, .inbox, .projects])
        XCTAssertEqual(FrameUi.order([.search, .projects, .upcoming, .upcoming]), [.upcoming, .projects])
        // A web app from before calm-mobile has no Search of its own: the bar keeps it last.
        XCTAssertEqual(FrameUi.order(nil, projects: false), [.inbox, .today, .upcoming, .search])
    }

    func testCountsShowOnTheListsNotOnTheOneOpen() {
        XCTAssertEqual(FrameUi.count(of: .inbox, current: .today, inbox: 3, today: 5), 3)
        XCTAssertEqual(FrameUi.count(of: .today, current: .today, inbox: 3, today: 5), 0)
        XCTAssertEqual(FrameUi.count(of: .upcoming, current: nil, inbox: 3, today: 5), 0)
    }

    func testVoiceOverHearsTheCount() {
        XCTAssertEqual(FrameTabBar.spokenName(.upcoming, count: 0), "Upcoming")
        XCTAssertEqual(FrameTabBar.spokenName(.inbox, count: 1), "Inbox, 1 task")
        XCTAssertEqual(FrameTabBar.spokenName(.today, count: 4), "Today, 4 tasks")
    }

    /// calm-mobile D2: the tabs are icons, so Projects needs its own spoken name and picture.
    func testProjectsHasANameAndAnIcon() {
        XCTAssertEqual(FrameTabBar.spokenName(.projects, count: 0), "Projects")
        XCTAssertEqual(FrameTabBar.icon(.projects), "FrameProjects")
    }

    /// ios-liquid-glass-bar: the bar is glass exactly where iOS has Liquid Glass.
    func testGlassOnlyFromIOS26() {
        if #available(iOS 26.0, *) {
            XCTAssertTrue(FrameGlass.on)
            XCTAssertEqual(FrameGlass.currentTint, "accentText")
        } else {
            XCTAssertFalse(FrameGlass.on)
            XCTAssertEqual(FrameGlass.currentTint, "accent")
        }
    }

    /// tab-bar-places D6: the person's places replace the built-in tabs; a built-in one keeps its tab.
    func testThePersonsPlaces() {
        let ui = FrameUi()
        ui.today = 5
        ui.bar = [ShellBarItem(id: "today", icon: .today, name: "Today"), ShellBarItem(id: "calendar", icon: .calendar, name: "Calendar"),
                  ShellBarItem(id: "view:v1", icon: .view, name: "Next few days"), ShellBarItem(id: "project:p1", name: "Home")]
        ui.barItem = "view:v1"
        let e = ui.entries
        XCTAssertEqual(e.map(\.id), ["today", "calendar", "view:v1", "project:p1"])
        XCTAssertEqual(e.map(\.tab), [.today, nil, nil, nil])
        XCTAssertEqual(e.map(\.icon), ["FrameToday", "FrameCalendar", "FrameView", "FrameView"])
        XCTAssertEqual(e.filter(\.active).map(\.id), ["view:v1"])
        XCTAssertEqual(e[0].spokenName(count: ui.count(of: e[0])), "Today, 5 tasks")
        XCTAssertEqual(e[2].spokenName(count: ui.count(of: e[2])), "Next few days")
        ui.bar = nil
        XCTAssertEqual(ui.entries.map(\.id), ["inbox", "today", "upcoming", "projects"])
    }

    func testTheFrameIsListedOnlyWhereItIsOffered() {
        XCTAssertTrue(Bridge.capabilities(biometric: false, share: true, frame: true).contains("frame"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: true).contains("frame"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: true, surfaces: false, frame: true).contains("frame"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: false, frame: true).contains("frame"))
        // native-list-reorder: lists that send their route with `reorder` come with the frame.
        XCTAssertTrue(Bridge.capabilities(biometric: false, share: true, frame: true).contains("list-reorder"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: true).contains("list-reorder"))
        // native-list-move: rows carried across sections, with the same frame.
        XCTAssertTrue(Bridge.capabilities(biometric: false, share: true, frame: true).contains("list-move"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: true).contains("list-move"))
        // native-list-select: the list selects on the native screen, with the same frame.
        XCTAssertTrue(Bridge.capabilities(biometric: false, share: true, frame: true).contains("list-select"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: true).contains("list-select"))
        // native-row-details: rows with every fact and the notes come with the frame.
        XCTAssertTrue(Bridge.capabilities(biometric: false, share: true, frame: true).contains("row-details"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: true).contains("row-details"))
        XCTAssertTrue(Bridge.capabilities(biometric: false, share: true, frame: true).contains("board-native"))
        // #3642: the phone drawer drawn by a see-through page over the native list.
        XCTAssertTrue(Bridge.capabilities(biometric: false, share: true, frame: true).contains("frame-drawer"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: true).contains("frame-drawer"))
        XCTAssertTrue(Bridge.capabilities(biometric: false, share: true, frame: true).contains("day-picker"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: true).contains("day-picker"))
        // native-projects-task-page: the Projects tab drawn natively comes with the frame.
        XCTAssertTrue(Bridge.capabilities(biometric: false, share: true, frame: true).contains("projects-native"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: true).contains("projects-native"))
    }
}

private final class NoStore: ThemeStore {
    func load() -> String? { nil }
    func save(_ json: String) {}
}

final class MemoryColdStore: ColdStartStore {
    var server: String?
    var build: String?
    var counts: String?
    var route: String?
    var day: String?
}

final class ColdStartTests: XCTestCase {
    private var dir: URL!
    private let store = MemoryColdStore()
    private let counts = ShellCounts(inbox: 2, today: 5, locked: false, tabs: [.today, .inbox, .upcoming])

    override func setUpWithError() throws {
        dir = FileManager.default.temporaryDirectory.appendingPathComponent("cold-\(UUID().uuidString)")
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: dir)
    }

    private func cold(build: String = "1.2.0") -> ColdStart { ColdStart(dir: dir, store: store, build: build) }

    /// The store is written on the main queue once the file is in place.
    private func keep(_ c: ColdStart, route: String = "/today", day: String? = "2026-12-09") {
        c.keep(jpeg: Data([0xFF, 0xD8, 0xFF]), server: "https://todo.example", counts: counts, route: route, day: day)
        c.flush()
        let written = expectation(description: "store")
        DispatchQueue.main.async { written.fulfill() }
        wait(for: [written], timeout: 2)
    }

    /// D4: the native Today's view is read back only with its picture's server and build, and goes with it.
    func testTheKeptViewFollowsThePicturesRules() throws {
        let c = cold()
        keep(c)
        c.keepView(Data("{}".utf8))
        c.flush()
        XCTAssertEqual(c.loadView(server: "https://todo.example"), Data("{}".utf8))
        XCTAssertNil(c.loadView(server: "https://other.example"))
        XCTAssertNil(cold(build: "1.3.0").loadView(server: "https://todo.example"))
        c.keepView(nil)
        c.flush()
        XCTAssertNil(c.loadView(server: "https://todo.example"))
        c.keepView(Data("{}".utf8))
        c.forget()
        c.flush()
        XCTAssertNil(c.loadView(server: "https://todo.example"))
        XCTAssertFalse(FileManager.default.fileExists(atPath: dir.appendingPathComponent(ColdStart.viewFile).path))
    }

    func testAPictureIsReadBackForItsServerAndBuild() throws {
        let c = cold()
        keep(c)
        let (data, read) = try XCTUnwrap(c.loadData(server: "https://todo.example", today: "2026-12-09"))
        XCTAssertEqual(data, Data([0xFF, 0xD8, 0xFF]))
        XCTAssertEqual(read, counts)
        XCTAssertEqual(c.route, "/today")
        XCTAssertNil(c.loadData(server: "https://other.example", today: "2026-12-09"))
        // An update's first launch never shows the old build's page.
        XCTAssertNil(cold(build: "1.3.0").loadData(server: "https://todo.example", today: "2026-12-09"))
    }

    func testAPictureOfTodayIsNotDrawnTheNextDay() {
        let c = cold()
        keep(c)
        XCTAssertNil(c.loadData(server: "https://todo.example", today: "2026-12-10"))
        keep(c, route: "/", day: nil)
        XCTAssertNotNil(c.loadData(server: "https://todo.example", today: "2026-12-10"))
    }

    func testForgettingDeletesThePicture() {
        let c = cold()
        keep(c)
        c.forget()
        c.flush()
        XCTAssertNil(store.server)
        XCTAssertNil(c.loadData(server: "https://todo.example", today: "2026-12-09"))
        XCTAssertFalse(FileManager.default.fileExists(atPath: dir.appendingPathComponent(ColdStart.file).path))
    }

    func testOnlyAListOfAnOpenAccountIsKept() {
        XCTAssertTrue(ColdStart.mayKeep(hosted: true, depth: 0, counts: counts))
        XCTAssertFalse(ColdStart.mayKeep(hosted: false, depth: 0, counts: counts))
        XCTAssertFalse(ColdStart.mayKeep(hosted: true, depth: 2, counts: counts))
        XCTAssertFalse(ColdStart.mayKeep(hosted: true, depth: 0, counts: nil))
        XCTAssertFalse(ColdStart.mayKeep(hosted: true, depth: 0, counts: ShellCounts(inbox: 0, today: 0, locked: true)))
        XCTAssertFalse(ColdStart.mayKeep(hosted: true, depth: 0, counts: ShellCounts(inbox: 1, today: 1, locked: false, encrypted: true)))
    }

    func testTheDayIsTheLocalCalendarDay() {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Rome")!
        // 23:30 UTC on 8 December is already the 9th in Rome.
        let date = Date(timeIntervalSince1970: 1_796_772_600)
        XCTAssertEqual(ColdStart.day(date, calendar: calendar), "2026-12-09")
    }
}

/// native-chrome-ios task 1.4: the frame driven by a fake page over the channel.
@MainActor
final class FrameControllerTests: XCTestCase {
    private final class Settings: FrameSettings {
        var nativeScreens = false
    }

    private var n = 0
    /// Whether the frame animates (most tests run as with Reduce Motion, which moves nothing).
    private var motion = false
    private var web: WKWebView!
    private var sent: [[String: Any]] = []
    private var channel: SurfaceChannel!
    private var settings: Settings!
    private var frame: FrameController!
    private var store: MemoryColdStore!
    private var dir: URL!

    override func setUp() async throws {
        n = 0
        sent = []
        channel = SurfaceChannel { [unowned self] in n += 1; return "m\(n)" }
        settings = Settings()
        store = MemoryColdStore()
        dir = FileManager.default.temporaryDirectory.appendingPathComponent("frame-\(UUID().uuidString)")
        motion = false
        web = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 844))
        frame = FrameController(webView: web, channel: channel, settings: settings,
                                cold: ColdStart(dir: dir, store: store, build: "1"), server: "https://todo.example",
                                theme: KitTheme(store: NoStore()), reduceMotion: { [unowned self] in !motion })
        frame.view.frame = CGRect(x: 0, y: 0, width: 390, height: 844)
        frame.view.layoutIfNeeded()
        channel.connect { [unowned self] json in sent.append(try! JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]) }
    }

    override func tearDown() async throws {
        try? FileManager.default.removeItem(at: dir)
    }

    private func page(_ name: String, _ data: String? = nil) {
        n += 1
        let body = data.map { #","data":\#($0)"# } ?? ""
        channel.receive(#"{"v":2,"id":"p\#(n)","kind":"event","name":"\#(name)"\#(body)}"#)
    }

    private var frames: [[String: Any]] { sent.filter { $0["kind"] as? String == "event" && $0["name"] as? String == "frame" }.compactMap { $0["data"] as? [String: Any] } }

    func testAPageSilentOnTheChannelLetsTheWebAppServeAlone() {
        channel.disconnect()
        settings.nativeScreens = true
        frame.update()
        XCTAssertTrue(frame.hosted)
        // Loaded, and nothing said on the channel by the wait's end: the frame steps aside.
        frame.channelMissed()
        XCTAssertTrue(frame.pageSilent)
        XCTAssertFalse(frame.hosted)
        XCTAssertFalse(frame.canGoBack)
        // The page speaks at last: the frame comes back.
        channel.connect { [unowned self] json in sent.append(try! JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]) }
        page("ready")
        XCTAssertFalse(frame.pageSilent)
        XCTAssertTrue(frame.hosted)
    }

    func testAPageThatSpokeKeepsTheFrame() {
        settings.nativeScreens = true
        frame.update()
        frame.channelMissed()
        XCTAssertFalse(frame.pageSilent)
        XCTAssertTrue(frame.hosted)
    }

    func testANewPageIsTrustedUntilItsOwnWaitEnds() {
        channel.disconnect()
        settings.nativeScreens = true
        frame.update()
        frame.channelMissed()
        XCTAssertFalse(frame.hosted)
        frame.pageChanged()
        XCTAssertFalse(frame.pageSilent)
        XCTAssertTrue(frame.hosted)
    }

    func testReadySendsTheFrameAndTheSettingTurnsItOn() {
        page("ready")
        XCTAssertEqual(frames.last?["setting"] as? Bool, false)
        XCTAssertEqual(frames.last?["hosted"] as? Bool, false)
        XCTAssertFalse(frame.hosted)

        page("frame-setting", #"{"on":true}"#)
        XCTAssertTrue(settings.nativeScreens)
        XCTAssertTrue(frame.hosted)
        XCTAssertEqual(frames.last?["hosted"] as? Bool, true)
        // The bar's room and the home indicator's area, in CSS pixels.
        XCTAssertGreaterThanOrEqual(frames.last?["insetBottom"] as? Int ?? 0, Int(FrameBar.room))
        // Hosted, the frame follows the counts for the bar.
        XCTAssertTrue(sent.contains { $0["kind"] as? String == "subscribe" && $0["name"] as? String == "counts" })
    }

    func testTheBarFollowsChromeCountsAndRoute() throws {
        settings.nativeScreens = true
        page("ready")
        let sub = try XCTUnwrap(sent.first { $0["kind"] as? String == "subscribe" }?["id"] as? String)
        channel.receive(#"{"v":2,"id":"\#(sub)","kind":"answer","seq":0,"data":{"inbox":3,"today":1,"locked":false,"tabs":["today","inbox","upcoming"]}}"#)
        page("chrome", #"{"shown":true,"minimised":false,"add":true}"#)
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        XCTAssertTrue(frame.ui.shown)
        XCTAssertTrue(frame.ui.add)
        XCTAssertEqual(frame.ui.inbox, 3)
        XCTAssertEqual(frame.ui.tabs, [.today, .inbox, .upcoming])
        XCTAssertEqual(frame.ui.current, .today)
        page("chrome", #"{"shown":false,"minimised":false,"add":false}"#)
        XCTAssertFalse(frame.ui.shown)
    }

    func testASignInPageTakesTheFrameAway() {
        settings.nativeScreens = true
        page("ready")
        XCTAssertTrue(frame.hosted)
        frame.serverPage(false)
        XCTAssertFalse(frame.hosted)
        XCTAssertEqual(frames.last?["hosted"] as? Bool, false)
        XCTAssertEqual(frames.last?["insetBottom"] as? Int, 0)
        frame.serverPage(true)
        XCTAssertTrue(frame.hosted)
    }

    func testTheStackFollowsTheHistoryAndStartsOverWithANewPage() {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        page("navigated", #"{"route":"/task/a","canGoBack":true,"depth":2,"step":"push"}"#)
        XCTAssertEqual(frame.screens, 2)
        XCTAssertTrue(frame.canGoBack)
        frame.pageChanged()
        XCTAssertEqual(frame.screens, 0)
        XCTAssertFalse(frame.canGoBack)
    }

    /// Back without a picture to drag (here, Reduce Motion) goes to the web app at once.
    func testBackIsAnIntent() {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        page("navigated", #"{"route":"/task/a","canGoBack":true,"depth":2,"step":"push"}"#)
        frame.backStarted()
        XCTAssertFalse(frame.dragging)
        frame.back()
        XCTAssertEqual(sent.last?["kind"] as? String, "intent")
        XCTAssertEqual(sent.last?["name"] as? String, "back")
    }

    private var lastIntent: [String: Any]? { sent.last { $0["kind"] as? String == "intent" } }

    func testATapAndAHoldAreTheTabIntent() {
        settings.nativeScreens = true
        page("ready")
        frame.tab(.upcoming, hold: false)
        XCTAssertEqual(lastIntent?["name"] as? String, "tab")
        XCTAssertEqual((lastIntent?["args"] as? [String: Any])?["tab"] as? String, "upcoming")
        XCTAssertNil((lastIntent?["args"] as? [String: Any])?["hold"])
        frame.tab(.inbox, hold: true)
        XCTAssertEqual((lastIntent?["args"] as? [String: Any])?["hold"] as? Bool, true)
    }

    private func connect() {
        channel.connect { [unowned self] json in sent.append(try! JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]) }
    }

    private var tabs: [String?] {
        sent.filter { $0["kind"] as? String == "intent" && $0["name"] as? String == "tab" }.map { ($0["args"] as? [String: Any])?["tab"] as? String }
    }

    /// #3746: iOS ended the page; the last tap on the bar goes to the new page once its chrome is up.
    func testATapWhileThePageOpensAgainWaitsForItsChrome() {
        settings.nativeScreens = true
        page("ready")
        channel.disconnect()
        frame.tab(.upcoming, hold: false)
        frame.tab(.inbox, hold: false)
        frame.pageChanged()
        connect()
        page("ready")
        XCTAssertEqual(tabs, [], "the page's chrome is not up yet")
        page("chrome", #"{"shown":true,"minimised":false,"add":true}"#)
        XCTAssertEqual(tabs, ["inbox"], "the last tap, once")
        page("chrome", #"{"shown":true,"minimised":false,"add":true}"#)
        XCTAssertEqual(tabs, ["inbox"])
        frame.tab(.today, hold: false)
        XCTAssertEqual(tabs, ["inbox", "today"], "with the chrome up a tap goes at once")
    }

    /// A lock or a sign-out while the page opens forgets the tap.
    func testALockForgetsTheWaitingTap() {
        settings.nativeScreens = true
        page("ready")
        channel.disconnect()
        frame.tab(.inbox, hold: false)
        frame.pageChanged()
        connect()
        page("locked")
        page("chrome", #"{"shown":true,"minimised":false,"add":true}"#)
        XCTAssertEqual(tabs, [])
    }

    /// D4: the edge at a tab's root opens the page's menu; on a pushed screen it goes back.
    func testTheEdgeOpensTheMenuAtARootAndGoesBackAbove() {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        frame.edgeStarted()
        XCTAssertEqual(lastIntent?["name"] as? String, "open-drawer")
        page("navigated", #"{"route":"/task/a","canGoBack":true,"depth":2,"step":"push"}"#)
        frame.edgeStarted()
        XCTAssertEqual(lastIntent?["name"] as? String, "back")
    }

    /// #4197: after a tab switch the edge at the tab's root opens the menu, not a Back to the tab left.
    func testTheEdgeOpensTheMenuAfterATabSwitch() {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/","canGoBack":false,"depth":0,"step":"replace"}"#)
        frame.tab(.today, hold: false)
        page("navigated", #"{"route":"/today","canGoBack":true,"depth":0,"step":"push"}"#)
        XCTAssertFalse(frame.canGoBack)
        frame.edgeStarted()
        XCTAssertEqual(lastIntent?["name"] as? String, "open-drawer")
        // A task opened from there goes back to Today.
        page("navigated", #"{"route":"/task/a","canGoBack":true,"depth":2,"step":"push"}"#)
        XCTAssertTrue(frame.canGoBack)
        // A list reached by a link, with no press of the bar, is still a screen above.
        page("navigated", #"{"route":"/upcoming","canGoBack":true,"depth":0,"step":"push"}"#)
        XCTAssertTrue(frame.canGoBack)
    }

    private func picture() -> UIImage {
        UIGraphicsImageRenderer(size: CGSize(width: 4, height: 4)).image { ctx in
            UIColor.gray.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 4, height: 4))
        }
    }

    /// Waits for `done`, which animations and the frame's timers make true (a busy simulator runs them late).
    private func until(_ what: String, timeout: TimeInterval = 6, _ done: @escaping () -> Bool) {
        let e = expectation(description: what)
        Task {
            for _ in 0..<Int(timeout * 20) {
                if done() { return e.fulfill() }
                try? await Task.sleep(nanoseconds: 50_000_000)
            }
        }
        wait(for: [e], timeout: timeout + 1)
    }

    private var backs: Int { sent.filter { $0["kind"] as? String == "intent" && $0["name"] as? String == "back" }.count }

    /// #4197: one swipe sends one `back`; with no answer from the page, everything ends in place.
    func testACompletedSwipeSendsOneBackAndEndsInPlace() {
        motion = true
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        frame.keepPicture(picture())
        page("navigated", #"{"route":"/task/a","canGoBack":true,"depth":2,"step":"push"}"#)
        frame.keepPicture(picture())
        frame.backStarted()
        XCTAssertTrue(frame.dragging)
        XCTAssertTrue(web.isHidden)
        frame.back()
        XCTAssertTrue(frame.backing)
        XCTAssertFalse(frame.gestureRecognizerShouldBegin(UIScreenEdgePanGestureRecognizer()), "no second swipe")
        XCTAssertEqual(backs, 1)
        until("in place") { [unowned self] in !frame.backing && !frame.dragging && !web.isHidden }
        XCTAssertTrue(frame.gestureRecognizerShouldBegin(UIScreenEdgePanGestureRecognizer()))
        XCTAssertEqual(backs, 1)
    }

    /// #4197: the page drawn where the swipe went ends the move, and the page is not slid off again.
    func testTheDrawnPageEndsACompletedSwipe() {
        FrameController.backWait = 60
        defer { FrameController.backWait = 1.5 }
        motion = true
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        frame.keepPicture(picture())
        page("navigated", #"{"route":"/task/a","canGoBack":true,"depth":2,"step":"push"}"#)
        frame.keepPicture(picture())
        frame.backStarted()
        frame.back()
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"pop"}"#)
        XCTAssertTrue(frame.backing, "still the swipe's own move")
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"pop","painted":true}"#)
        // Long before `backWait`, lengthened here, would end it anyway.
        until("in place") { [unowned self] in !frame.backing && !web.isHidden }
    }

    /// #4197: a native list that leaves is hidden under its moving picture, also when a new view
    /// arrives mid-drag, and shows again when the swipe is let go short.
    func testTheLeavingListIsOnlyItsPicture() throws {
        motion = true
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/","canGoBack":false,"depth":0,"step":"replace","list":false}"#)
        frame.keepPicture(picture())
        page("navigated", #"{"route":"/project/home","canGoBack":true,"depth":0,"step":"push","list":true}"#)
        try answer(try XCTUnwrap(listSub("/project/home")), "list-project.json")
        XCTAssertTrue(frame.listShown)
        frame.keepPicture(picture())
        frame.backStarted()
        XCTAssertTrue(frame.dragging)
        XCTAssertFalse(frame.listShown)
        frame.showToday()
        XCTAssertFalse(frame.listShown, "a new view does not bring it back mid-drag")
        frame.backCancelled()
        until("back in place") { [unowned self] in !frame.dragging && frame.listShown }
    }

    /// #4197: a swipe interrupted by a new page leaves no flag set.
    func testANewPageEndsASwipe() {
        motion = true
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        frame.keepPicture(picture())
        page("navigated", #"{"route":"/task/a","canGoBack":true,"depth":2,"step":"push"}"#)
        frame.keepPicture(picture())
        frame.backStarted()
        frame.back()
        frame.pageChanged()
        XCTAssertFalse(frame.dragging)
        XCTAssertFalse(frame.backing)
        XCTAssertFalse(web.isHidden)
    }

    /// #4198: a tap the page turned down for want of its chrome goes again with the chrome, once.
    func testATapTurnedDownForWantOfChromeGoesAgainOnce() throws {
        settings.nativeScreens = true
        page("ready")
        page("chrome", #"{"shown":true,"minimised":false,"add":true}"#)
        frame.tab(.upcoming, hold: false)
        let id = try XCTUnwrap(sent.last { $0["kind"] as? String == "intent" }?["id"] as? String)
        XCTAssertEqual(tabs, ["upcoming"])
        channel.receive(#"{"v":2,"id":"\#(id)","kind":"answer","error":{"code":"not-found","message":"no hosted chrome"}}"#)
        XCTAssertEqual(tabs, ["upcoming", "upcoming"], "the chrome is up: again at once")
        let again = try XCTUnwrap(sent.last { $0["kind"] as? String == "intent" }?["id"] as? String)
        channel.receive(#"{"v":2,"id":"\#(again)","kind":"answer","error":{"code":"not-found","message":"no hosted chrome"}}"#)
        page("chrome", #"{"shown":true,"minimised":false,"add":true}"#)
        XCTAssertEqual(tabs, ["upcoming", "upcoming"], "only once")
    }

    /// D6: the launch draws the last list's picture; it goes when the page is on another screen.
    func testTheColdPictureGoesWhenThePageIsElsewhere() throws {
        settings.nativeScreens = true
        let jpeg = try XCTUnwrap(UIGraphicsImageRenderer(size: CGSize(width: 4, height: 4)).image { ctx in
            UIColor.red.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 4, height: 4))
        }.jpegData(compressionQuality: 0.8))
        store.server = "https://todo.example"
        store.build = "1"
        store.route = "/"
        store.counts = #"{"inbox":2,"today":1,"locked":false}"#
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try jpeg.write(to: dir.appendingPathComponent(ColdStart.file))
        XCTAssertTrue(frame.coldStart())
        XCTAssertTrue(frame.coldShowing)
        XCTAssertTrue(frame.ui.shown)
        XCTAssertEqual(frame.ui.inbox, 2)
        page("navigated", #"{"route":"/upcoming","canGoBack":false,"depth":0,"step":"replace"}"#)
        XCTAssertFalse(frame.coldShowing)
        // The launch opened another screen: the next one will not show this picture.
        XCTAssertNil(store.server)
    }

    /// A tap on the launch's picture shows the page once it has drawn the same screen, before its tasks are in.
    func testATapLiftsTheColdPictureOnceThePageHasDrawn() throws {
        settings.nativeScreens = true
        let jpeg = try XCTUnwrap(UIGraphicsImageRenderer(size: CGSize(width: 4, height: 4)).image { ctx in
            UIColor.red.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 4, height: 4))
        }.jpegData(compressionQuality: 0.8))
        store.server = "https://todo.example"
        store.build = "1"
        store.route = "/"
        store.counts = #"{"inbox":2,"today":1,"locked":false}"#
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try jpeg.write(to: dir.appendingPathComponent(ColdStart.file))
        XCTAssertTrue(frame.coldStart())
        // Before the page has drawn, a tap changes nothing: there is nothing under the picture.
        frame.coldTapped()
        XCTAssertTrue(frame.coldShowing)
        page("navigated", #"{"route":"/","canGoBack":false,"depth":0,"step":"replace","painted":true}"#)
        // The page counts as drawn two display frames later, or after `webDrawMax` at most, on a timer
        // that a busy simulator can run late: tap until it lifts, and check it never lifts on its own.
        let lifted = expectation(description: "lifted")
        Task {
            for _ in 0..<50 {
                try? await Task.sleep(nanoseconds: 100_000_000)
                XCTAssertTrue(frame.coldShowing)
                frame.coldTapped()
                if !frame.coldShowing { return lifted.fulfill() }
            }
        }
        wait(for: [lifted], timeout: FrameController.webDrawMax + 6)
        XCTAssertFalse(frame.coldShowing)
    }

    func testALockForgetsTheColdStart() {
        store.server = "https://todo.example"
        store.build = "1"
        settings.nativeScreens = true
        page("ready")
        page("locked")
        XCTAssertNil(store.server)
    }

    // MARK: - The native Today (native-today-ios)

    private func fixture(_ name: String) throws -> String {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("contract/fixtures").appendingPathComponent(name)
        let f = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        return try XCTUnwrap(f["data"] as? String)
    }

    private var todaySub: String? { sent.last { $0["kind"] as? String == "subscribe" && $0["name"] as? String == "today" }?["id"] as? String }

    /// D3: on Today the native list stands in for the page, steps aside while the page covers it,
    /// and a row's tap is the web app's `navigate`.
    func testTodayIsDrawnNativelyUntilThePageCoversIt() throws {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        let sub = try XCTUnwrap(todaySub)
        // Waiting for its first view, the list's canvas shows rather than the page.
        XCTAssertTrue(frame.listShown)
        let data = try fixture("today-seeded.json")
        channel.receive(#"{"v":2,"id":"\#(sub)","kind":"answer","seq":0,"data":\#(data)}"#)
        XCTAssertTrue(frame.listShown)
        XCTAssertNotNil(frame.today.view)

        page("covered", #"{"covered":true}"#)
        XCTAssertFalse(frame.listShown)
        page("covered", #"{"covered":false}"#)
        XCTAssertTrue(frame.listShown)

        frame.today.open("/task/call")
        XCTAssertEqual(lastIntent?["name"] as? String, "navigate")
        XCTAssertEqual((lastIntent?["args"] as? [String: Any])?["route"] as? String, "/task/call")
        page("navigated", #"{"route":"/task/call","canGoBack":true,"depth":1,"step":"push"}"#)
        XCTAssertFalse(frame.listShown)
        XCTAssertTrue(sent.contains { $0["kind"] as? String == "unsubscribe" && $0["id"] as? String == sub })
        // Back on Today it shows again, with the view it had.
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"pop"}"#)
        XCTAssertTrue(frame.listShown)
    }

    /// #3881: a sheet open when the page went (the app in the background, the page reloaded) never
    /// says it closed; the new page starts uncovered, and Today is drawn again each time it comes back.
    func testTodayComesBackAfterThePageReloadsUnderASheet() throws {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        let data = try fixture("today-seeded.json")
        let first = try XCTUnwrap(todaySub)
        channel.receive(#"{"v":2,"id":"\#(first)","kind":"answer","seq":0,"data":\#(data)}"#)
        XCTAssertTrue(frame.listShown)
        page("covered", #"{"covered":true}"#)
        XCTAssertFalse(frame.listShown)
        // The page goes while the sheet is open, and a new one loads.
        channel.disconnect()
        frame.pageChanged()
        connect()
        page("ready")
        for _ in 0..<3 {
            page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
            let sub = try XCTUnwrap(todaySub)
            channel.receive(#"{"v":2,"id":"\#(sub)","kind":"answer","seq":0,"data":\#(data)}"#)
            XCTAssertTrue(frame.listShown, "Today drawn natively again")
            page("navigated", #"{"route":"/upcoming","canGoBack":false,"depth":0,"step":"replace"}"#)
            XCTAssertFalse(frame.listShown)
        }
    }

    func testALockedTodayLeavesThePage() throws {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        let sub = try XCTUnwrap(todaySub)
        let data = try fixture("today-locked.json")
        channel.receive(#"{"v":2,"id":"\#(sub)","kind":"answer","seq":0,"data":\#(data)}"#)
        XCTAssertFalse(frame.listShown)
    }

    func testAnotherTabHasNoNativeList() {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/upcoming","canGoBack":false,"depth":0,"step":"replace"}"#)
        XCTAssertFalse(frame.listShown)
        XCTAssertNil(todaySub)
    }

    /// D4: a launch draws the kept Today, and a complete made before the page is up is sent once it is.
    func testALaunchDrawsTheKeptTodayAndItsIntentsWaitForThePage() throws {
        settings.nativeScreens = true
        let jpeg = try XCTUnwrap(UIGraphicsImageRenderer(size: CGSize(width: 4, height: 4)).image { ctx in
            UIColor.red.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 4, height: 4))
        }.jpegData(compressionQuality: 0.8))
        store.server = "https://todo.example"
        store.build = "1"
        store.route = "/today"
        store.day = ColdStart.day()
        store.counts = #"{"inbox":2,"today":3,"locked":false}"#
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try jpeg.write(to: dir.appendingPathComponent(ColdStart.file))
        let kept = try fixture("today-seeded.json")
        try Data(kept.utf8).write(to: dir.appendingPathComponent(ColdStart.viewFile))

        channel.disconnect()
        XCTAssertTrue(frame.coldStart())
        XCTAssertTrue(frame.listShown)
        XCTAssertFalse(frame.coldShowing, "the list itself, not its picture")
        XCTAssertTrue(frame.ui.shown)
        let call = try XCTUnwrap(frame.today.view?.sections[1].rows[0])
        frame.today.act(try XCTUnwrap(call.actions.first { $0.id == "complete" }), section: "today")
        XCTAssertFalse(frame.today.items.contains { $0.id == "row:call" })

        channel.connect { [unowned self] json in sent.append(try! JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]) }
        page("ready")
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        XCTAssertEqual(sent.filter { $0["kind"] as? String == "intent" && $0["name"] as? String == "task" }.count, 1)
        XCTAssertTrue(frame.listShown)
    }

    // MARK: - The native lists (native-lists-ios)

    private func listSub(_ route: String) -> String? {
        sent.last { $0["kind"] as? String == "subscribe" && $0["name"] as? String == "list" && ($0["args"] as? [String: Any])?["route"] as? String == route }?["id"] as? String
    }

    private func answer(_ sub: String, _ fixtureName: String) throws {
        let data = try fixture(fixtureName)
        channel.receive(#"{"v":2,"id":"\#(sub)","kind":"answer","seq":0,"data":\#(data)}"#)
    }

    /// D1: a route the page says is a list is drawn natively, a board is not, and a list shown
    /// before is drawn at once on the way back.
    func testTheListsAreNativeByRoute() throws {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/","canGoBack":false,"depth":0,"step":"replace","list":true}"#)
        try answer(try XCTUnwrap(listSub("/")), "list-inbox.json")
        XCTAssertEqual(frame.shownList, "/")

        page("navigated", #"{"route":"/project/home","canGoBack":false,"depth":0,"step":"replace","list":false}"#)
        XCTAssertNil(frame.shownList, "a board is the web page")
        XCTAssertNil(listSub("/project/home"))

        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        XCTAssertEqual(frame.currentList?.route, nil)
        // Only the list shown follows its view.
        XCTAssertTrue(sent.contains { $0["kind"] as? String == "unsubscribe" && $0["id"] as? String == listSub("/") })

        page("navigated", #"{"route":"/","canGoBack":false,"depth":0,"step":"replace","list":true}"#)
        XCTAssertEqual(frame.shownList, "/", "drawn from its last view at once")
        XCTAssertNotNil(frame.currentList?.view)
    }

    /// The list's own page over it (its completed tasks in full): the page shows until the route changes.
    func testTheListsOwnPageShowsOverIt() throws {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/project/home","canGoBack":false,"depth":0,"step":"replace","list":true}"#)
        try answer(try XCTUnwrap(listSub("/project/home")), "list-project.json")
        XCTAssertEqual(frame.shownList, "/project/home")
        frame.currentList?.open("/project/home")
        XCTAssertNil(frame.shownList)
        page("navigated", #"{"route":"/","canGoBack":false,"depth":0,"step":"replace","list":true}"#)
        page("navigated", #"{"route":"/project/home","canGoBack":false,"depth":0,"step":"replace","list":true}"#)
        XCTAssertEqual(frame.shownList, "/project/home")
    }

    /// D2: a launch draws the kept project from its view, for its route.
    func testALaunchDrawsTheKeptList() throws {
        settings.nativeScreens = true
        let jpeg = try XCTUnwrap(UIGraphicsImageRenderer(size: CGSize(width: 4, height: 4)).image { ctx in
            UIColor.red.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 4, height: 4))
        }.jpegData(compressionQuality: 0.8))
        store.server = "https://todo.example"
        store.build = "1"
        store.route = "/project/home"
        store.counts = #"{"inbox":2,"today":3,"locked":false}"#
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try jpeg.write(to: dir.appendingPathComponent(ColdStart.file))
        let kept = try fixture("list-project.json")
        try Data(kept.utf8).write(to: dir.appendingPathComponent(ColdStart.viewFile))
        XCTAssertTrue(frame.coldStart())
        XCTAssertEqual(frame.shownList, "/project/home")
        XCTAssertFalse(frame.coldShowing)
    }

    /// #3864: a share opens the capture screen, which the web app draws without its shell and so
    /// never says where it is. The list a launch draws from its kept view steps aside for it.
    func testAShareAtLaunchUncoversTheCaptureScreen() throws {
        settings.nativeScreens = true
        let jpeg = try XCTUnwrap(UIGraphicsImageRenderer(size: CGSize(width: 4, height: 4)).image { ctx in
            UIColor.red.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 4, height: 4))
        }.jpegData(compressionQuality: 0.8))
        store.server = "https://todo.example"
        store.build = "1"
        store.route = "/project/home"
        store.counts = #"{"inbox":2,"today":3,"locked":false}"#
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try jpeg.write(to: dir.appendingPathComponent(ColdStart.file))
        let kept = try fixture("list-project.json")
        try Data(kept.utf8).write(to: dir.appendingPathComponent(ColdStart.viewFile))
        channel.disconnect()
        XCTAssertTrue(frame.coldStart())
        XCTAssertEqual(frame.shownList, "/project/home")
        // The capture screen commits: no `ready` or `navigated` will ever come from it.
        frame.pageChanged()
        frame.serverPage(false)
        XCTAssertNil(frame.shownList)
        XCTAssertFalse(frame.coldShowing)
        XCTAssertFalse(frame.hosted)
    }

    /// #3864, with only the launch's picture kept: it goes at once, not after its deadline.
    func testAShareAtLaunchLiftsThePicture() throws {
        settings.nativeScreens = true
        let jpeg = try XCTUnwrap(UIGraphicsImageRenderer(size: CGSize(width: 4, height: 4)).image { ctx in
            UIColor.red.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 4, height: 4))
        }.jpegData(compressionQuality: 0.8))
        store.server = "https://todo.example"
        store.build = "1"
        store.route = "/"
        store.counts = #"{"inbox":2,"today":1,"locked":false}"#
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try jpeg.write(to: dir.appendingPathComponent(ColdStart.file))
        XCTAssertTrue(frame.coldStart())
        XCTAssertTrue(frame.coldShowing)
        frame.pageChanged()
        frame.serverPage(false)
        XCTAssertFalse(frame.coldShowing)
        XCTAssertFalse(frame.hosted)
    }

    /// #3864 with the app open on a native list: the capture screen loads over it, and the list goes.
    func testAShareWhileAListIsOpenUncoversTheCaptureScreen() throws {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/project/home","canGoBack":false,"depth":0,"step":"replace","list":true}"#)
        try answer(try XCTUnwrap(listSub("/project/home")), "list-project.json")
        XCTAssertEqual(frame.shownList, "/project/home")
        frame.pageChanged()
        frame.serverPage(false)
        XCTAssertNil(frame.shownList)
        XCTAssertFalse(frame.hosted)
    }

    // MARK: - The native quick add (native-quick-add-ios)

    private func intents(_ name: String) -> [[String: Any]] { sent.filter { $0["kind"] as? String == "intent" && $0["name"] as? String == name } }
    private var addQueries: [[String: Any]] { sent.filter { $0["kind"] as? String == "query" && $0["name"] as? String == "quick-add" } }

    /// D4: the add button opens the native sheet where it adds a task, and the web sheet elsewhere.
    func testTheAddButtonOpensTheNativeSheetWhereItAddsATask() {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/project/home","canGoBack":false,"depth":0,"step":"replace","list":true}"#)
        page("chrome", #"{"shown":true,"minimised":false,"add":true,"addTask":true}"#)
        frame.add()
        XCTAssertTrue(frame.quickAdd.shown)
        XCTAssertFalse(frame.ui.shown, "the bar steps aside for the sheet")
        XCTAssertEqual((addQueries.last?["args"] as? [String: Any])?["route"] as? String, "/project/home")
        XCTAssertTrue(intents("open-quick-add").isEmpty)
        frame.quickAdd.close()
        XCTAssertTrue(frame.ui.shown)

        // Notes: the add button adds a note, in the web sheet.
        page("chrome", #"{"shown":true,"minimised":false,"add":true,"addTask":false}"#)
        frame.add()
        XCTAssertFalse(frame.quickAdd.shown)
        XCTAssertEqual(intents("open-quick-add").count, 1)
    }

    /// D4: the Inbox hold goes to the Inbox and opens the sheet over it; an older web app keeps the hold.
    func testTheInboxHoldOpensTheSheetOverTheInbox() {
        settings.nativeScreens = true
        page("ready")
        page("chrome", #"{"shown":true,"minimised":false,"add":true}"#)
        frame.hold(.inbox)
        XCTAssertEqual((intents("tab").last?["args"] as? [String: Any])?["hold"] as? Bool, true)
        XCTAssertFalse(frame.quickAdd.shown)

        page("chrome", #"{"shown":true,"minimised":false,"add":true,"addTask":true}"#)
        frame.hold(.inbox)
        XCTAssertNil((intents("tab").last?["args"] as? [String: Any])?["hold"])
        XCTAssertTrue(frame.quickAdd.shown)
        XCTAssertEqual((addQueries.last?["args"] as? [String: Any])?["route"] as? String, "/")
    }

    /// D4: a locked answer gives way to the web sheet, and a lock drops the line.
    func testALockedAccountsAddOpensTheWebSheet() throws {
        settings.nativeScreens = true
        page("ready")
        page("chrome", #"{"shown":true,"minimised":false,"add":true,"addTask":true}"#)
        frame.add()
        let q = try XCTUnwrap(addQueries.last?["id"] as? String)
        let data = try fixture("quick-add-plain.json").replacingOccurrences(of: #""locked":false"#, with: #""locked":true"#)
        channel.receive(#"{"v":2,"id":"\#(q)","kind":"answer","data":\#(data)}"#)
        XCTAssertFalse(frame.quickAdd.shown)
        XCTAssertEqual(intents("open-quick-add").count, 1)

        page("chrome", #"{"shown":true,"minimised":false,"add":true,"addTask":true}"#)
        frame.add()
        frame.quickAdd.edit(text: "Secret", caret: 6)
        page("locked")
        XCTAssertFalse(frame.quickAdd.shown)
        XCTAssertEqual(frame.quickAdd.text, "")
    }

    /// #4198: the list's menu button waits for the page's chrome as a tab does, so a tap while
    /// the page opens again is not answered "no hosted chrome" and lost.
    func testTheMenuButtonWaitsForThePagesChromeAsTheTabsDo() throws {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/project/home","canGoBack":false,"depth":0,"step":"replace","list":true}"#)
        let list = try XCTUnwrap(frame.currentList)
        XCTAssertNotNil(list.drawerWanted)
        channel.disconnect()
        frame.pageChanged()
        list.drawer()
        connect()
        page("ready")
        XCTAssertTrue(intents("open-drawer").isEmpty, "the page's chrome is not up yet")
        page("chrome", #"{"shown":true,"minimised":false,"add":true}"#)
        XCTAssertEqual(intents("open-drawer").count, 1, "once the chrome is up")
    }

    /// D4: a section's "+" in a native list opens the sheet for that section.
    func testASectionsPlusOpensTheSheetForItsSection() throws {
        settings.nativeScreens = true
        page("ready")
        page("navigated", #"{"route":"/project/home","canGoBack":false,"depth":0,"step":"replace","list":true}"#)
        let list = try XCTUnwrap(frame.currentList)
        let add = try XCTUnwrap(list.addWanted)
        add("section:s-later")
        XCTAssertTrue(frame.quickAdd.shown)
        let args = try XCTUnwrap(addQueries.last?["args"] as? [String: Any])
        XCTAssertEqual(args["route"] as? String, "/project/home")
        XCTAssertEqual(args["section"] as? String, "section:s-later")
    }

    func testNoColdStartWithoutAPictureOrTheSetting() {
        XCTAssertFalse(frame.coldStart())
        settings.nativeScreens = true
        XCTAssertFalse(frame.coldStart())
        XCTAssertFalse(frame.coldShowing)
    }

    /// An iPad-wide window waits for the sidebar's view with the phone's layout: a layout must not
    /// ask for another one, or the main thread lays out forever and the app takes no touch.
    func testAWideWindowWaitingForTheSidebarLaysOutOnce() {
        settings.nativeScreens = true
        page("ready")
        frame.view.frame = CGRect(x: 0, y: 0, width: 1024, height: 768)
        frame.view.layoutIfNeeded()
        XCTAssertFalse(frame.tablet, "no sidebar view yet")
        XCTAssertFalse(frame.view.layer.needsLayout())
        frame.view.layoutIfNeeded()
        XCTAssertFalse(frame.view.layer.needsLayout())
    }

    /// #3623: a field being typed in keeps a hardware keyboard's keys, a native one or the page's
    /// (its search); with nothing focused the frame passes keys on to the page's shortcuts.
    func testAFieldBeingTypedInKeepsTheKeyboard() {
        final class PageContent: UIView { override var canBecomeFirstResponder: Bool { true } }
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 1024, height: 768))
        let root = UIView(frame: window.bounds), page = UIView(frame: window.bounds)
        let native = UITextField(), content = PageContent()
        window.addSubview(root)
        root.addSubview(page)
        root.addSubview(native)
        page.addSubview(content)
        window.makeKeyAndVisible()
        XCTAssertFalse(FrameController.typing(in: root, page: page), "nothing focused")
        XCTAssertTrue(native.becomeFirstResponder())
        XCTAssertTrue(FrameController.typing(in: root, page: page), "the quick-add line")
        XCTAssertTrue(content.becomeFirstResponder())
        XCTAssertTrue(FrameController.typing(in: root, page: page), "the page's own search")
        content.resignFirstResponder()
        XCTAssertFalse(FrameController.typing(in: root, page: page))
        window.isHidden = true
    }

    /// The native list is drawn edge to edge; on a phone nothing keeps room over it.
    func testTheListFillsTheFrame() {
        frame.view.frame = CGRect(x: 0, y: 0, width: 390, height: 844)
        frame.view.layoutIfNeeded()
        XCTAssertEqual(frame.view.list?.bounds.size, frame.view.bounds.size)
        XCTAssertEqual(frame.view.listInsets, .zero)
    }

    /// An iPhone Duo's outer display (status bar on the side): the bar stands in the system's own
    /// column under the status bar's items, so the page and the list lose that column once, not a
    /// strip of the bar's own beside it as well.
    func testListsKeepRoomOnlyForABarAtTheBottom() {
        // #4200: the room after a native list's last row follows the bar, as the page's `insetBottom` does.
        XCTAssertEqual(FrameController.listBottom(hosted: true, tablet: false, side: .bottom), FrameBar.room)
        XCTAssertEqual(FrameController.listBottom(hosted: true, tablet: false, side: .right), 0)
        XCTAssertEqual(FrameController.listBottom(hosted: true, tablet: false, side: .left), 0)
        XCTAssertEqual(FrameController.listBottom(hosted: true, tablet: true, side: .bottom), 0, "a tablet has no tab bar")
        XCTAssertEqual(FrameController.listBottom(hosted: false, tablet: false, side: .bottom), 0)
    }

    func testASideBarStandsInTheSystemsStrip() {
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 466, height: 678))
        let root = UIViewController()
        root.additionalSafeAreaInsets = UIEdgeInsets(top: 0, left: 0, bottom: 0, right: 84)
        window.rootViewController = root
        window.makeKeyAndVisible()
        frame.view.edgeOverride = .trailing
        frame.view.frame = root.view.bounds
        root.view.addSubview(frame.view)
        frame.view.layoutIfNeeded()
        let safe = frame.view.safeAreaInsets.right
        XCTAssertEqual(frame.view.side, .right)
        XCTAssertGreaterThanOrEqual(safe, 84)
        XCTAssertEqual(frame.view.listInsets.right, 0, "the list keeps the safe area itself, nothing more")
        XCTAssertEqual(frame.view.listInsets.left, 0)
        XCTAssertEqual(frame.view.page.bounds.width, 466 - safe)
        if let bar = frame.view.bar { XCTAssertEqual(bar.frame.minX, 466 - safe, "the bar's host is the system's column") }
        frame.view.removeFromSuperview()
        window.isHidden = true
    }

    /// Where the side's safe area is narrower than the bar, the bar's strip keeps its own width.
    func testASideBarKeepsItsStripWhereTheSafeAreaIsNarrow() {
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: 466, height: 678))
        let root = UIViewController()
        window.rootViewController = root
        window.makeKeyAndVisible()
        frame.view.edgeOverride = .trailing
        frame.view.frame = root.view.bounds
        root.view.addSubview(frame.view)
        frame.view.layoutIfNeeded()
        let safe = frame.view.safeAreaInsets.right
        XCTAssertEqual(frame.view.side, .right)
        XCTAssertEqual(frame.view.page.bounds.width, 466 - max(FrameBar.strip, safe))
        XCTAssertEqual(frame.view.listInsets.right, max(FrameBar.strip, safe) - safe)
        frame.view.removeFromSuperview()
        window.isHidden = true
    }

    /// #3622: on a tablet a web page is drawn under the rail to the window's edge, with the rail's room as its inset.
    func testATabletPageReachesTheEdgeUnderTheRail() {
        frame.view.frame = CGRect(x: 0, y: 0, width: 1024, height: 768)
        frame.view.tablet = (FrameRail.room, nil)
        frame.view.layoutIfNeeded()
        XCTAssertEqual(frame.view.page.bounds.width, 1024)
        XCTAssertEqual(frame.view.pageInsets.left, FrameRail.room)
        frame.view.tablet = (FrameRail.room, 480)
        frame.view.layoutIfNeeded()
        XCTAssertEqual(frame.view.page.bounds.width, 480, "a task's panel keeps its own width")
        XCTAssertEqual(frame.view.pageInsets, .zero)
    }

    func testTheSameDrawerStateAsksForNoLayout() {
        frame.view.layoutIfNeeded()
        frame.view.drawerOpen = false
        XCTAssertFalse(frame.view.layer.needsLayout())
        frame.view.drawerOpen = true
        XCTAssertTrue(frame.view.layer.needsLayout())
    }
}

/// duo-side-bar: the bar or the rail goes where Apple's iPhone Duo guidance puts bars.
final class FrameSideTests: XCTestCase {
    func testTheSystemsEdgeWins() {
        XCTAssertEqual(FrameSide.of(edge: .trailing, rtl: false, tablet: false, phone: true, portrait: true), .right, "the outer display")
        XCTAssertEqual(FrameSide.of(edge: .trailing, rtl: false, tablet: true, phone: true, portrait: false), .right, "the inner display sideways")
        XCTAssertEqual(FrameSide.of(edge: .leading, rtl: false, tablet: false, phone: true, portrait: true), .left, "an app on the left in split view")
        XCTAssertEqual(FrameSide.of(edge: .trailing, rtl: true, tablet: false, phone: true, portrait: true), .left)
    }

    func testWithoutAnEdgeNothingMovesButTheInnerDisplayUpright() {
        XCTAssertEqual(FrameSide.of(edge: .none, rtl: false, tablet: false, phone: true, portrait: true), .bottom, "an iPhone")
        XCTAssertEqual(FrameSide.of(edge: .none, rtl: false, tablet: true, phone: false, portrait: true), .left, "an iPad upright")
        XCTAssertEqual(FrameSide.of(edge: .none, rtl: false, tablet: true, phone: true, portrait: false), .left, "a large iPhone sideways")
        XCTAssertEqual(FrameSide.of(edge: .none, rtl: false, tablet: true, phone: true, portrait: true), .bottom, "the inner display upright")
    }

    /// The phone's drawer over a native list (#3642): the see-through page goes over the list while
    /// the drawer is open, and under it again after.
    @MainActor
    func testThePhonesDrawerDrawsThePageOverTheList() {
        XCTAssertEqual(FrameHostView.phoneOrder(pageOverList: false), [.under, .page, .list, .over])
        XCTAssertEqual(FrameHostView.phoneOrder(pageOverList: true), [.under, .list, .page, .over])
        let page = UIView(), list = UIView()
        let host = FrameHostView(page: page)
        host.list = list
        host.frame = CGRect(x: 0, y: 0, width: 390, height: 844)
        host.layoutIfNeeded()
        XCTAssertLessThan(host.subviews.firstIndex(of: page)!, host.subviews.firstIndex(of: list)!, "the list over the page")
        host.pageOverList = true
        host.layoutIfNeeded()
        XCTAssertGreaterThan(host.subviews.firstIndex(of: page)!, host.subviews.firstIndex(of: list)!, "the page and its drawer over the list")
        host.pageOverList = false
        host.layoutIfNeeded()
        XCTAssertLessThan(host.subviews.firstIndex(of: page)!, host.subviews.firstIndex(of: list)!, "the list back over the page")
    }
}
