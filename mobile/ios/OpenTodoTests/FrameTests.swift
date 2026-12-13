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

    /// Width-based phone frame rule (matching Android's 600 dp threshold): active on compact phone widths
    /// including iPhone Duo's 466 pt outer display, and inactive at 600 pt and above (iPhone Duo's
    /// 669×951 pt portrait / 951×669 pt landscape inner display, or iPad).
    func testWhereTheFrameIsDrawn() {
        XCTAssertTrue(NavStack<Pic>.framed(setting: true, widthPt: 390, onServerPage: true))
        XCTAssertTrue(NavStack<Pic>.framed(setting: true, widthPt: 466, onServerPage: true))
        XCTAssertTrue(NavStack<Pic>.framed(setting: true, widthPt: 599, onServerPage: true))
        XCTAssertFalse(NavStack<Pic>.framed(setting: true, widthPt: 0, onServerPage: true))
        XCTAssertFalse(NavStack<Pic>.framed(setting: true, widthPt: 600, onServerPage: true))
        XCTAssertFalse(NavStack<Pic>.framed(setting: true, widthPt: 669, onServerPage: true))
        XCTAssertFalse(NavStack<Pic>.framed(setting: true, widthPt: 951, onServerPage: true))
        XCTAssertFalse(NavStack<Pic>.framed(setting: false, widthPt: 390, onServerPage: true))
        XCTAssertFalse(NavStack<Pic>.framed(setting: true, widthPt: 390, onServerPage: false))
    }
}

@MainActor
final class FrameBarTests: XCTestCase {
    func testTheTabOfARoute() {
        XCTAssertEqual(FrameUi.tabOf("/"), .inbox)
        XCTAssertEqual(FrameUi.tabOf("/?task=1"), .inbox)
        XCTAssertEqual(FrameUi.tabOf("/today#top"), .today)
        XCTAssertEqual(FrameUi.tabOf("/upcoming"), .upcoming)
        XCTAssertNil(FrameUi.tabOf("/project/p"))
        XCTAssertNil(FrameUi.tabOf("/search"))
    }

    func testThePersonsOrderWithSearchLast() {
        XCTAssertEqual(FrameUi.order(nil), [.inbox, .today, .upcoming, .search])
        XCTAssertEqual(FrameUi.order([]), [.inbox, .today, .upcoming, .search])
        XCTAssertEqual(FrameUi.order([.today, .upcoming, .inbox]), [.today, .upcoming, .inbox, .search])
        XCTAssertEqual(FrameUi.order([.search, .upcoming, .upcoming]), [.upcoming, .search])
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

    /// native-lists-polish D6: one size for every name, the largest that fits, never under 100%.
    func testEveryNameTakesOneSize() {
        let kit = KitValues(theme: KitTheme(store: NoStore()), systemDark: false)
        let labels = FrameUi.order(nil).map(FrameTabBar.label)
        let min = CGFloat(Tokens.TypeScale.hint.size)
        XCTAssertEqual(FrameTabBar.sharedLabelSize(labels: labels, room: 0, scale: 1.5, kit: kit), min)
        XCTAssertEqual(FrameTabBar.sharedLabelSize(labels: labels, room: 2000, scale: 1.5, kit: kit), min * 1.5, accuracy: 0.01)
        XCTAssertEqual(FrameTabBar.sharedLabelSize(labels: labels, room: 40, scale: 1.5, kit: kit), min)
        let middle = FrameTabBar.sharedLabelSize(labels: labels, room: 330, scale: 1.5, kit: kit)
        XCTAssertGreaterThanOrEqual(middle, min)
        XCTAssertLessThanOrEqual(middle, min * 1.5)
    }

    func testTheFrameIsListedOnlyWhereItIsOffered() {
        XCTAssertTrue(Bridge.capabilities(biometric: false, share: true, frame: true).contains("frame"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: true).contains("frame"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: true, surfaces: false, frame: true).contains("frame"))
        XCTAssertFalse(Bridge.capabilities(biometric: false, share: false, frame: true).contains("frame"))
    }

    /// Asymmetric safe areas (e.g. iPhone Duo outer display / landscape cutouts) keep the tab bar inside horizontal insets.
    func testTabBarFrameRespectsAsymmetricSafeAreas() {
        let standard = FrameHostView.barFrame(bounds: CGRect(x: 0, y: 0, width: 390, height: 844),
                                              safeArea: UIEdgeInsets(top: 59, left: 0, bottom: 34, right: 0))
        XCTAssertEqual(standard, CGRect(x: 0, y: 844 - (FrameBar.room + 34), width: 390, height: FrameBar.room + 34))

        let asymmetric = FrameHostView.barFrame(bounds: CGRect(x: 0, y: 0, width: 466, height: 678),
                                                safeArea: UIEdgeInsets(top: 20, left: 16, bottom: 21, right: 44))
        XCTAssertEqual(asymmetric, CGRect(x: 16, y: 678 - (FrameBar.room + 21), width: 406, height: FrameBar.room + 21))

        let collapsed = FrameHostView.barFrame(bounds: CGRect(x: 0, y: 0, width: 20, height: 100),
                                               safeArea: UIEdgeInsets(top: 0, left: 30, bottom: 0, right: 30))
        XCTAssertEqual(collapsed, CGRect(x: 20, y: 100 - FrameBar.room, width: 0, height: FrameBar.room))
    }

    /// VerticalBarLayout resolves top and bottom rail clearances around occlusions and status bars.
    func testVerticalBarLayoutResolve() {
        let outerPortrait = VerticalBarLayout.resolve(
            bounds: CGRect(x: 0, y: 0, width: 466, height: 678),
            safeArea: UIEdgeInsets(top: 0, left: 0, bottom: 0, right: 84),
            edge: .trailing,
            occlusions: [CGRect(x: 382, y: 0, width: 84, height: 88)],
            statusBarFrame: CGRect(x: 382, y: 88, width: 84, height: 72)
        )
        XCTAssertEqual(outerPortrait, VerticalBarLayout(edge: .trailing, topClearance: 168, bottomClearance: 8))

        let outerLandscape = VerticalBarLayout.resolve(
            bounds: CGRect(x: 0, y: 0, width: 678, height: 466),
            safeArea: UIEdgeInsets(top: 0, left: 0, bottom: 0, right: 84),
            edge: .trailing,
            occlusions: [CGRect(x: 594, y: 382, width: 84, height: 84)]
        )
        XCTAssertEqual(outerLandscape, VerticalBarLayout(edge: .trailing, topClearance: 8, bottomClearance: 92))

        let leading = VerticalBarLayout.resolve(
            bounds: CGRect(x: 0, y: 0, width: 466, height: 678),
            safeArea: UIEdgeInsets(top: 0, left: 84, bottom: 0, right: 0),
            edge: .leading,
            occlusions: [CGRect(x: 0, y: 0, width: 84, height: 90)]
        )
        XCTAssertEqual(leading, VerticalBarLayout(edge: .leading, topClearance: 98, bottomClearance: 8))

        XCTAssertEqual(
            VerticalBarLayout.resolve(bounds: CGRect(x: 0, y: 0, width: 390, height: 844),
                                      safeArea: UIEdgeInsets(top: 59, left: 0, bottom: 34, right: 0),
                                      edge: .trailing,
                                      occlusions: []),
            .none
        )
        XCTAssertEqual(
            VerticalBarLayout.resolve(bounds: CGRect(x: 0, y: 0, width: 466, height: 678),
                                      safeArea: UIEdgeInsets(top: 0, left: 0, bottom: 0, right: 84),
                                      edge: .none,
                                      occlusions: []),
            .none
        )
    }

    /// FrameHostView places the tab bar inside the vertical rail and drops bottom inset room.
    func testTabBarFrameAndRoomWithVerticalRail() {
        let trailingLayout = VerticalBarLayout(edge: .trailing, topClearance: 168, bottomClearance: 8)
        let trailingFrame = FrameHostView.barFrame(bounds: CGRect(x: 0, y: 0, width: 466, height: 678),
                                                   safeArea: UIEdgeInsets(top: 0, left: 0, bottom: 0, right: 84),
                                                   verticalLayout: trailingLayout)
        XCTAssertEqual(trailingFrame, CGRect(x: 382, y: 168, width: 84, height: 502))

        let leadingLayout = VerticalBarLayout(edge: .leading, topClearance: 100, bottomClearance: 12)
        let leadingFrame = FrameHostView.barFrame(bounds: CGRect(x: 0, y: 0, width: 466, height: 678),
                                                  safeArea: UIEdgeInsets(top: 0, left: 84, bottom: 0, right: 0),
                                                  verticalLayout: leadingLayout)
        XCTAssertEqual(leadingFrame, CGRect(x: 0, y: 100, width: 84, height: 566))

        let host = FrameHostView(page: UIView())
        XCTAssertEqual(host.room, FrameBar.room)
        host.verticalLayout = trailingLayout
        XCTAssertEqual(host.room, 0)
    }

    /// Unfolded iPhone Duo inner displays disable the vertical bar; compact/outer displays keep it.
    func testStatusBarControllerPrefersHorizontalBarsOnUnfoldedDuo() {
        XCTAssertFalse(StatusBarController.prefersHorizontalBars(for: CGSize(width: 466, height: 678)))
        XCTAssertFalse(StatusBarController.prefersHorizontalBars(for: CGSize(width: 678, height: 466)))
        XCTAssertFalse(StatusBarController.prefersHorizontalBars(for: CGSize(width: 390, height: 844)))
        XCTAssertFalse(StatusBarController.prefersHorizontalBars(for: CGSize(width: 844, height: 390)))
        XCTAssertTrue(StatusBarController.prefersHorizontalBars(for: CGSize(width: 669, height: 951)))
        XCTAssertTrue(StatusBarController.prefersHorizontalBars(for: CGSize(width: 951, height: 669)))
        XCTAssertFalse(StatusBarController.prefersHorizontalBars(for: .zero))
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
        let web = WKWebView(frame: CGRect(x: 0, y: 0, width: 390, height: 844))
        frame = FrameController(webView: web, channel: channel, settings: settings,
                                cold: ColdStart(dir: dir, store: store, build: "1"), server: "https://todo.example",
                                theme: KitTheme(store: NoStore()), reduceMotion: { true })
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

    // MARK: - iPhone Duo fold / unfold resizability

    /// Unfolding from the outer display (466×678 pt) to the inner display (669×951 pt portrait /
    /// 951×669 pt landscape) steps cleanly out of the phone frame without dropping navigation state,
    /// and folding back restores it.
    func testUnfoldingToInnerDisplayStepsOutOfThePhoneFrameAndFoldingBackRestoresIt() throws {
        frame.view.frame = CGRect(x: 0, y: 0, width: 466, height: 678)
        frame.view.layoutIfNeeded()
        settings.nativeScreens = true
        page("ready")
        page("chrome", #"{"shown":true,"minimised":false,"add":true}"#)
        page("navigated", #"{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}"#)
        let sub = try XCTUnwrap(todaySub)
        channel.receive(#"{"v":2,"id":"\#(sub)","kind":"answer","seq":0,"data":\#(try fixture("today-seeded.json"))}"#)
        XCTAssertTrue(frame.hosted)
        XCTAssertTrue(frame.ui.shown)
        XCTAssertTrue(frame.listShown)
        XCTAssertEqual(frames.last?["hosted"] as? Bool, true)

        // Unfold to inner display portrait (669×951 pt): phone frame steps aside.
        frame.view.frame = CGRect(x: 0, y: 0, width: 669, height: 951)
        frame.view.layoutIfNeeded()
        XCTAssertFalse(frame.hosted)
        XCTAssertFalse(frame.ui.shown)
        XCTAssertFalse(frame.listShown)
        XCTAssertEqual(frames.last?["hosted"] as? Bool, false)
        XCTAssertEqual(frames.last?["insetBottom"] as? Int, 0)
        XCTAssertEqual(frame.screens, 1, "navigation state survives the resize")

        // Rotate inner display to landscape (951×669 pt): stays out of the phone frame.
        frame.view.frame = CGRect(x: 0, y: 0, width: 951, height: 669)
        frame.view.layoutIfNeeded()
        XCTAssertFalse(frame.hosted)

        // Fold back to outer display (466×678 pt): phone frame and native Today return.
        frame.view.frame = CGRect(x: 0, y: 0, width: 466, height: 678)
        frame.view.layoutIfNeeded()
        XCTAssertTrue(frame.hosted)
        XCTAssertTrue(frame.ui.shown)
        XCTAssertTrue(frame.listShown)
        XCTAssertEqual(frames.last?["hosted"] as? Bool, true)
    }

    /// Launching unfolded on the inner display does not draw a stretched outer-display cold-start snapshot.
    func testNoColdStartWhenLaunchedUnfolded() throws {
        frame.view.frame = CGRect(x: 0, y: 0, width: 669, height: 951)
        frame.view.layoutIfNeeded()
        settings.nativeScreens = true
        try writeColdSnapshot()
        XCTAssertFalse(frame.coldStart())
        XCTAssertFalse(frame.coldShowing)
        XCTAssertFalse(frame.hosted)
    }

    /// Unfolding while the native quick-add sheet is open closes the sheet cleanly as the phone frame steps aside.
    func testQuickAddClosesWhenUnfoldingToInnerDisplay() {
        frame.view.frame = CGRect(x: 0, y: 0, width: 466, height: 678)
        frame.view.layoutIfNeeded()
        settings.nativeScreens = true
        page("ready")
        page("chrome", #"{"shown":true,"minimised":false,"add":true,"addTask":true}"#)
        frame.add()
        XCTAssertTrue(frame.quickAdd.shown)

        frame.view.frame = CGRect(x: 0, y: 0, width: 669, height: 951)
        frame.view.layoutIfNeeded()
        XCTAssertFalse(frame.quickAdd.shown)
        XCTAssertFalse(frame.hosted)
    }

    private func writeColdSnapshot(route: String = "/") throws {
        let jpeg = try XCTUnwrap(UIGraphicsImageRenderer(size: CGSize(width: 4, height: 4)).image { ctx in
            UIColor.red.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 4, height: 4))
        }.jpegData(compressionQuality: 0.8))
        store.server = "https://todo.example"
        store.build = "1"
        store.route = route
        store.counts = #"{"inbox":2,"today":1,"locked":false}"#
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try jpeg.write(to: dir.appendingPathComponent(ColdStart.file))
    }

    /// `ShellView.onAppear` can call `coldStart()` before the first layout pass (`bounds == .zero`):
    /// cold start defers until the real width is known and draws on compact launches (`466×678`).
    func testColdStartDefersUntilInitialLayoutAndDrawsWhenFolded() throws {
        let ch = SurfaceChannel { self.n += 1; return "f\(self.n)" }
        let fresh = FrameController(webView: WKWebView(frame: .zero), channel: ch, settings: settings,
                                    cold: ColdStart(dir: dir, store: store, build: "1"), server: "https://todo.example",
                                    theme: KitTheme(store: NoStore()), reduceMotion: { true })
        settings.nativeScreens = true
        try writeColdSnapshot()

        XCTAssertFalse(fresh.coldStart(), "width is not laid out yet")
        XCTAssertFalse(fresh.coldShowing)

        fresh.view.frame = CGRect(x: 0, y: 0, width: 466, height: 678)
        fresh.view.layoutIfNeeded()
        XCTAssertTrue(fresh.coldShowing)
        XCTAssertTrue(fresh.hosted)
        XCTAssertTrue(fresh.ui.shown)
    }

    /// Deferred cold start stays suppressed when the first layout pass is unfolded (`669×951`).
    func testDeferredColdStartDoesNotDrawWhenInitialLayoutIsUnfolded() throws {
        let ch = SurfaceChannel { self.n += 1; return "f\(self.n)" }
        let fresh = FrameController(webView: WKWebView(frame: .zero), channel: ch, settings: settings,
                                    cold: ColdStart(dir: dir, store: store, build: "1"), server: "https://todo.example",
                                    theme: KitTheme(store: NoStore()), reduceMotion: { true })
        settings.nativeScreens = true
        try writeColdSnapshot()

        XCTAssertFalse(fresh.coldStart())
        fresh.view.frame = CGRect(x: 0, y: 0, width: 669, height: 951)
        fresh.view.layoutIfNeeded()
        XCTAssertFalse(fresh.coldShowing)
        XCTAssertFalse(fresh.hosted)
    }

    /// Unfolding while a folded cold-start JPEG is displayed clears the overlay immediately without stretching.
    func testUnfoldingDuringColdStartClearsOverlayImmediately() throws {
        frame.view.frame = CGRect(x: 0, y: 0, width: 466, height: 678)
        frame.view.layoutIfNeeded()
        settings.nativeScreens = true
        try writeColdSnapshot()

        XCTAssertTrue(frame.coldStart())
        XCTAssertTrue(frame.coldShowing)
        XCTAssertFalse(frame.view.over.isHidden)
        XCTAssertNotNil(frame.view.over.image)

        frame.view.frame = CGRect(x: 0, y: 0, width: 669, height: 951)
        frame.view.layoutIfNeeded()
        XCTAssertFalse(frame.coldShowing)
        XCTAssertFalse(frame.hosted)
        XCTAssertTrue(frame.view.over.isHidden)
        XCTAssertNil(frame.view.over.image)
    }

    /// Unfolding while a folded cold-start native list view (`coldList`) is displayed before `ready`
    /// hides the kept list and tab bar cleanly.
    func testUnfoldingDuringColdListClearsKeptListImmediately() throws {
        frame.view.frame = CGRect(x: 0, y: 0, width: 466, height: 678)
        frame.view.layoutIfNeeded()
        settings.nativeScreens = true
        try writeColdSnapshot(route: "/today")
        try Data(try fixture("today-seeded.json").utf8).write(to: dir.appendingPathComponent(ColdStart.viewFile))

        XCTAssertTrue(frame.coldStart())
        XCTAssertFalse(frame.coldShowing)
        XCTAssertTrue(frame.listShown)
        XCTAssertTrue(frame.hosted)

        frame.view.frame = CGRect(x: 0, y: 0, width: 951, height: 669)
        frame.view.layoutIfNeeded()
        XCTAssertFalse(frame.listShown)
        XCTAssertFalse(frame.hosted)
        XCTAssertFalse(frame.ui.shown)
    }

    /// Unfolding mid-edge-swipe cancels the drag, resets `dragging`, and unhides the web view.
    func testUnfoldingMidEdgeSwipeCancelsDragAndRestoresWebView() {
        let ch = SurfaceChannel { self.n += 1; return "m\(self.n)" }
        ch.connect { _ in }
        let web = WKWebView(frame: CGRect(x: 0, y: 0, width: 466, height: 678))
        let motion = FrameController(webView: web, channel: ch, settings: settings,
                                     cold: ColdStart(dir: dir, store: store, build: "1"), server: "https://todo.example",
                                     theme: KitTheme(store: NoStore()), reduceMotion: { false })
        motion.view.frame = CGRect(x: 0, y: 0, width: 466, height: 678)
        motion.view.layoutIfNeeded()
        settings.nativeScreens = true
        ch.receive(#"{"v":2,"id":"p1","kind":"event","name":"ready"}"#)
        ch.receive(#"{"v":2,"id":"p2","kind":"event","name":"navigated","data":{"route":"/today","canGoBack":false,"depth":0,"step":"replace"}}"#)
        ch.receive(#"{"v":2,"id":"p3","kind":"event","name":"navigated","data":{"route":"/task/a","canGoBack":true,"depth":2,"step":"push"}}"#)

        // Capture a synchronous snapshot of the top screen, then begin an interactive edge-back swipe.
        motion.view.list?.isHidden = false
        motion.paused()
        motion.view.list?.isHidden = true
        motion.backStarted()
        XCTAssertTrue(motion.dragging)
        XCTAssertTrue(web.isHidden)

        motion.view.frame = CGRect(x: 0, y: 0, width: 669, height: 951)
        motion.view.layoutIfNeeded()
        XCTAssertFalse(motion.dragging)
        XCTAssertFalse(motion.hosted)
        XCTAssertFalse(web.isHidden)
        XCTAssertTrue(motion.view.over.isHidden)
        XCTAssertTrue(motion.view.under.isHidden)
    }

    /// Backgrounding after using the app unfolded forgets any stale cold-start snapshot from an earlier folded session.
    func testStoppedWhileUnfoldedForgetsStaleColdStartSnapshot() throws {
        frame.view.frame = CGRect(x: 0, y: 0, width: 669, height: 951)
        frame.view.layoutIfNeeded()
        settings.nativeScreens = true
        try writeColdSnapshot()

        page("ready")
        XCTAssertFalse(frame.hosted)
        frame.stopped()
        XCTAssertNil(store.server)
    }
}
