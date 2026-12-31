import XCTest

/// The App Store screenshots (docs/ios-app.md "Store screenshots"): the real app against a
/// local demo server (OPENTODO_DEMO=true), signed in through "Try the demo", on Today,
/// Upcoming, Projects, a project, quick add and a task. Each shot is a named attachment in
/// the result bundle; scripts/ios-store-shots.sh starts the server, sets the simulator's
/// status bar and appearance and turns the result into PNGs. It reports and never fails on
/// what it cannot reach. Without OPENTODO_STORE_SHOTS_URL (as in `make ios`) it is skipped.
final class StoreShotsTests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() {
        super.setUp()
        continueAfterFailure = true
    }

    func testStoreShots() throws {
        guard let server = ProcessInfo.processInfo.environment["OPENTODO_STORE_SHOTS_URL"] else {
            throw XCTSkip("needs OPENTODO_STORE_SHOTS_URL (scripts/ios-store-shots.sh)")
        }
        app = XCUIApplication()
        app.launchArguments = ["-OPENTODO_RESET"]
        app.launch()

        let address = app.textFields.firstMatch
        guard address.waitForExistence(timeout: 20) else { return note("no address field") }
        address.tap()
        address.typeText(server)
        let connect = app.buttons["Connect"]
        if connect.exists && connect.isHittable { connect.tap() } else { app.typeText("\n") }

        // The first load keeps the main thread busy for a while (WalkthroughTests).
        sleep(8)
        let demo = app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Try the demo'")).firstMatch
        if demo.waitForExistence(timeout: 40) { demo.tap() } else { note("no Try the demo button") }
        guard tab("Today", timeout: 40) else { return note("no tab bar after the demo signed in") }
        // The notification prompt comes after signing in; it is SpringBoard's, not the app's.
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        if springboard.buttons["Allow"].waitForExistence(timeout: 5) { springboard.buttons["Allow"].tap() }
        let skip = app.buttons["Skip all"]
        if skip.waitForExistence(timeout: 3) { skip.tap() }

        _ = tab("Today"); shot("01-today")
        if tab("Upcoming") { shot("02-upcoming") }
        if tab("Projects") {
            shot("03-projects")
            if tapFirst(labelPrefix: "Home renovation") { shot("04-project") }
        }
        if tab("Today"), tapFirst(labelPrefix: "Add task") {
            sleep(1)
            app.typeText("Call mum tomorrow 6pm")
            shot("05-quick-add")
        }
        // A fresh start, still signed in, so the task opens over Today with nothing else open.
        app.terminate()
        app.launchArguments = []
        app.launch()
        if tab("Today", timeout: 40), tapFirst(labelPrefix: "Get three quotes for the kitchen") {
            // On a phone the row opens the quick sheet first: its Open details is the task page.
            let details = app.buttons["Open details"]
            if details.waitForExistence(timeout: 3) { details.tap() }
            shot("06-task")
        }
    }

    // MARK: - Helpers

    /// A tab, by its name: the native tab bar names it "Today, 3 tasks" and the like.
    private func tab(_ name: String, timeout: TimeInterval = 10) -> Bool {
        let button = app.buttons.matching(NSPredicate(format: "label == %@ OR label BEGINSWITH %@", name, name + ",")).firstMatch
        guard button.waitForExistence(timeout: timeout) else { note("no tab \"\(name)\""); return false }
        button.tap()
        return true
    }

    /// The first hittable element whose name starts with this text (a row, a card, a button).
    private func tapFirst(labelPrefix: String, timeout: TimeInterval = 10) -> Bool {
        let query = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", labelPrefix))
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if let element = query.allElementsBoundByIndex.first(where: { $0.isHittable }) {
                element.tap()
                return true
            }
            Thread.sleep(forTimeInterval: 0.5)
        } while Date() < deadline
        note("nothing to tap named \"\(labelPrefix)…\"")
        return false
    }

    private func shot(_ name: String) {
        Thread.sleep(forTimeInterval: 2.5)
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    private func note(_ message: String) {
        print("store shots note: \(message)")
    }
}
