import XCTest

/// The native screens against a real server, failing when one breaks: search opens a task's sheet,
/// the menu's drawer keeps the native list behind it, a card dragged on the board changes section, Repeat and Reminder are native menus on the task
/// page, each screen passes the system's accessibility audit for names. scripts/ios-walkthrough.sh
/// runs it once after the walkthrough, on the account it seeds; without OPENTODO_WALKTHROUGH_URL it
/// is skipped. What it checks on the server it reads through the REST API.
final class NativeScreensTests: XCTestCase {
    private var app: XCUIApplication!
    private var server = ""
    private var email = ""
    private var password = ""

    override func setUpWithError() throws {
        continueAfterFailure = false
        let env = ProcessInfo.processInfo.environment
        guard let url = env["OPENTODO_WALKTHROUGH_URL"] else { throw XCTSkip("needs a seeded server (scripts/ios-walkthrough.sh)") }
        // Native search, the native board and the native task page are the iPhone's; an iPad shows
        // the web app's own, so a walkthrough run on an iPad alone skips these checks.
        if UIDevice.current.userInterfaceIdiom == .pad { throw XCTSkip("the native screens checked here are the iPhone's") }
        server = url
        email = env["OPENTODO_WALKTHROUGH_EMAIL"] ?? "ada@example.com"
        password = env["OPENTODO_WALKTHROUGH_PASSWORD"] ?? "correct horse battery staple"
        addUIInterruptionMonitor(withDescription: "system prompt") { alert in
            for name in ["Not Now", "Don’t Allow", "Don't Allow", "Allow", "OK"] where alert.buttons[name].exists {
                alert.buttons[name].tap()
                return true
            }
            return false
        }
        app = XCUIApplication()
        app.launchArguments = ["-OPENTODO_RESET"]
        app.launch()
        try signIn()
    }

    // MARK: - The screens

    func testSearchOpensATasksSheet() throws {
        try tap("Today")
        try tap("Search")
        let field = app.descendants(matching: .any)["search-field"]
        XCTAssertTrue(field.waitForExistence(timeout: 5), "Search opens the native search screen")
        app.typeText("kitchen")
        try tap("Get three quotes for the kitchen", prefix: true)
        XCTAssertTrue(wait(for: "Open details", timeout: 5), "a result opens its quick sheet")
        try audit("search")
    }

    /// #3642: the menu on Inbox opens the web drawer over the native list, not over the web Inbox.
    func testTheMenuOnInboxKeepsTheNativeListBehind() throws {
        try tap("Inbox")
        let row = try element("Read the article Lena sent", prefix: true)
        try tap("Open menu")
        XCTAssertTrue(wait(for: "Anytime", timeout: 5), "the menu opens the drawer")
        // VoiceOver reads the drawer alone; the native list is drawn behind it, and the web Inbox is not.
        XCTAssertNil(find("Complete Read the article Lena sent"), "no web Inbox behind the drawer")
        try audit("drawer")
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5)).tap()
        XCTAssertTrue(row.waitForExistence(timeout: 5) && row.isHittable, "the native list is back once the drawer closes")
    }

    func testBoardDragMovesACard() throws {
        try tap("Projects")
        try tap("Home renovation", prefix: true)
        try tap("More actions")
        try tap("Board")
        let card = try element("Book the movers", prefix: true)
        try audit("board")
        // The next column (Painting) peeks at the right edge.
        let target = app.coordinate(withNormalizedOffset: CGVector(dx: 0.97, dy: 0.4))
        card.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
            .press(forDuration: 0.5, thenDragTo: target, withVelocity: .default, thenHoldForDuration: 0.5)
        // Seeded with no section; the only other column is Painting.
        let moved = expectation(description: "the card's task is in a section")
        poll(moved) { [self] in (try? self.task(titled: "Book the movers"))?["section_id"] is String }
        wait(for: [moved], timeout: 10)
    }

    func testTaskPageMenus() throws {
        try tap("Today")
        try tap("Get three quotes for the kitchen", prefix: true)
        try tap("Open details")
        XCTAssertTrue(app.buttons["task-page-back"].waitForExistence(timeout: 10), "Open details opens the native task page")
        try audit("task page")
        try tap("Repeat", prefix: true)
        try tap("Every day")
        let repeats = expectation(description: "the task repeats")
        poll(repeats) { [self] in
            (try? self.task(titled: "Get three quotes for the kitchen"))?["recurrence"].map { !($0 is NSNull) } ?? false
        }
        wait(for: [repeats], timeout: 10)
        try tap("Reminder", prefix: true)
        XCTAssertTrue(app.buttons.count > 0 && wait(for: "Custom", prefix: true, timeout: 5), "Reminder opens its native menu")
    }

    // MARK: - Signing in

    private func signIn() throws {
        let address = app.textFields.firstMatch
        XCTAssertTrue(address.waitForExistence(timeout: 30), "the first-run address field")
        address.tap()
        address.typeText(server + "\n")
        sleep(5)
        let web = app.webViews.firstMatch
        let emailField = web.textFields.firstMatch
        // The web view keeps its session across a reset: an earlier test's sign-in still holds.
        let deadline = Date().addingTimeInterval(60)
        while !emailField.exists && Date() < deadline {
            if find("Today") != nil { return }
            Thread.sleep(forTimeInterval: 0.5)
        }
        XCTAssertTrue(emailField.exists, "the sign-in form")
        emailField.tap()
        emailField.typeText(email)
        let pw = web.secureTextFields.firstMatch
        pw.tap()
        pw.typeText(password + "\n")
        XCTAssertTrue(wait(for: "Today", timeout: 60), "the tab bar after signing in")
        if wait(for: "Skip all", timeout: 5) { try tap("Skip all") }
    }

    // MARK: - Elements, native or in the web view, by their accessible names

    private func find(_ label: String, prefix: Bool = false) -> XCUIElement? {
        let predicate = prefix ? NSPredicate(format: "label BEGINSWITH %@", label)
            : NSPredicate(format: "label == %@ OR label BEGINSWITH %@", label, label + ", ")
        let screen = app.frame
        for query in [app.buttons, app.links, app.descendants(matching: .any)] {
            if let e = query.matching(predicate).allElementsBoundByIndex.first(where: {
                let f = $0.frame
                return !f.isEmpty && screen.contains(CGPoint(x: f.midX, y: f.midY))
            }) { return e }
        }
        return nil
    }

    private func wait(for label: String, prefix: Bool = false, timeout: TimeInterval) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if find(label, prefix: prefix) != nil { return true }
            Thread.sleep(forTimeInterval: 0.5)
        } while Date() < deadline
        return false
    }

    private func element(_ label: String, prefix: Bool = false, timeout: TimeInterval = 10) throws -> XCUIElement {
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if let e = find(label, prefix: prefix) { return e }
            Thread.sleep(forTimeInterval: 0.5)
        } while Date() < deadline
        XCTFail("nothing named \"\(label)\"")
        throw XCTSkip("stopped")
    }

    private func tap(_ label: String, prefix: Bool = false) throws {
        try element(label, prefix: prefix).coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        Thread.sleep(forTimeInterval: 0.6)
    }

    /// The system's audit of the names VoiceOver reads, on a native screen (the web view is hidden
    /// from VoiceOver under one, and the web app's elements are its own tests').
    private func audit(_ screen: String) throws {
        guard #available(iOS 17.0, *) else { return }
        try app.performAccessibilityAudit(for: [.sufficientElementDescription]) { issue in
            print("audit \(screen): \(issue.compactDescription) · \(issue.element?.label ?? "no element")")
            return issue.element == nil
        }
    }

    // MARK: - The server, read through the REST API

    private lazy var session: URLSession = URLSession(configuration: .ephemeral)
    private var signedInToAPI = false

    private func request(_ method: String, _ path: String, body: [String: Any]? = nil) throws -> Any? {
        var r = URLRequest(url: URL(string: server + path)!)
        r.httpMethod = method
        r.setValue(server, forHTTPHeaderField: "Origin")
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let body { r.httpBody = try JSONSerialization.data(withJSONObject: body) }
        var out: Data?
        let done = DispatchSemaphore(value: 0)
        session.dataTask(with: r) { data, _, _ in out = data; done.signal() }.resume()
        done.wait()
        guard let out, !out.isEmpty else { return nil }
        return try JSONSerialization.jsonObject(with: out)
    }

    private func get(_ path: String) throws -> Any? {
        if !signedInToAPI {
            _ = try request("POST", "/api/v1/auth/login", body: ["email": email, "password": password])
            signedInToAPI = true
        }
        return try request("GET", path)
    }

    private func task(titled title: String) throws -> [String: Any]? {
        let all = (try get("/api/v1/tasks?limit=500") as? [String: Any])?["tasks"] as? [[String: Any]] ?? []
        return all.first { $0["title"] as? String == title }
    }

    private func poll(_ e: XCTestExpectation, _ check: @escaping () -> Bool) {
        DispatchQueue.global().async {
            for _ in 0..<20 {
                if check() { e.fulfill(); return }
                Thread.sleep(forTimeInterval: 0.5)
            }
        }
    }
}
