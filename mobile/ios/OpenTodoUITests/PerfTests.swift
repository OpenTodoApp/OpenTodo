import XCTest

/// Speed on a large account, run by hand (not by CI or the walkthrough): launch, opening the Inbox
/// with many tasks, scrolling it, and memory. Run with -only-testing:OpenTodoUITests/PerfTests
/// against a server whose account has thousands of Inbox tasks titled "Perf task …", with
/// OPENTODO_WALKTHROUGH_URL; skipped without it.
final class PerfTests: XCTestCase {
    private var app: XCUIApplication!

    override func setUpWithError() throws {
        continueAfterFailure = true
        let env = ProcessInfo.processInfo.environment
        guard let server = env["OPENTODO_WALKTHROUGH_URL"] else { throw XCTSkip("no server") }
        app = XCUIApplication()
        app.launch()
        // Signed in by an earlier test: on to the measures.
        if inbox().waitForExistence(timeout: 20) { return }
        let address = app.textFields.firstMatch
        XCTAssertTrue(address.waitForExistence(timeout: 30))
        address.tap(); address.typeText(server + "\n")
        sleep(8)
        let web = app.webViews.firstMatch
        let emailField = web.textFields.firstMatch
        XCTAssertTrue(emailField.waitForExistence(timeout: 60))
        emailField.tap(); emailField.typeText(env["OPENTODO_WALKTHROUGH_EMAIL"] ?? "ada@example.com")
        let pw = web.secureTextFields.firstMatch
        pw.tap(); pw.typeText((env["OPENTODO_WALKTHROUGH_PASSWORD"] ?? "correct horse battery staple") + "\n")
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Today'")).firstMatch.waitForExistence(timeout: 120))
        let skip = app.buttons["Skip all"]
        if skip.waitForExistence(timeout: 5) { skip.tap() }
        sleep(5)
    }

    private func inbox() -> XCUIElement { app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Inbox'")).firstMatch }

    func test1Launch() {
        let o = XCTMeasureOptions(); o.iterationCount = 5
        measure(metrics: [XCTApplicationLaunchMetric(waitUntilResponsive: true), XCTMemoryMetric(application: app)], options: o) {
            app.launch()
            _ = inbox().waitForExistence(timeout: 60)
        }
    }

    func test2OpenInbox() {
        let o = XCTMeasureOptions(); o.iterationCount = 5; o.invocationOptions = [.manuallyStop]
        let today = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Today'")).firstMatch
        measure(metrics: [XCTClockMetric(), XCTMemoryMetric(application: app), XCTCPUMetric(application: app)], options: o) {
            inbox().tap()
            _ = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Perf task'")).firstMatch.waitForExistence(timeout: 60)
            stopMeasuring()
            today.tap(); sleep(2)
        }
    }

    func test3Scroll() {
        inbox().tap()
        _ = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Perf task'")).firstMatch.waitForExistence(timeout: 60)
        sleep(2)
        let o = XCTMeasureOptions(); o.iterationCount = 5
        measure(metrics: [XCTOSSignpostMetric.scrollingAndDecelerationMetric, XCTMemoryMetric(application: app)], options: o) {
            app.swipeUp(velocity: .fast)
            app.swipeUp(velocity: .fast)
            app.swipeUp(velocity: .fast)
        }
    }
}
