import XCTest

/// The walkthrough (docs/ios-app.md "Walkthrough"): the real app against a real server,
/// through first run, sign-in, the lists, a project, a task, quick add with the keyboard,
/// completing, swiping, dragging, search, the calendar and Settings. Each step leaves a
/// named screenshot in the result bundle and runs the system's accessibility audit; what
/// the audit finds and every step that could not be reached are printed as
/// `walkthrough audit:` and `walkthrough note:` lines. Past sign-in it looks for elements in the
/// whole app, as the screens there may be native. It reports and never fails:
/// scripts/ios-walkthrough.sh starts the server, seeds it and turns the result into PNGs.
/// Without OPENTODO_WALKTHROUGH_URL (as in `make ios`) it is skipped.
final class WalkthroughTests: XCTestCase {
    private var app: XCUIApplication!
    private var count = 0
    private var current = "start"

    override func setUp() {
        super.setUp()
        continueAfterFailure = true
    }

    func testWalkthrough() throws {
        let env = ProcessInfo.processInfo.environment
        guard let server = env["OPENTODO_WALKTHROUGH_URL"] else { throw XCTSkip("needs OPENTODO_WALKTHROUGH_URL (scripts/ios-walkthrough.sh)") }
        let email = env["OPENTODO_WALKTHROUGH_EMAIL"] ?? "ada@example.com"
        let password = env["OPENTODO_WALKTHROUGH_PASSWORD"] ?? "correct horse battery staple"
        // System prompts (notifications, saving the password) are answered so the walk goes on.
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

        // First run: the native address screen, then the web app's sign-in.
        let address = app.textFields.firstMatch
        guard address.waitForExistence(timeout: 20) else { return note("no address field") }
        step("first-run")
        address.tap()
        address.typeText(server)
        step("first-run-keyboard", audit: false)
        // At the largest text sizes Connect is below the keyboard, out of the form's loaded rows:
        // the keyboard's Return connects as well.
        let connect = app.buttons["Connect"]
        if connect.exists && connect.isHittable { connect.tap() } else { app.typeText("\n") }

        // The first load keeps the app's main thread busy: a query asked at once can time out
        // ("Failed to get matching snapshots") on a loaded Mac. Let it settle first.
        sleep(8)
        let web = app.webViews.firstMatch
        let emailField = web.textFields.firstMatch
        guard emailField.waitForExistence(timeout: 40) else { step("connect-failed"); return note("no sign-in form") }
        step("sign-in")
        emailField.tap()
        emailField.typeText(email)
        let passwordField = web.secureTextFields.firstMatch
        passwordField.tap()
        passwordField.typeText(password)
        step("sign-in-keyboard", audit: false)
        tap("Sign in")

        // After signing in the screens may be native (the frame's tab bar, native lists) or the
        // web app's, so from here on everything is looked for in the whole app.
        guard wait(for: "Today", timeout: 40) else { step("sign-in-failed"); return note("no tab bar after signing in") }
        if wait(for: "Skip all", timeout: 8) {
            step("start-guide")
            tap("Skip all")
        }

        // The lists, the drawer, a project and a task.
        tap("Inbox"); step("inbox")
        tap("Today"); step("today")
        tap("Upcoming"); step("upcoming")
        tap("Projects"); step("projects")
        tap("Open menu"); step("menu")
        tap("Home renovation", prefix: true); step("project")
        tap("Get three quotes for the kitchen", prefix: true)
        // The native quick sheet comes first where the app has it; its Open details is the task page.
        if wait(for: "Open details", timeout: 3) {
            step("quick-sheet")
            tap("Open details")
        }
        step("task")
        app.swipeUp(); step("task-scrolled")
        let back = app.buttons["task-page-back"]
        if back.exists && back.isHittable { back.tap() }
        else if !tap("Back to the list", timeout: 2) {
            // The web task page: its back button reads the list's name; the frame's edge swipe goes back.
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.01, dy: 0.5)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)))
        }
        step("task-back")
        // The project's Board, native where the app draws it (native-board); back to its List after.
        if tap("More actions", timeout: 2), tap("Board", timeout: 2) {
            step("board")
            // A card dragged onto the next column moves there.
            if let card = find("Book the movers", prefix: true) {
                // The next column peeks at the right edge.
                card.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).press(forDuration: 0.8, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.97, dy: 0.4)))
                step("board-moved")
            } else { note("no card or column to drag on the board") }
            app.swipeLeft(); step("board-next")
            if tap("More actions", timeout: 2) { _ = tap("List", timeout: 2) }
            step("board-list")
        } else { note("no Board in the project's menu") }

        // Quick add with the keyboard.
        tap("Today")
        if tap("Add task") {
            step("quick-add", audit: false)
            app.typeText("Call Sam about the tiles tomorrow at 4pm #Home p2")
            step("quick-add-typed", audit: false)
            app.typeText("\n")
            step("quick-add-added", audit: false)
            dismiss()
        }

        // Search (before the drag, whose hold can leave the row menu open).
        tap("Today")
        if tap("Search") {
            step("search", audit: false)
            let field = app.descendants(matching: .any)["search-field"]
            if !field.waitForExistence(timeout: 3) { note("search: the tap opened nothing native") }
            if app.keyboards.count > 0 { app.typeText("kitchen") } else { note("search: no keyboard") }
            step("search-results", audit: false)
            // Native search: a result opens its quick sheet over the search.
            if !app.descendants(matching: .any)["search-field"].exists { note("search: no native field") }
            else if !tap("Get three quotes for the kitchen", prefix: true) { note("search: no result to tap") }
            else if !wait(for: "Open details", timeout: 3) { step("search-tapped", audit: false); note("search: no quick sheet") }
            else {
                step("search-sheet", audit: false)
                dismiss()
            }
            dismiss()
        }
        // Completing, swiping and dragging rows on Today.
        tap("Today")
        // The web row has a Complete button; a native row is one element whose circle sits at its left edge.
        if tap("Complete Pay the electricity bill", timeout: 2) { step("completed") }
        else if let row = find("Pay the electricity bill", prefix: true) {
            // The circle's centre is 18 pt from the screen's edge (the card's inset plus its own).
            row.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0.5)).withOffset(CGVector(dx: 18 - row.frame.minX, dy: 0)).tap()
            step("completed")
            // A tap that missed the circle opens the quick sheet: close it before going on.
            if find("Open details") != nil { dismiss() }
        } else { note("no row Pay the electricity bill") }
        if let row = find("Water the plants", prefix: true) { row.swipeRight(); step("swipe-right") } else { note("no row Water the plants") }
        if let row = find("Book the movers", prefix: true) { row.swipeLeft(); step("swipe-left") ; dismiss() } else { note("no row Book the movers") }
        if let from = find("Renew passport", prefix: true), let to = find("Get three quotes for the kitchen", prefix: true) {
            from.press(forDuration: 0.8, thenDragTo: to)
            step("drag")
        } else { note("no rows to drag") }
        // A drag that ends on the add button opens quick add, a swipe's action opens a sheet:
        // close what is open before going on.
        if app.keyboards.count > 0 || find("Close") != nil || find("Dismiss") != nil { dismiss() }

        tap("Open menu")
        tap("Calendar", prefix: true); step("calendar")
        tap("Open menu")
        tap("Ada", prefix: true); step("account-menu")
        tap("Settings"); step("settings")
        app.swipeUp(); step("settings-scrolled")
    }

    // MARK: - Steps

    /// A numbered screenshot kept in the result bundle, then the audit (not with the
    /// keyboard up: there it runs out of time, as FirstRunTests found).
    private func step(_ name: String, audit: Bool = true) {
        count += 1
        current = String(format: "%02d-%@", count, name)
        Thread.sleep(forTimeInterval: 1.5)
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = current
        shot.lifetime = .keepAlways
        add(shot)
        if audit { self.audit() }
    }

    private func audit() {
        guard #available(iOS 17.0, *) else { return }
        do {
            try app.performAccessibilityAudit { issue in
                // A toast can vanish between the audit and this line; reading a gone element's
                // label fails the test, so check that it still exists first.
                let element = issue.element.flatMap { $0.exists ? "\"\($0.label)\" at \($0.frame)" : nil } ?? "no element"
                print("walkthrough audit: \(self.current) · \(Self.kind(issue.auditType)) · \(issue.compactDescription) · \(element)")
                return true
            }
        } catch {
            print("walkthrough audit: \(current) · the audit did not finish · \(error.localizedDescription)")
        }
    }

    @available(iOS 17.0, *)
    private static func kind(_ type: XCUIAccessibilityAuditType) -> String {
        let names: [(XCUIAccessibilityAuditType, String)] = [
            (.contrast, "contrast"), (.elementDetection, "element detection"), (.hitRegion, "hit region"),
            (.sufficientElementDescription, "description"), (.dynamicType, "dynamic type"),
            (.textClipped, "text clipped"), (.trait, "trait"),
        ]
        let found = names.filter { type.contains($0.0) }.map(\.1)
        return found.isEmpty ? "other" : found.joined(separator: ", ")
    }

    private func note(_ message: String) {
        print("walkthrough note: after \(current) · \(message)")
    }

    // MARK: - Elements, native or in the web view, by their accessible names

    /// The first hittable button, link or other element with this name, anywhere in the app.
    /// A native tab says its count after a comma ("Inbox, 2 tasks"), so that counts as the name.
    private func find(_ label: String, prefix: Bool = false) -> XCUIElement? {
        let predicate = prefix ? NSPredicate(format: "label BEGINSWITH %@", label)
            : NSPredicate(format: "label == %@ OR label BEGINSWITH %@", label, label + ", ")
        for query in [app.buttons, app.links, app.descendants(matching: .any)] {
            // isHittable fails the test outright on an element whose activation point is invalid
            // (a tab still laying out, a row half under the bar), so an element counts when its
            // centre is on the screen, and tap() taps that centre.
            let screen = app.frame
            if let element = query.matching(predicate).allElementsBoundByIndex.first(where: {
                let f = $0.frame
                return !f.isEmpty && screen.contains(CGPoint(x: f.midX, y: f.midY))
            }) { return element }
        }
        return nil
    }

    /// Whether an element with this name appears within the timeout.
    private func wait(for label: String, timeout: TimeInterval) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if find(label) != nil { return true }
            Thread.sleep(forTimeInterval: 0.5)
        } while Date() < deadline
        return false
    }

    @discardableResult
    private func tap(_ label: String, prefix: Bool = false, timeout: TimeInterval = 8) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if let element = find(label, prefix: prefix) {
                element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
                return true
            }
            Thread.sleep(forTimeInterval: 0.5)
        } while Date() < deadline
        note("nothing to tap named \"\(label)\"")
        return false
    }

    /// Closes a sheet or dialog the way a person would: Close if it has one, else a tap above it.
    private func dismiss() {
        if let close = ["Close", "Cancel"].lazy.compactMap({ self.find($0) }).first {
            close.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        } else if find("Dismiss") != nil {
            // The sheet's scrim fills the screen, so its centre is under the sheet: tap its top.
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.12)).tap()
        } else {
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.12)).tap()
        }
        Thread.sleep(forTimeInterval: 0.8)
    }
}
